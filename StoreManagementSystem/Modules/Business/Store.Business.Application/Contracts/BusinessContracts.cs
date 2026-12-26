namespace Store.Business.Application.Contracts;

public sealed record CreateCompanyRequest(
    string Code,
    string Name,
    string? TaxId = null,
    string CurrencyCode = "USD",
    string TimeZone = "UTC");

public sealed record UpdateCompanyRequest(
    string Code,
    string Name,
    string? TaxId = null,
    string CurrencyCode = "USD",
    string TimeZone = "UTC",
    bool IsActive = true);

public sealed record CompanyDto(
    Guid Id,
    string Code,
    string Name,
    string? TaxId,
    string CurrencyCode,
    string TimeZone,
    bool IsActive,
    DateTimeOffset CreatedAt);

public sealed record CreateStoreRequest(
    Guid BusinessId,
    string Code,
    string Name,
    string? Description = null);

public sealed record UpdateStoreRequest(
    string Code,
    string Name,
    string? Description = null,
    bool IsActive = true);

public sealed record StoreDto(
    Guid Id,
    Guid BusinessId,
    string Code,
    string Name,
    string? Description,
    bool IsActive,
    DateTimeOffset CreatedAt);

public sealed record CreateBranchRequest(
    Guid BusinessId,
    Guid StoreId,
    string Code,
    string Name,
    string? Address = null,
    string? Phone = null,
    string? SyncNodeId = null,
    bool IsHeadquarters = false);

public sealed record UpdateBranchRequest(
    string Code,
    string Name,
    string? Address = null,
    string? Phone = null,
    string? SyncNodeId = null,
    bool IsHeadquarters = false,
    bool IsActive = true);

public sealed record BranchDto(
    Guid Id,
    Guid BusinessId,
    Guid StoreId,
    string Code,
    string Name,
    string? Address,
    string? Phone,
    string SyncNodeId,
    bool IsHeadquarters,
    bool IsActive,
    DateTimeOffset CreatedAt);
