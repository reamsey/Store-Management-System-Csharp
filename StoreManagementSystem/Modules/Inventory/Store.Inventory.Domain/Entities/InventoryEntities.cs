using Store.SharedKernel;

namespace Store.Inventory.Domain.Entities;

public sealed class Warehouse : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<StockBalance> Balances { get; set; } = [];
}

public sealed class StockBalance : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public decimal QuantityOnHand { get; set; }
    public decimal ReorderLevel { get; set; }
    public decimal AverageCost { get; set; }

    public Warehouse? Warehouse { get; set; }
}

public enum StockMovementType
{
    GoodsReceived = 1,
    SaleDeducted = 2,
    ManualAdjustment = 3,
    TransferOut = 4,
    TransferIn = 5,
    SalesReturn = 6,
    PurchaseReturn = 7
}

/// <summary>
/// Append-only stock movement ledger for full auditability and hybrid sync safety.
/// </summary>
public sealed class StockMovement : EntityBase, IBranchScoped
{
    public Guid BusinessId { get; set; }
    public Guid BranchId { get; set; }
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public StockMovementType MovementType { get; set; }
    public decimal DeltaQuantity { get; set; }
    public decimal BalanceAfter { get; set; }
    public decimal UnitCost { get; set; }
    public string? ReferenceId { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string? Reason { get; set; }
    public string? PerformedBy { get; set; }
}
