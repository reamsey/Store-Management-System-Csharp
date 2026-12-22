using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Store.Contracts.Events;
using Store.EventBus;
using Store.Inventory.Domain.Entities;

namespace Store.Inventory.Infrastructure.Handlers;

public sealed class ProductCreatedEventHandler(ILogger<ProductCreatedEventHandler> logger)
    : IIntegrationEventHandler<ProductCreatedEvent>
{
    public Task HandleAsync(ProductCreatedEvent @event, CancellationToken cancellationToken = default)
    {
        logger.LogInformation(
            "Inventory module registered product {ProductId} (SKU={Sku}, Barcode={Barcode}) for business {BusinessId}",
            @event.ProductId, @event.Sku, @event.Barcode, @event.BusinessId);
        return Task.CompletedTask;
    }
}

public sealed class GoodsReceivedEventHandler(
    InventoryDbContext db,
    ILogger<GoodsReceivedEventHandler> logger)
    : IIntegrationEventHandler<GoodsReceivedEvent>
{
    public async Task HandleAsync(GoodsReceivedEvent @event, CancellationToken cancellationToken = default)
    {
        foreach (var item in @event.Items)
        {
            var movementKey = $"goods-received:{@event.ReceiptId}:{item.ProductId}";
            var exists = await db.StockMovements.AnyAsync(m => m.IdempotencyKey == movementKey, cancellationToken);
            if (exists)
            {
                logger.LogInformation("Skipping duplicate GoodsReceived movement {Key}", movementKey);
                continue;
            }

            var balance = await db.StockBalances
                .FirstOrDefaultAsync(b => b.WarehouseId == @event.WarehouseId && b.ProductId == item.ProductId, cancellationToken);

            if (balance is null)
            {
                balance = new StockBalance
                {
                    BusinessId = @event.BusinessId,
                    BranchId = @event.BranchId ?? Guid.Empty,
                    WarehouseId = @event.WarehouseId,
                    ProductId = item.ProductId,
                    QuantityOnHand = item.Quantity,
                    AverageCost = item.UnitCost
                };
                db.StockBalances.Add(balance);
            }
            else
            {
                var totalValue = (balance.QuantityOnHand * balance.AverageCost) + (item.Quantity * item.UnitCost);
                balance.QuantityOnHand += item.Quantity;
                if (balance.QuantityOnHand > 0)
                    balance.AverageCost = totalValue / balance.QuantityOnHand;
            }

            db.StockMovements.Add(new StockMovement
            {
                BusinessId = @event.BusinessId,
                BranchId = @event.BranchId ?? Guid.Empty,
                WarehouseId = @event.WarehouseId,
                ProductId = item.ProductId,
                MovementType = StockMovementType.GoodsReceived,
                DeltaQuantity = item.Quantity,
                BalanceAfter = balance.QuantityOnHand,
                UnitCost = item.UnitCost,
                ReferenceId = @event.ReceiptId.ToString(),
                IdempotencyKey = movementKey,
                Reason = $"PO {@event.PurchaseOrderId} received",
                PerformedBy = "system"
            });
        }

        await db.SaveChangesAsync(cancellationToken);
    }
}

public sealed class SaleCompletedEventHandler(
    InventoryDbContext db,
    IEventBus eventBus,
    ILogger<SaleCompletedEventHandler> logger)
    : IIntegrationEventHandler<SaleCompletedEvent>
{
    public async Task HandleAsync(SaleCompletedEvent @event, CancellationToken cancellationToken = default)
    {
        var lowStockAlerts = new List<LowStockDetectedEvent>();

        foreach (var item in @event.Items)
        {
            var movementKey = $"sale-deduct:{@event.SaleId}:{item.WarehouseId}:{item.ProductId}";
            var exists = await db.StockMovements.AnyAsync(m => m.IdempotencyKey == movementKey, cancellationToken);
            if (exists)
            {
                logger.LogInformation("Skipping duplicate SaleCompleted movement {Key}", movementKey);
                continue;
            }

            var balance = await db.StockBalances
                .FirstOrDefaultAsync(b => b.WarehouseId == item.WarehouseId && b.ProductId == item.ProductId, cancellationToken);

            if (balance is null)
            {
                balance = new StockBalance
                {
                    BusinessId = @event.BusinessId,
                    BranchId = @event.BranchId ?? Guid.Empty,
                    WarehouseId = item.WarehouseId,
                    ProductId = item.ProductId,
                    QuantityOnHand = -item.Quantity
                };
                db.StockBalances.Add(balance);
            }
            else
            {
                balance.QuantityOnHand -= item.Quantity;
            }

            db.StockMovements.Add(new StockMovement
            {
                BusinessId = @event.BusinessId,
                BranchId = @event.BranchId ?? Guid.Empty,
                WarehouseId = item.WarehouseId,
                ProductId = item.ProductId,
                MovementType = StockMovementType.SaleDeducted,
                DeltaQuantity = -item.Quantity,
                BalanceAfter = balance.QuantityOnHand,
                UnitCost = balance.AverageCost,
                ReferenceId = @event.SaleId.ToString(),
                IdempotencyKey = movementKey,
                Reason = $"Sale {@event.SaleId} completed",
                PerformedBy = "pos"
            });

            if (balance.ReorderLevel > 0 && balance.QuantityOnHand <= balance.ReorderLevel)
            {
                lowStockAlerts.Add(new LowStockDetectedEvent(
                    Guid.CreateVersion7(),
                    $"low-stock:{balance.WarehouseId}:{balance.ProductId}:{@event.SaleId}",
                    DateTimeOffset.UtcNow,
                    balance.BusinessId,
                    balance.BranchId,
                    balance.WarehouseId,
                    balance.ProductId,
                    balance.QuantityOnHand,
                    balance.ReorderLevel));
            }
        }

        await db.SaveChangesAsync(cancellationToken);

        foreach (var alert in lowStockAlerts)
        {
            await eventBus.PublishAsync(alert, cancellationToken);
        }
    }
}
