namespace Store.Product.Application.Contracts;

public sealed record CreateCategoryRequest(
    Guid BusinessId,
    string Code,
    string Name,
    Guid? ParentCategoryId = null);

public sealed record CategoryDto(
    Guid Id,
    Guid BusinessId,
    Guid? ParentCategoryId,
    string Code,
    string Name,
    bool IsActive);

public sealed record CreateProductRequest(
    Guid BusinessId,
    Guid CategoryId,
    string Sku,
    string Barcode,
    string Name,
    decimal CostPrice,
    decimal BasePrice,
    string UnitCode = "PCS",
    decimal TaxRatePercent = 0,
    bool TrackInventory = true,
    string? Description = null,
    string? PrimaryMediaKey = null,
    string? IdempotencyKey = null);

public sealed record UpdateProductRequest(
    Guid CategoryId,
    string Sku,
    string Barcode,
    string Name,
    decimal CostPrice,
    decimal BasePrice,
    string UnitCode = "PCS",
    decimal TaxRatePercent = 0,
    bool TrackInventory = true,
    string? Description = null,
    string? PrimaryMediaKey = null,
    bool IsActive = true);

public sealed record ProductDto(
    Guid Id,
    Guid BusinessId,
    Guid CategoryId,
    string Sku,
    string Barcode,
    string Name,
    string? Description,
    string UnitCode,
    decimal CostPrice,
    decimal BasePrice,
    decimal TaxRatePercent,
    bool TrackInventory,
    string? PrimaryMediaKey,
    bool IsActive,
    DateTimeOffset CreatedAt);
