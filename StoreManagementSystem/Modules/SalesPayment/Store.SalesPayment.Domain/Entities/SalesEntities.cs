using Store.SharedKernel;

namespace Store.SalesPayment.Domain.Entities;

public enum CashierShiftStatus
{
    Open = 1,
    Closed = 2
}

public sealed class CashierShift : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public string CashierUserId { get; set; } = string.Empty;
    public string DrawerCode { get; set; } = "DRAWER-1";
    public CashierShiftStatus Status { get; set; } = CashierShiftStatus.Open;
    public decimal OpeningFloat { get; set; }
    public decimal CashSalesTotal { get; set; }
    public decimal CashRefundsTotal { get; set; }
    public decimal? CountedClosingCash { get; set; }
    public decimal? Variance { get; set; }
    public DateTimeOffset OpenedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ClosedAt { get; set; }
}

public enum SaleStatus
{
    Completed = 1,
    PartiallyRefunded = 2,
    Refunded = 3
}

public sealed class Sale : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid ShiftId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public string IdempotencyKey { get; set; } = string.Empty;
    public string CashierUserId { get; set; } = string.Empty;
    public SaleStatus Status { get; set; } = SaleStatus.Completed;
    public decimal Subtotal { get; set; }
    public decimal DiscountTotal { get; set; }
    public decimal TaxTotal { get; set; }
    public decimal TotalAmount { get; set; }
    public string Currency { get; set; } = "USD";
    public DateTimeOffset CompletedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<SaleItem> Items { get; set; } = [];
    public ICollection<Payment> Payments { get; set; } = [];
    public ICollection<SaleRefund> Refunds { get; set; } = [];
}

public sealed class SaleItem : EntityBase
{
    public Guid SaleId { get; set; }
    public Guid ProductId { get; set; }
    public Guid WarehouseId { get; set; }
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal LineTotal { get; set; }

    public Sale? Sale { get; set; }
}

public enum PaymentMethod
{
    Cash = 1,
    Card = 2,
    BankTransfer = 3,
    Qr = 4
}

public sealed class Payment : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid SaleId { get; set; }
    public PaymentMethod Method { get; set; } = PaymentMethod.Cash;
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "USD";
    public string? ReferenceCode { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public DateTimeOffset PaidAt { get; set; } = DateTimeOffset.UtcNow;

    public Sale? Sale { get; set; }
}

public sealed class SaleRefund : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid OriginalSaleId { get; set; }
    public Guid ShiftId { get; set; }
    public decimal RefundAmount { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string IdempotencyKey { get; set; } = string.Empty;
    public string RefundedBy { get; set; } = string.Empty;
    public DateTimeOffset RefundedAt { get; set; } = DateTimeOffset.UtcNow;

    public Sale? OriginalSale { get; set; }
}
