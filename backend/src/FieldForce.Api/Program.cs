using System.Reflection;
using System.Text.Json.Serialization;
using FieldForce.Api.Middleware;
using FieldForce.Infrastructure;
using FieldForce.Infrastructure.Migrations;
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

builder.Services.AddProblemDetails();                                  // RFC 7807 error bodies
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();        // exceptions → ProblemDetails

builder.Services.AddInfrastructure();                                  // DB connection, repositories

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
app.UseExceptionHandler();          // must be first so it catches errors from everything after it
app.UseStatusCodePages();           // empty 404/405 etc. also get a ProblemDetails body
app.UseSerilogRequestLogging();

// Live API documentation is part of the brief, so Swagger is on in every environment.
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "FieldForce API v1");
    c.DocumentTitle = "FieldForce API";
});

if (app.Environment.IsDevelopment())
    app.UseCors("DevClient");

app.MapControllers();
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

app.Run();

// Lets integration tests reference the Program class.
public partial class Program;
