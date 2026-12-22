using Store.Contracts.Events;
using Store.EventBus;

namespace Store.Api.Platform;

/// <summary>
/// Phase 5 starter notification handlers. Replace structured logging with
/// email, SMS, or Telegram providers when extracting the Notification service.
/// </summary>
public sealed class LowStockNotificationHandler(ILogger<LowStockNotificationHandler> logger)
    : IIntegrationEventHandler<LowStockDetectedEvent>
{
    public Task HandleAsync(LowStockDetectedEvent @event, CancellationToken cancellationToken = default)
    {
        logger.LogWarning(
            "[NOTIFICATION:LowStock] Business={BusinessId} Branch={BranchId} Warehouse={WarehouseId} Product={ProductId} Qty={Qty} <= Reorder={Reorder}",
            @event.BusinessId, @event.BranchId, @event.WarehouseId, @event.ProductId,
            @event.CurrentQuantity, @event.ReorderLevel);
        return Task.CompletedTask;
    }
}

public sealed class SaleCompletedNotificationHandler(ILogger<SaleCompletedNotificationHandler> logger)
    : IIntegrationEventHandler<SaleCompletedEvent>
{
    public Task HandleAsync(SaleCompletedEvent @event, CancellationToken cancellationToken = default)
    {
        logger.LogInformation(
            "[NOTIFICATION:SaleCompleted] Sale={SaleId} Branch={BranchId} Total={Total} Items={ItemCount}",
            @event.SaleId, @event.BranchId, @event.TotalAmount, @event.Items.Count);
        return Task.CompletedTask;
    }
}

public sealed class SaleRefundedNotificationHandler(ILogger<SaleRefundedNotificationHandler> logger)
    : IIntegrationEventHandler<SaleRefundedEvent>
{
    public Task HandleAsync(SaleRefundedEvent @event, CancellationToken cancellationToken = default)
    {
        logger.LogWarning(
            "[NOTIFICATION:SaleRefunded] Refund={RefundId} OriginalSale={OriginalSaleId} Amount={Amount} Reason={Reason}",
            @event.RefundId, @event.OriginalSaleId, @event.RefundAmount, @event.Reason);
        return Task.CompletedTask;
    }
}
