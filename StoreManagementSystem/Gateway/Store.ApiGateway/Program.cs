using Store.Observability;

var builder = WebApplication.CreateBuilder(args);

builder.AddStoreObservability("Store.ApiGateway");

builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(
                "http://localhost:4200",
                "http://localhost:4201",
                "http://localhost:4202")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials());
});

var app = builder.Build();

app.UseStoreObservability();
app.UseCors();

app.MapGet("/health", () => Results.Ok(new
{
    service = "Store.ApiGateway",
    status = "healthy",
    timestamp = DateTimeOffset.UtcNow
}));

app.MapReverseProxy();

app.Run();
