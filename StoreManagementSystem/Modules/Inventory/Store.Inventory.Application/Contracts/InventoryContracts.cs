using Store.Inventory.Domain.Entities;

namespace Store.Inventory.Application.Contracts;

public sealed record CreateWarehouseRequest(
    Guid BusinessId,
    Guid BranchId,
    string Code,
    string Name,
    bool IsDefault = false);

public sealed record WarehouseDto(
    Guid Id,
    Guid BusinessId,
    Guid BranchId,
    string Code,
    string Name,
    bool IsDefault,
    bool IsActive);

public sealed record StockBalanceDto(
    Guid Id,
    Guid BusinessId,
    Guid BranchId,
    Guid WarehouseId,
    Guid ProductId,
    decimal QuantityOnHand,
    decimal ReorderLevel,
    decimal AverageCost);

public sealed record StockMovementDto(
    Guid Id,
    Guid WarehouseId,
    Guid ProductId,
    StockMovementType MovementType,
    decimal DeltaQuantity,
    decimal BalanceAfter,
    decimal UnitCost,
    string? ReferenceId,
    string? Reason,
    string? PerformedBy,
    DateTimeOffset CreatedAt);

public sealed record AdjustStockRequest(
    Guid BusinessId,
    Guid BranchId,
    Guid WarehouseId,
    Guid ProductId,
    decimal DeltaQuantity,
    decimal? UnitCost = null,
    decimal? ReorderLevel = null,
    string Reason = "Manual adjustment",
    string PerformedBy = "system",
    string? IdempotencyKey = null);

public sealed record TransferStockRequest(
    Guid BusinessId,
    Guid FromBranchId,
    Guid FromWarehouseId,
    Guid ToBranchId,
    Guid ToWarehouseId,
    Guid ProductId,
    decimal Quantity,
    string Reason = "Branch transfer",
    string PerformedBy = "system",
    string? IdempotencyKey = null);
