using System.Reflection;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using FieldForce.Api.BackgroundServices;
using FieldForce.Api.Controllers;
using FieldForce.Api.Middleware;
using FieldForce.Api.Security;
using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Services;
using FieldForce.Core.Validators;
using FluentValidation;
using FieldForce.Infrastructure;
using FieldForce.Infrastructure.Migrations;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

// ---------- Logging ----------
builder.Host.UseSerilog((context, logger) => logger
    .ReadFrom.Configuration(context.Configuration)
    .Enrich.FromLogContext()
    .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {SourceContext}: {Message:lj}{NewLine}{Exception}"));

// ---------- Services ----------
builder.Services
    .AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter())); // enums as "Assigned", not 1

// ProblemDetails bodies are written with the minimal-API JSON options: enums as names there too
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();                                  // RFC 7807 error bodies
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();        // exceptions → ProblemDetails

builder.Services.AddInfrastructure();                                  // DB connection, repositories

// ---------- Application services (Core) ----------
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddScoped<ITokenService, JwtTokenService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<CustomerService>();
builder.Services.AddScoped<SiteService>();
builder.Services.AddScoped<JobService>();
builder.Services.AddScoped<ReportService>();
builder.Services.AddScoped<TrackingService>();
builder.Services.AddScoped<DashboardService>();
builder.Services.AddSingleton(builder.Configuration.GetSection(TrackingOptions.SectionName).Get<TrackingOptions>() ?? new TrackingOptions());
builder.Services.AddHostedService<TrackingHousekeepingService>(); // end-of-day duty close + retention purge
// Validators are stateless, so one shared instance each is enough
builder.Services.AddSingleton<IValidator<CreateUserRequest>, CreateUserValidator>();
builder.Services.AddSingleton<IValidator<UpdateUserRequest>, UpdateUserValidator>();
builder.Services.AddSingleton<IValidator<SaveCustomerRequest>, SaveCustomerValidator>();
builder.Services.AddSingleton<IValidator<SaveSiteRequest>, SaveSiteValidator>();
builder.Services.AddSingleton<IValidator<CreateJobRequest>, CreateJobValidator>();
builder.Services.AddSingleton<IValidator<UpdateJobRequest>, UpdateJobValidator>();

// ---------- Authentication: who are you? (JWT bearer token) ----------
var jwt = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();
if (jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key must be at least 32 characters. Set JWT_KEY in .env (Docker) or Jwt:Key in appsettings.Development.json.");
builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false; // keep short claim names ("sub", "role") instead of long XML URIs
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = JwtTokenService.SigningKey(jwt.Key),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = AuthClaims.Name,
            RoleClaimType = AuthClaims.Role, // makes [Authorize(Roles = "Planner")] read our "role" claim
        };
        // deactivated accounts and role changes take effect immediately, not when the token expires
        o.Events = new JwtBearerEvents { OnTokenValidated = TokenValidationEvents.CheckAccountStillValid };
    });

// ---------- Authorization: what may you do? ----------
// Fallback policy: EVERY endpoint needs a valid token unless it is marked [AllowAnonymous].
// Forgetting an attribute therefore fails safe (401), never open.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

// ---------- Behind nginx: trust X-Forwarded-For so we see the real client IP ----------
// (In Docker every request arrives from the nginx container; without this, all users would
// share one rate-limit bucket. We trust any proxy because the API port is only for local dev.)
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

// ---------- Rate limiting: slow down password guessing ----------
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy(RateLimitPolicies.Login, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

builder.Services.AddCors(o => o.AddPolicy("DevClient", p => p
    .WithOrigins("http://localhost:4200")
    .AllowAnyHeader()
    .AllowAnyMethod()));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "FieldForce API",
        Version = "v1",
        Description = "Field force scheduling and tracking – DI-322 Web Technologies, Project 3.",
    });

    // "Authorize" button: paste the JWT from POST /api/auth/login
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        Description = "Paste the token returned by POST /api/auth/login.",
    });
    c.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = [],
    });

    var xml = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(xml)) c.IncludeXmlComments(xml);
});

var app = builder.Build();

// ---------- Database ----------
DatabaseMigrator.Migrate(app.Configuration, app.Logger);

// ---------- HTTP pipeline (order matters) ----------
app.UseForwardedHeaders();          // real client IP/scheme from nginx, before anything uses them
app.UseSerilogRequestLogging();     // outside the exception handler, so it logs the FINAL status (e.g. 409, not 500)
app.UseExceptionHandler();          // catches errors from everything after it
app.UseStatusCodePages();           // empty 404/405 etc. also get a ProblemDetails body

// Live API documentation is part of the brief, so Swagger is on in every environment.
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "FieldForce API v1");
    c.DocumentTitle = "FieldForce API";
});

if (app.Environment.IsDevelopment())
    app.UseCors("DevClient");

app.UseRateLimiter();
app.UseAuthentication();            // reads the bearer token → HttpContext.User
app.UseAuthorization();             // checks [Authorize] / roles / fallback policy

app.MapControllers();
app.MapGet("/", () => Results.Redirect("/swagger")).AllowAnonymous().ExcludeFromDescription();

app.Run();

// Lets integration tests reference the Program class.
public partial class Program;
