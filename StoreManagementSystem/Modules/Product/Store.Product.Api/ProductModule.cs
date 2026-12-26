using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Contracts.Events;
using Store.EventBus;
using Store.Product.Application.Contracts;
using Store.Product.Domain;
using Store.Product.Domain.Entities;
using Store.Product.Infrastructure;
using Store.SharedKernel;

namespace Store.Product.Api;

public static class ProductModule
{
    public static IServiceCollection AddProductModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<ProductDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", ProductDomainAssembly.SchemaName)));

        return services;
    }

    public static IEndpointRouteBuilder MapProductEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/products").WithTags("Products");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "Product",
            schema = ProductDomainAssembly.SchemaName,
            status = "healthy"
        }));

        // Categories
        group.MapGet("/categories", async (Guid? businessId, ProductDbContext db, CancellationToken ct) =>
        {
            var query = db.Categories.AsNoTracking();
            if (businessId.HasValue) query = query.Where(c => c.BusinessId == businessId.Value);

            var items = await query
                .OrderBy(c => c.Name)
                .Select(c => new CategoryDto(c.Id, c.BusinessId, c.ParentCategoryId, c.Code, c.Name, c.IsActive))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/categories", async (CreateCategoryRequest req, ProductDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var category = new Category
            {
                BusinessId = req.BusinessId,
                ParentCategoryId = req.ParentCategoryId,
                Code = req.Code.Trim().ToUpperInvariant(),
                Name = req.Name.Trim()
            };

            db.Categories.Add(category);
            await db.SaveChangesAsync(ct);

            var dto = new CategoryDto(category.Id, category.BusinessId, category.ParentCategoryId, category.Code, category.Name, category.IsActive);
            return Results.Created($"/api/v1/products/categories/{category.Id}", dto);
        });

        // Products
        group.MapGet("/", async (Guid? businessId, Guid? categoryId, ProductDbContext db, CancellationToken ct) =>
        {
            var query = db.Products.AsNoTracking();
            if (businessId.HasValue) query = query.Where(p => p.BusinessId == businessId.Value);
            if (categoryId.HasValue) query = query.Where(p => p.CategoryId == categoryId.Value);

            var items = await query
                .OrderBy(p => p.Name)
                .Select(p => new ProductDto(
                    p.Id, p.BusinessId, p.CategoryId, p.Sku, p.Barcode, p.Name, p.Description,
                    p.UnitCode, p.CostPrice, p.BasePrice, p.TaxRatePercent, p.TrackInventory,
                    p.PrimaryMediaKey, p.IsActive, p.CreatedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapGet("/by-barcode/{barcode}", async (string barcode, Guid businessId, ProductDbContext db, CancellationToken ct) =>
        {
            var product = await db.Products.AsNoTracking()
                .Where(p => p.BusinessId == businessId && p.Barcode == barcode)
                .Select(p => new ProductDto(
                    p.Id, p.BusinessId, p.CategoryId, p.Sku, p.Barcode, p.Name, p.Description,
                    p.UnitCode, p.CostPrice, p.BasePrice, p.TaxRatePercent, p.TrackInventory,
                    p.PrimaryMediaKey, p.IsActive, p.CreatedAt))
                .FirstOrDefaultAsync(ct);

            return product is null ? Results.NotFound() : Results.Ok(product);
        });

        group.MapPost("/", async (CreateProductRequest req, ProductDbContext db, IEventBus eventBus, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Sku) || string.IsNullOrWhiteSpace(req.Barcode) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Sku, Barcode, and Name are required." });

            var categoryExists = await db.Categories.AnyAsync(c => c.Id == req.CategoryId && c.BusinessId == req.BusinessId, ct);
            if (!categoryExists)
                return Results.NotFound(new { error = "Category not found for this business." });

            var normalizedSku = req.Sku.Trim().ToUpperInvariant();
            var normalizedBarcode = req.Barcode.Trim();
            var duplicate = await db.Products.AnyAsync(
                p => p.BusinessId == req.BusinessId && (p.Sku == normalizedSku || p.Barcode == normalizedBarcode), ct);
            if (duplicate)
                return Results.Conflict(new { error = $"A product with SKU '{normalizedSku}' or barcode '{normalizedBarcode}' already exists." });

            var product = new ProductItem
            {
                BusinessId = req.BusinessId,
                CategoryId = req.CategoryId,
                Sku = normalizedSku,
                Barcode = normalizedBarcode,
                Name = req.Name.Trim(),
                Description = req.Description?.Trim(),
                UnitCode = req.UnitCode.Trim().ToUpperInvariant(),
                CostPrice = req.CostPrice,
                BasePrice = req.BasePrice,
                TaxRatePercent = req.TaxRatePercent,
                TrackInventory = req.TrackInventory,
                PrimaryMediaKey = req.PrimaryMediaKey?.Trim()
            };

            var idempotencyKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"product-created:{product.Id}"
                : req.IdempotencyKey.Trim();

            var integrationEvent = new ProductCreatedEvent(
                EventId: Guid.CreateVersion7(),
                IdempotencyKey: idempotencyKey,
                OccurredAt: DateTimeOffset.UtcNow,
                BusinessId: product.BusinessId,
                BranchId: null,
                ProductId: product.Id,
                Sku: product.Sku,
                Barcode: product.Barcode,
                Name: product.Name,
                BasePrice: product.BasePrice);

            db.Products.Add(product);
            db.OutboxMessages.Add(new OutboxMessage
            {
                EventType = nameof(ProductCreatedEvent),
                PayloadJson = JsonSerializer.Serialize(integrationEvent),
                IdempotencyKey = idempotencyKey,
                OccurredAt = integrationEvent.OccurredAt
            });

            await db.SaveChangesAsync(ct);

            // In Phase 1, publish in-process immediately (Kafka outbox relay replaces this in Phase 5)
            await eventBus.PublishAsync(integrationEvent, ct);

            var dto = new ProductDto(
                product.Id, product.BusinessId, product.CategoryId, product.Sku, product.Barcode,
                product.Name, product.Description, product.UnitCode, product.CostPrice, product.BasePrice,
                product.TaxRatePercent, product.TrackInventory, product.PrimaryMediaKey, product.IsActive,
                product.CreatedAt);

            return Results.Created($"/api/v1/products/{product.Id}", dto);
        });

        group.MapPut("/{id:guid}", async (Guid id, UpdateProductRequest req, ProductDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Sku) || string.IsNullOrWhiteSpace(req.Barcode) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Sku, Barcode, and Name are required." });

            var product = await db.Products.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (product is null)
                return Results.NotFound(new { error = "Product not found." });

            var categoryExists = await db.Categories.AnyAsync(c => c.Id == req.CategoryId && c.BusinessId == product.BusinessId, ct);
            if (!categoryExists)
                return Results.NotFound(new { error = "Category not found for this business." });

            var normalizedSku = req.Sku.Trim().ToUpperInvariant();
            var normalizedBarcode = req.Barcode.Trim();
            var duplicate = await db.Products.AnyAsync(
                p => p.BusinessId == product.BusinessId && p.Id != id && (p.Sku == normalizedSku || p.Barcode == normalizedBarcode), ct);
            if (duplicate)
                return Results.Conflict(new { error = $"Another product already uses SKU '{normalizedSku}' or barcode '{normalizedBarcode}'." });

            product.CategoryId = req.CategoryId;
            product.Sku = normalizedSku;
            product.Barcode = normalizedBarcode;
            product.Name = req.Name.Trim();
            product.Description = req.Description?.Trim();
            product.UnitCode = string.IsNullOrWhiteSpace(req.UnitCode) ? "PCS" : req.UnitCode.Trim().ToUpperInvariant();
            product.CostPrice = req.CostPrice;
            product.BasePrice = req.BasePrice;
            product.TaxRatePercent = req.TaxRatePercent;
            product.TrackInventory = req.TrackInventory;
            product.PrimaryMediaKey = req.PrimaryMediaKey?.Trim();
            product.IsActive = req.IsActive;

            await db.SaveChangesAsync(ct);

            var dto = new ProductDto(
                product.Id, product.BusinessId, product.CategoryId, product.Sku, product.Barcode,
                product.Name, product.Description, product.UnitCode, product.CostPrice, product.BasePrice,
                product.TaxRatePercent, product.TrackInventory, product.PrimaryMediaKey, product.IsActive,
                product.CreatedAt);

            return Results.Ok(dto);
        });

        group.MapDelete("/{id:guid}", async (Guid id, ProductDbContext db, CancellationToken ct) =>
        {
            var product = await db.Products.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (product is null)
                return Results.NotFound(new { error = "Product not found." });

            db.Products.Remove(product);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                return Results.Conflict(new { error = "Cannot delete this product because it is referenced by existing records." });
            }

            return Results.Ok(new { deleted = true, id });
        });

        return endpoints;
    }
}
