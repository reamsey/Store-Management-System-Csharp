using Store.SharedKernel;

namespace Store.Product.Domain.Entities;

public sealed class Category : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid? ParentCategoryId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;

    public ICollection<ProductItem> Products { get; set; } = [];
}

public sealed class ProductItem : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid CategoryId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string UnitCode { get; set; } = "PCS";
    public decimal CostPrice { get; set; }
    public decimal BasePrice { get; set; }
    public decimal TaxRatePercent { get; set; }
    public bool TrackInventory { get; set; } = true;
    public string? PrimaryMediaKey { get; set; } // MinIO / S3 object key
    public bool IsActive { get; set; } = true;

    public Category? Category { get; set; }
    public ICollection<ProductVariant> Variants { get; set; } = [];
    public ICollection<PriceLevel> PriceLevels { get; set; } = [];
}

public sealed class ProductVariant : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid ProductId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty; // e.g., "Size L / Black"
    public string? AttributesJson { get; set; }
    public decimal? OverridePrice { get; set; }
    public bool IsActive { get; set; } = true;

    public ProductItem? Product { get; set; }
}

public sealed class PriceLevel : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid ProductId { get; set; }
    public string LevelName { get; set; } = string.Empty; // e.g., "Wholesale", "VIP"
    public decimal Price { get; set; }
    public decimal MinQuantity { get; set; } = 1;
    public DateTimeOffset? StartsAt { get; set; }
    public DateTimeOffset? EndsAt { get; set; }

    public ProductItem? Product { get; set; }
}
