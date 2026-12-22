using Store.SalesPayment.Domain.Entities;

namespace Store.SalesPayment.Application.Contracts;

public sealed record OpenShiftRequest(
    Guid BusinessId,
    Guid BranchId,
    string CashierUserId,
    decimal OpeningFloat,
    string DrawerCode = "DRAWER-1");

public sealed record CloseShiftRequest(decimal CountedClosingCash);

public sealed record CashierShiftDto(
    Guid Id,
    Guid BusinessId,
    Guid BranchId,
    string CashierUserId,
    string DrawerCode,
    CashierShiftStatus Status,
    decimal OpeningFloat,
    decimal CashSalesTotal,
    decimal CashRefundsTotal,
    decimal ExpectedCash,
    decimal? CountedClosingCash,
    decimal? Variance,
    DateTimeOffset OpenedAt,
    DateTimeOffset? ClosedAt);

public sealed record CreateSaleItemRequest(
    Guid ProductId,
    Guid WarehouseId,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountAmount = 0,
    decimal TaxAmount = 0);

public sealed record CreatePaymentRequest(
    PaymentMethod Method,
    decimal Amount,
    string Currency = "USD",
    string? ReferenceCode = null);

public sealed record CompleteSaleRequest(
    Guid BusinessId,
    Guid BranchId,
    Guid ShiftId,
    string CashierUserId,
    IReadOnlyList<CreateSaleItemRequest> Items,
    IReadOnlyList<CreatePaymentRequest> Payments,
    string Currency = "USD",
    string? ReceiptNumber = null,
    string? IdempotencyKey = null);

public sealed record SaleItemDto(
    Guid Id,
    Guid ProductId,
    Guid WarehouseId,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountAmount,
    decimal TaxAmount,
    decimal LineTotal);

public sealed record PaymentDto(
    Guid Id,
    PaymentMethod Method,
    decimal Amount,
    string Currency,
    string? ReferenceCode,
    DateTimeOffset PaidAt);

public sealed record SaleDto(
    Guid Id,
    Guid BusinessId,
    Guid BranchId,
    Guid ShiftId,
    string ReceiptNumber,
    SaleStatus Status,
    decimal Subtotal,
    decimal DiscountTotal,
    decimal TaxTotal,
    decimal TotalAmount,
    string Currency,
    IReadOnlyList<SaleItemDto> Items,
    IReadOnlyList<PaymentDto> Payments,
    DateTimeOffset CompletedAt);

public sealed record RefundSaleRequest(
    Guid ShiftId,
    decimal RefundAmount,
    string Reason,
    string RefundedBy = "cashier",
    string? IdempotencyKey = null);

public sealed record SaleRefundDto(
    Guid Id,
    Guid OriginalSaleId,
    Guid ShiftId,
    decimal RefundAmount,
    string Reason,
    SaleStatus SaleStatus,
    DateTimeOffset RefundedAt);
