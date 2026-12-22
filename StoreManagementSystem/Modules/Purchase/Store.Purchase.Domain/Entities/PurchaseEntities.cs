using Store.SharedKernel;

namespace Store.Purchase.Domain.Entities;

public sealed class Supplier : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? ContactName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public bool IsActive { get; set; } = true;
}

public enum PurchaseOrderStatus
{
    Draft = 1,
    PendingApproval = 2,
    Approved = 3,
    Ordered = 4,
    PartiallyReceived = 5,
    Received = 6,
    Invoiced = 7,
    Completed = 8,
    Cancelled = 9
}

public sealed class PurchaseOrder : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid SupplierId { get; set; }
    public Guid WarehouseId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public PurchaseOrderStatus Status { get; set; } = PurchaseOrderStatus.Draft;
    public decimal TotalAmount { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset? SubmittedAt { get; set; }
    public string? ApprovedBy { get; set; }
    public DateTimeOffset? ApprovedAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }

    public Supplier? Supplier { get; set; }
    public ICollection<PurchaseOrderItem> Items { get; set; } = [];
    public ICollection<GoodsReceipt> Receipts { get; set; } = [];
    public ICollection<SupplierInvoice> Invoices { get; set; } = [];
}

public sealed class PurchaseOrderItem : EntityBase
{
    public Guid PurchaseOrderId { get; set; }
    public Guid ProductId { get; set; }
    public decimal OrderedQuantity { get; set; }
    public decimal ReceivedQuantity { get; set; }
    public decimal UnitCost { get; set; }

    public PurchaseOrder? PurchaseOrder { get; set; }
}

public sealed class GoodsReceipt : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public Guid WarehouseId { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public string IdempotencyKey { get; set; } = string.Empty;
    public string? ReceivedBy { get; set; }
    public DateTimeOffset ReceivedAt { get; set; } = DateTimeOffset.UtcNow;

    public PurchaseOrder? PurchaseOrder { get; set; }
    public ICollection<GoodsReceiptItem> Items { get; set; } = [];
}

public sealed class GoodsReceiptItem : EntityBase
{
    public Guid GoodsReceiptId { get; set; }
    public Guid ProductId { get; set; }
    public decimal QuantityReceived { get; set; }
    public decimal UnitCost { get; set; }

    public GoodsReceipt? GoodsReceipt { get; set; }
}

public enum SupplierInvoiceStatus
{
    Unpaid = 1,
    PartiallyPaid = 2,
    Paid = 3
}

public sealed class SupplierInvoice : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public Guid SupplierId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public decimal PaidAmount { get; set; }
    public SupplierInvoiceStatus Status { get; set; } = SupplierInvoiceStatus.Unpaid;
    public DateTimeOffset InvoicedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? DueDate { get; set; }

    public PurchaseOrder? PurchaseOrder { get; set; }
    public ICollection<SupplierPayment> Payments { get; set; } = [];
}

public sealed class SupplierPayment : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid SupplierInvoiceId { get; set; }
    public string PaymentMethod { get; set; } = "BankTransfer";
    public decimal Amount { get; set; }
    public string? ReferenceNumber { get; set; }
    public string PaidBy { get; set; } = "owner";
    public DateTimeOffset PaidAt { get; set; } = DateTimeOffset.UtcNow;

    public SupplierInvoice? SupplierInvoice { get; set; }
}
