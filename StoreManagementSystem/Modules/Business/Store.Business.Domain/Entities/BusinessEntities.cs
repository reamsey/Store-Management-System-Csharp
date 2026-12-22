using Store.SharedKernel;

namespace Store.Business.Domain.Entities;

public sealed class Company : EntityBase
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? TaxId { get; set; }
    public string CurrencyCode { get; set; } = "USD";
    public string TimeZone { get; set; } = "UTC";
    public bool IsActive { get; set; } = true;

    public ICollection<StoreLocation> Stores { get; set; } = [];
}

public sealed class StoreLocation : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;

    public Company? Company { get; set; }
    public ICollection<Branch> Branches { get; set; } = [];
}

public sealed class Branch : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid StoreId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Address { get; set; }
    public string? Phone { get; set; }
    public string SyncNodeId { get; set; } = string.Empty;
    public bool IsHeadquarters { get; set; }
    public bool IsActive { get; set; } = true;

    public StoreLocation? Store { get; set; }
}
