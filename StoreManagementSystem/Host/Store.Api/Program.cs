using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Store.Api.Platform;
using Store.Business.Api;
using Store.Business.Infrastructure;
using Store.Common;
using Store.Contracts.Events;
using Store.EventBus;
using Store.IdentityAccess.Api;
using Store.IdentityAccess.Infrastructure;
using Store.Inventory.Api;
using Store.Inventory.Infrastructure;
using Store.Observability;
using Store.Product.Api;
using Store.Product.Infrastructure;
using Store.Purchase.Api;
using Store.Purchase.Infrastructure;
using Store.SalesPayment.Api;
using Store.SalesPayment.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.AddStoreObservability("Store.Api");

builder.Services.AddOpenApi();
builder.Services.AddInMemoryEventBus();

// Phase 5 starter notification handlers & outbox relay (swappable for Kafka)
builder.Services.AddScoped<IIntegrationEventHandler<LowStockDetectedEvent>, LowStockNotificationHandler>();
builder.Services.AddScoped<IIntegrationEventHandler<SaleCompletedEvent>, SaleCompletedNotificationHandler>();
builder.Services.AddScoped<IIntegrationEventHandler<SaleRefundedEvent>, SaleRefundedNotificationHandler>();
builder.Services.AddScoped<IOutboxPublisher, LoggingOutboxPublisher>();
builder.Services.AddHostedService<OutboxRelayBackgroundService>();

// Authentication (Keycloak OIDC / JWT)
var keycloakAuthority = builder.Configuration["Authentication:Authority"];
if (!string.IsNullOrWhiteSpace(keycloakAuthority))
{
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.Authority = keycloakAuthority;
            options.Audience = builder.Configuration["Authentication:Audience"] ?? "store-api";
            options.RequireHttpsMetadata = builder.Configuration.GetValue("Authentication:RequireHttpsMetadata", true);
        });
}
else
{
    builder.Services.AddAuthentication();
}

// Fine-grained permission-based authorization policies (e.g., Product.Create, Sales.Refund)
builder.Services.AddAuthorization(options =>
{
    foreach (var permission in Permissions.All)
    {
        options.AddPolicy(permission, policy =>
            policy.RequireAuthenticatedUser()
                  .RequireClaim("permission", permission));
    }
});

// Register the 6 Phase-1 modules (strict schema-per-module boundaries)
builder.Services
    .AddIdentityAccessModule(builder.Configuration)
    .AddBusinessModule(builder.Configuration)
    .AddProductModule(builder.Configuration)
    .AddInventoryModule(builder.Configuration)
    .AddPurchaseModule(builder.Configuration)
    .AddSalesPaymentModule(builder.Configuration);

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
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/api/v1/health", () => Results.Ok(new
{
    service = "Store.Api",
    mode = builder.Configuration["Deployment:Mode"] ?? "HybridNode",
    status = "healthy",
    timestamp = DateTimeOffset.UtcNow
})).WithTags("Health");

// Map hybrid cloud <-> local branch sync endpoint placeholders
var syncGroup = app.MapGroup("/api/v1/sync").WithTags("Hybrid Sync");
syncGroup.MapGet("/status", () => Results.Ok(new
{
    nodeId = builder.Configuration["Deployment:NodeId"] ?? "local-branch-01",
    mode = builder.Configuration["Deployment:Mode"] ?? "HybridNode",
    status = "ready"
}));

syncGroup.MapGet("/outbox", async (
    IdentityAccessDbContext identityDb,
    BusinessDbContext businessDb,
    ProductDbContext productDb,
    InventoryDbContext inventoryDb,
    PurchaseDbContext purchaseDb,
    SalesPaymentDbContext salesDb,
    CancellationToken ct) =>
{
    var summary = new[]
    {
        new { schema = "identity_access", pending = await identityDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) },
        new { schema = "business", pending = await businessDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) },
        new { schema = "product", pending = await productDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) },
        new { schema = "inventory", pending = await inventoryDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) },
        new { schema = "purchase", pending = await purchaseDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) },
        new { schema = "sales_payment", pending = await salesDb.OutboxMessages.CountAsync(m => m.ProcessedAt == null, ct) }
    };

    return Results.Ok(new
    {
        totalPending = summary.Sum(s => s.pending),
        schemas = summary
    });
});

// Map all 6 Phase-1 modules
app.MapIdentityAccessEndpoints();
app.MapBusinessEndpoints();
app.MapProductEndpoints();
app.MapInventoryEndpoints();
app.MapPurchaseEndpoints();
app.MapSalesPaymentEndpoints();

if (app.Configuration.GetValue("Database:AutoInitialize", false))
{
    await Store.Api.DatabaseInitializer.InitializeSchemasAsync(app.Services, app.Logger);
}

app.Run();
