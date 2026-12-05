# ---- build ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restore first (cached layer) – only the project files
COPY Directory.Build.props ./
COPY src/FieldForce.Api/FieldForce.Api.csproj src/FieldForce.Api/
COPY src/FieldForce.Core/FieldForce.Core.csproj src/FieldForce.Core/
COPY src/FieldForce.Infrastructure/FieldForce.Infrastructure.csproj src/FieldForce.Infrastructure/
RUN dotnet restore src/FieldForce.Api/FieldForce.Api.csproj

COPY src/ src/
RUN dotnet publish src/FieldForce.Api/FieldForce.Api.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

# ---- runtime ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
# uploads folder owned by the non-root "app" user so the named volume is writable
RUN mkdir -p /app/uploads && chown -R $APP_UID /app/uploads
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "FieldForce.Api.dll"]
