using Store.Purchase.Domain.Entities;

namespace Store.Purchase.Application.Contracts;

public sealed record CreateSupplierRequest(
    Guid BusinessId,
    string Code,
    string Name,
    string? ContactName = null,
    string? Phone = null,
    string? Email = null,
    string? Address = null);

public sealed record UpdateSupplierRequest(
    string Code,
    string Name,
    string? ContactName = null,
    string? Phone = null,
    string? Email = null,
    string? Address = null,
    bool IsActive = true);

public sealed record SupplierDto(
    Guid Id,
    Guid BusinessId,
    string Code,
    string Name,
    string? ContactName,
    string? Phone,
    string? Email,
    string? Address,
    bool IsActive);

public sealed record PurchaseOrderItemRequest(Guid ProductId, decimal Quantity, decimal UnitCost);

public sealed record CreatePurchaseOrderRequest(
    Guid BusinessId,
    Guid BranchId,
    Guid SupplierId,
    Guid WarehouseId,
    string OrderNumber,
    IReadOnlyList<PurchaseOrderItemRequest> Items,
    string? Notes = null);

public sealed record ApprovePurchaseRequest(string ApprovedBy = "owner");

public sealed record RecordSupplierInvoiceRequest(
    string InvoiceNumber,
    decimal? Amount = null,
    DateTimeOffset? DueDate = null);

public sealed record SupplierInvoiceDto(
    Guid Id,
    Guid PurchaseOrderId,
    string InvoiceNumber,
    decimal Amount,
    decimal PaidAmount,
    SupplierInvoiceStatus Status,
    DateTimeOffset InvoicedAt,
    DateTimeOffset? DueDate);

public sealed record RecordSupplierPaymentRequest(
    decimal Amount,
    string PaymentMethod = "BankTransfer",
    string? ReferenceNumber = null,
    string PaidBy = "owner");

public sealed record SupplierPaymentDto(
    Guid Id,
    Guid SupplierInvoiceId,
    decimal Amount,
    string PaymentMethod,
    string? ReferenceNumber,
    SupplierInvoiceStatus InvoiceStatus,
    DateTimeOffset PaidAt);

public sealed record PurchaseOrderItemDto(
    Guid Id,
    Guid ProductId,
    decimal OrderedQuantity,
    decimal ReceivedQuantity,
    decimal UnitCost);

public sealed record PurchaseOrderDto(
    Guid Id,
    Guid BusinessId,
    Guid BranchId,
    Guid SupplierId,
    Guid WarehouseId,
    string OrderNumber,
    PurchaseOrderStatus Status,
    decimal TotalAmount,
    IReadOnlyList<PurchaseOrderItemDto> Items,
    DateTimeOffset CreatedAt,
    DateTimeOffset? SubmittedAt = null,
    string? ApprovedBy = null,
    DateTimeOffset? ApprovedAt = null,
    DateTimeOffset? CompletedAt = null,
    Guid? LatestInvoiceId = null);

public sealed record ReceiveGoodsItemRequest(Guid ProductId, decimal QuantityReceived, decimal UnitCost);

public sealed record ReceiveGoodsRequest(
    string? ReceiptNumber = null,
    string? ReceivedBy = "staff",
    string? IdempotencyKey = null,
    IReadOnlyList<ReceiveGoodsItemRequest>? Items = null);

public sealed record GoodsReceiptDto(
    Guid Id,
    Guid PurchaseOrderId,
    Guid WarehouseId,
    string ReceiptNumber,
    PurchaseOrderStatus OrderStatus,
    DateTimeOffset ReceivedAt);
