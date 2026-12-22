using Store.EventBus;

namespace Store.Contracts.Events;

public sealed record ProductCreatedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid ProductId,
    string Sku,
    string Barcode,
    string Name,
    decimal BasePrice) : IIntegrationEvent;

public sealed record GoodsReceivedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid PurchaseOrderId,
    Guid ReceiptId,
    Guid WarehouseId,
    IReadOnlyList<ReceivedItemDto> Items) : IIntegrationEvent;

public sealed record ReceivedItemDto(Guid ProductId, decimal Quantity, decimal UnitCost);

public sealed record StockAdjustedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid WarehouseId,
    Guid ProductId,
    decimal DeltaQuantity,
    string Reason,
    string PerformedBy) : IIntegrationEvent;

public sealed record LowStockDetectedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid WarehouseId,
    Guid ProductId,
    decimal CurrentQuantity,
    decimal ReorderLevel) : IIntegrationEvent;

public sealed record SaleCompletedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid SaleId,
    Guid ShiftId,
    decimal TotalAmount,
    IReadOnlyList<SoldItemDto> Items) : IIntegrationEvent;

public sealed record SoldItemDto(Guid ProductId, Guid WarehouseId, decimal Quantity, decimal UnitPrice);

public sealed record PaymentCompletedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid PaymentId,
    Guid SaleId,
    string Method,
    decimal Amount,
    string Currency) : IIntegrationEvent;

public sealed record SaleRefundedEvent(
    Guid EventId,
    string IdempotencyKey,
    DateTimeOffset OccurredAt,
    Guid BusinessId,
    Guid? BranchId,
    Guid RefundId,
    Guid OriginalSaleId,
    decimal RefundAmount,
    string Reason) : IIntegrationEvent;
