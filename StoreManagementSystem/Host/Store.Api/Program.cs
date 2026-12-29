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

// Database backup download endpoint (portable JSON snapshot with SHA-256 integrity checksum)
app.MapGet("/api/v1/system/backup/download", async (
    IdentityAccessDbContext identityDb,
    BusinessDbContext businessDb,
    ProductDbContext productDb,
    InventoryDbContext inventoryDb,
    PurchaseDbContext purchaseDb,
    SalesPaymentDbContext salesDb,
    HttpResponse response,
    CancellationToken ct) =>
{
    var timestamp = DateTimeOffset.UtcNow;
    var snapshot = new
    {
        backupVersion = "1.0",
        application = "Store Management System",
        createdAtUtc = timestamp,
        schemas = new
        {
            identity_access = new
            {
                users = await identityDb.Users.AsNoTracking().ToListAsync(ct),
                roles = await identityDb.Roles.AsNoTracking().ToListAsync(ct),
                permissions = await identityDb.Permissions.AsNoTracking().ToListAsync(ct)
            },
            business = new
            {
                companies = await businessDb.Companies.AsNoTracking().ToListAsync(ct),
                stores = await businessDb.Stores.AsNoTracking().ToListAsync(ct),
                branches = await businessDb.Branches.AsNoTracking().ToListAsync(ct)
            },
            product = new
            {
                categories = await productDb.Categories.AsNoTracking().ToListAsync(ct),
                products = await productDb.Products.AsNoTracking().ToListAsync(ct)
            },
            inventory = new
            {
                warehouses = await inventoryDb.Warehouses.AsNoTracking().ToListAsync(ct),
                balances = await inventoryDb.StockBalances.AsNoTracking().ToListAsync(ct),
                movements = await inventoryDb.StockMovements.AsNoTracking().ToListAsync(ct)
            },
            purchase = new
            {
                suppliers = await purchaseDb.Suppliers.AsNoTracking().ToListAsync(ct),
                orders = await purchaseDb.PurchaseOrders.AsNoTracking().Include(o => o.Items).Include(o => o.Invoices).ToListAsync(ct)
            },
            sales_payment = new
            {
                shifts = await salesDb.CashierShifts.AsNoTracking().ToListAsync(ct),
                sales = await salesDb.Sales.AsNoTracking().Include(s => s.Items).Include(s => s.Payments).ToListAsync(ct)
            }
        }
    };

    var jsonBytes = System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(
        snapshot,
        new System.Text.Json.JsonSerializerOptions { WriteIndented = true, ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles });

    var sha256 = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(jsonBytes));
    var fileName = $"store_management_backup_{timestamp:yyyyMMdd_HHmmss}.json";

    response.Headers.Append("X-Backup-Checksum-Sha256", sha256);
    response.Headers.Append("Access-Control-Expose-Headers", "X-Backup-Checksum-Sha256, Content-Disposition");

    return Results.File(jsonBytes, "application/json", fileName);
}).WithTags("System Backup");

// Object Storage (SeaweedFS S3 / MinIO-compatible) media upload & proxy endpoints
var s3Endpoint = (builder.Configuration["MinIO:Endpoint"] ?? "http://localhost:9000").TrimEnd('/');
if (!s3Endpoint.StartsWith("http", StringComparison.OrdinalIgnoreCase))
    s3Endpoint = $"http://{s3Endpoint}";

var mediaGroup = app.MapGroup("/api/v1/media").WithTags("Media Storage");

mediaGroup.MapPost("/upload", async (IFormFile file, string? folder, CancellationToken ct) =>
{
    if (file is null || file.Length == 0)
        return Results.BadRequest(new { error = "File is required." });

    var allowedTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "image/png", "image/jpeg", "image/webp"
    };
    if (!allowedTypes.Contains(file.ContentType))
        return Results.BadRequest(new { error = "Only PNG, JPG, and WebP images are allowed." });

    if (file.Length > 5 * 1024 * 1024)
        return Results.BadRequest(new { error = "File size must be 5 MB or less." });

    var safeFolder = string.IsNullOrWhiteSpace(folder) ? "logos" : new string(folder.Where(c => char.IsLetterOrDigit(c) || c == '-' || c == '_').ToArray());
    var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
    if (string.IsNullOrEmpty(ext)) ext = file.ContentType switch { "image/png" => ".png", "image/webp" => ".webp", _ => ".jpg" };
    var key = $"{safeFolder}/{Guid.CreateVersion7()}{ext}";
    const string bucket = "store-media";

    using var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
    // Ensure bucket exists (idempotent PUT on SeaweedFS S3)
    await httpClient.PutAsync($"{s3Endpoint}/{bucket}", content: null, ct);

    await using var stream = file.OpenReadStream();
    using var putContent = new StreamContent(stream);
    putContent.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(file.ContentType);

    var putRes = await httpClient.PutAsync($"{s3Endpoint}/{bucket}/{key}", putContent, ct);
    if (!putRes.IsSuccessStatusCode)
        return Results.Problem($"Object storage upload failed ({(int)putRes.StatusCode}). Ensure store-s3 is running at {s3Endpoint}.");

    return Results.Ok(new
    {
        bucket,
        key,
        contentType = file.ContentType,
        size = file.Length,
        url = $"/api/v1/media/{bucket}/{key}"
    });
}).DisableAntiforgery();

mediaGroup.MapGet("/{bucket}/{**key}", async (string bucket, string key, CancellationToken ct) =>
{
    if (bucket.Contains("..") || key.Contains(".."))
        return Results.BadRequest(new { error = "Invalid object path." });

    using var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
    var getRes = await httpClient.GetAsync($"{s3Endpoint}/{bucket}/{key}", ct);
    if (!getRes.IsSuccessStatusCode)
        return Results.NotFound(new { error = "Media object not found." });

    var bytes = await getRes.Content.ReadAsByteArrayAsync(ct);
    var contentType = getRes.Content.Headers.ContentType?.ToString() ?? "application/octet-stream";
    return Results.File(bytes, contentType);
});

// Map all 6 Phase-1 modules
app.MapIdentityAccessEndpoints();
app.MapBusinessEndpoints();
app.MapProductEndpoints();
app.MapInventoryEndpoints();
app.MapPurchaseEndpoints();
app.MapSalesPaymentEndpoints();

app.MapPost("/api/v1/identity/seed-roles", async (IServiceProvider sp, ILogger<Program> logger, CancellationToken ct) =>
{
    var (rolesAdded, permissionsAdded, linksAdded) = await Store.Api.DatabaseInitializer.SeedRecommendedRolesAsync(sp, logger, ct);
    return Results.Ok(new { rolesAdded, permissionsAdded, linksAdded, totalRecommendedRoles = 10 });
}).WithTags("Identity & Access");

if (app.Configuration.GetValue("Database:AutoInitialize", false))
{
    await Store.Api.DatabaseInitializer.InitializeSchemasAsync(app.Services, app.Logger);
}

app.Run();
