using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Contracts.Events;
using Store.EventBus;
using Store.Inventory.Application.Contracts;
using Store.Inventory.Domain;
using Store.Inventory.Domain.Entities;
using Store.Inventory.Infrastructure;
using Store.Inventory.Infrastructure.Handlers;
using Store.SharedKernel;

namespace Store.Inventory.Api;

public static class InventoryModule
{
    public static IServiceCollection AddInventoryModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<InventoryDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", InventoryDomainAssembly.SchemaName)));

        services.AddScoped<IIntegrationEventHandler<ProductCreatedEvent>, ProductCreatedEventHandler>();
        services.AddScoped<IIntegrationEventHandler<GoodsReceivedEvent>, GoodsReceivedEventHandler>();
        services.AddScoped<IIntegrationEventHandler<SaleCompletedEvent>, SaleCompletedEventHandler>();

        return services;
    }

    public static IEndpointRouteBuilder MapInventoryEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/inventory").WithTags("Inventory");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "Inventory",
            schema = InventoryDomainAssembly.SchemaName,
            status = "healthy"
        }));

        // Warehouses
        group.MapGet("/warehouses", async (Guid? businessId, Guid? branchId, InventoryDbContext db, CancellationToken ct) =>
        {
            var query = db.Warehouses.AsNoTracking();
            if (businessId.HasValue) query = query.Where(w => w.BusinessId == businessId.Value);
            if (branchId.HasValue) query = query.Where(w => w.BranchId == branchId.Value);

            var items = await query
                .OrderBy(w => w.Name)
                .Select(w => new WarehouseDto(w.Id, w.BusinessId, w.BranchId, w.Code, w.Name, w.IsDefault, w.IsActive))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/warehouses", async (CreateWarehouseRequest req, InventoryDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var warehouse = new Warehouse
            {
                BusinessId = req.BusinessId,
                BranchId = req.BranchId,
                Code = req.Code.Trim().ToUpperInvariant(),
                Name = req.Name.Trim(),
                IsDefault = req.IsDefault
            };

            db.Warehouses.Add(warehouse);
            await db.SaveChangesAsync(ct);

            var dto = new WarehouseDto(warehouse.Id, warehouse.BusinessId, warehouse.BranchId, warehouse.Code, warehouse.Name, warehouse.IsDefault, warehouse.IsActive);
            return Results.Created($"/api/v1/inventory/warehouses/{warehouse.Id}", dto);
        });

        // Stock balances & movements
        group.MapGet("/balances", async (Guid? warehouseId, Guid? productId, InventoryDbContext db, CancellationToken ct) =>
        {
            var query = db.StockBalances.AsNoTracking();
            if (warehouseId.HasValue) query = query.Where(b => b.WarehouseId == warehouseId.Value);
            if (productId.HasValue) query = query.Where(b => b.ProductId == productId.Value);

            var items = await query
                .Select(b => new StockBalanceDto(b.Id, b.BusinessId, b.BranchId, b.WarehouseId, b.ProductId, b.QuantityOnHand, b.ReorderLevel, b.AverageCost))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapGet("/movements", async (Guid? warehouseId, Guid? productId, InventoryDbContext db, CancellationToken ct) =>
        {
            var query = db.StockMovements.AsNoTracking();
            if (warehouseId.HasValue) query = query.Where(m => m.WarehouseId == warehouseId.Value);
            if (productId.HasValue) query = query.Where(m => m.ProductId == productId.Value);

            var items = await query
                .OrderByDescending(m => m.CreatedAt)
                .Take(200)
                .Select(m => new StockMovementDto(
                    m.Id, m.WarehouseId, m.ProductId, m.MovementType, m.DeltaQuantity,
                    m.BalanceAfter, m.UnitCost, m.ReferenceId, m.Reason, m.PerformedBy, m.CreatedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        // Manual stock adjustment
        group.MapPost("/adjustments", async (AdjustStockRequest req, InventoryDbContext db, IEventBus eventBus, CancellationToken ct) =>
        {
            var idempotencyKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"stock-adjust:{Guid.CreateVersion7()}"
                : req.IdempotencyKey.Trim();

            var duplicate = await db.StockMovements.AnyAsync(m => m.IdempotencyKey == idempotencyKey, ct);
            if (duplicate)
                return Results.Conflict(new { error = "Duplicate adjustment idempotency key." });

            var balance = await db.StockBalances
                .FirstOrDefaultAsync(b => b.WarehouseId == req.WarehouseId && b.ProductId == req.ProductId, ct);

            if (balance is null)
            {
                balance = new StockBalance
                {
                    BusinessId = req.BusinessId,
                    BranchId = req.BranchId,
                    WarehouseId = req.WarehouseId,
                    ProductId = req.ProductId,
                    QuantityOnHand = req.DeltaQuantity,
                    ReorderLevel = req.ReorderLevel ?? 0,
                    AverageCost = req.UnitCost ?? 0
                };
                db.StockBalances.Add(balance);
            }
            else
            {
                balance.QuantityOnHand += req.DeltaQuantity;
                if (req.ReorderLevel.HasValue) balance.ReorderLevel = req.ReorderLevel.Value;
                if (req.UnitCost.HasValue) balance.AverageCost = req.UnitCost.Value;
            }

            db.StockMovements.Add(new StockMovement
            {
                BusinessId = req.BusinessId,
                BranchId = req.BranchId,
                WarehouseId = req.WarehouseId,
                ProductId = req.ProductId,
                MovementType = StockMovementType.ManualAdjustment,
                DeltaQuantity = req.DeltaQuantity,
                BalanceAfter = balance.QuantityOnHand,
                UnitCost = balance.AverageCost,
                IdempotencyKey = idempotencyKey,
                Reason = req.Reason,
                PerformedBy = req.PerformedBy
            });

            var adjustedEvent = new StockAdjustedEvent(
                Guid.CreateVersion7(), idempotencyKey, DateTimeOffset.UtcNow,
                req.BusinessId, req.BranchId, req.WarehouseId, req.ProductId,
                req.DeltaQuantity, req.Reason, req.PerformedBy);

            db.OutboxMessages.Add(new OutboxMessage
            {
                EventType = nameof(StockAdjustedEvent),
                PayloadJson = JsonSerializer.Serialize(adjustedEvent),
                IdempotencyKey = idempotencyKey,
                OccurredAt = adjustedEvent.OccurredAt
            });

            await db.SaveChangesAsync(ct);
            await eventBus.PublishAsync(adjustedEvent, ct);

            if (balance.ReorderLevel > 0 && balance.QuantityOnHand <= balance.ReorderLevel)
            {
                var lowStockEvent = new LowStockDetectedEvent(
                    Guid.CreateVersion7(), $"low-stock:{balance.WarehouseId}:{balance.ProductId}:{DateTimeOffset.UtcNow:yyyyMMddHH}",
                    DateTimeOffset.UtcNow, balance.BusinessId, balance.BranchId,
                    balance.WarehouseId, balance.ProductId, balance.QuantityOnHand, balance.ReorderLevel);
                await eventBus.PublishAsync(lowStockEvent, ct);
            }

            return Results.Ok(new StockBalanceDto(
                balance.Id, balance.BusinessId, balance.BranchId, balance.WarehouseId,
                balance.ProductId, balance.QuantityOnHand, balance.ReorderLevel, balance.AverageCost));
        });

        // Inter-branch / inter-warehouse transfer
        group.MapPost("/transfers", async (TransferStockRequest req, InventoryDbContext db, CancellationToken ct) =>
        {
            if (req.Quantity <= 0)
                return Results.BadRequest(new { error = "Transfer quantity must be greater than zero." });

            var baseKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"transfer:{Guid.CreateVersion7()}"
                : req.IdempotencyKey.Trim();

            var source = await db.StockBalances
                .FirstOrDefaultAsync(b => b.WarehouseId == req.FromWarehouseId && b.ProductId == req.ProductId, ct);

            if (source is null || source.QuantityOnHand < req.Quantity)
                return Results.BadRequest(new { error = "Insufficient stock in source warehouse." });

            var dest = await db.StockBalances
                .FirstOrDefaultAsync(b => b.WarehouseId == req.ToWarehouseId && b.ProductId == req.ProductId, ct);

            source.QuantityOnHand -= req.Quantity;

            if (dest is null)
            {
                dest = new StockBalance
                {
                    BusinessId = req.BusinessId,
                    BranchId = req.ToBranchId,
                    WarehouseId = req.ToWarehouseId,
                    ProductId = req.ProductId,
                    QuantityOnHand = req.Quantity,
                    AverageCost = source.AverageCost
                };
                db.StockBalances.Add(dest);
            }
            else
            {
                var totalValue = (dest.QuantityOnHand * dest.AverageCost) + (req.Quantity * source.AverageCost);
                dest.QuantityOnHand += req.Quantity;
                if (dest.QuantityOnHand > 0)
                    dest.AverageCost = totalValue / dest.QuantityOnHand;
            }

            db.StockMovements.Add(new StockMovement
            {
                BusinessId = req.BusinessId,
                BranchId = req.FromBranchId,
                WarehouseId = req.FromWarehouseId,
                ProductId = req.ProductId,
                MovementType = StockMovementType.TransferOut,
                DeltaQuantity = -req.Quantity,
                BalanceAfter = source.QuantityOnHand,
                UnitCost = source.AverageCost,
                IdempotencyKey = $"{baseKey}:out",
                Reason = req.Reason,
                PerformedBy = req.PerformedBy
            });

            db.StockMovements.Add(new StockMovement
            {
                BusinessId = req.BusinessId,
                BranchId = req.ToBranchId,
                WarehouseId = req.ToWarehouseId,
                ProductId = req.ProductId,
                MovementType = StockMovementType.TransferIn,
                DeltaQuantity = req.Quantity,
                BalanceAfter = dest.QuantityOnHand,
                UnitCost = source.AverageCost,
                IdempotencyKey = $"{baseKey}:in",
                Reason = req.Reason,
                PerformedBy = req.PerformedBy
            });

            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                transferKey = baseKey,
                sourceBalanceAfter = source.QuantityOnHand,
                destinationBalanceAfter = dest.QuantityOnHand
            });
        });

        return endpoints;
    }
}
