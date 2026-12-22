using Microsoft.EntityFrameworkCore;
using Store.Product.Domain;
using Store.Product.Domain.Entities;
using Store.SharedKernel;

namespace Store.Product.Infrastructure;

public sealed class ProductDbContext(DbContextOptions<ProductDbContext> options) : DbContext(options)
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<ProductItem> Products => Set<ProductItem>();
    public DbSet<ProductVariant> Variants => Set<ProductVariant>();
    public DbSet<PriceLevel> PriceLevels => Set<PriceLevel>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(ProductDomainAssembly.SchemaName);

        modelBuilder.Entity<Category>(builder =>
        {
            builder.ToTable("categories");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.HasIndex(x => new { x.BusinessId, x.Code }).IsUnique();
        });

        modelBuilder.Entity<ProductItem>(builder =>
        {
            builder.ToTable("products");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Sku).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Barcode).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(250).IsRequired();
            builder.Property(x => x.Description).HasMaxLength(1000);
            builder.Property(x => x.UnitCode).HasMaxLength(30).IsRequired();
            builder.Property(x => x.PrimaryMediaKey).HasMaxLength(300);
            builder.Property(x => x.CostPrice).HasPrecision(18, 4);
            builder.Property(x => x.BasePrice).HasPrecision(18, 4);
            builder.Property(x => x.TaxRatePercent).HasPrecision(5, 2);
            builder.HasIndex(x => new { x.BusinessId, x.Sku }).IsUnique();
            builder.HasIndex(x => new { x.BusinessId, x.Barcode }).IsUnique();
            builder.HasOne(x => x.Category)
                   .WithMany(c => c.Products)
                   .HasForeignKey(x => x.CategoryId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ProductVariant>(builder =>
        {
            builder.ToTable("product_variants");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Sku).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Barcode).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.Property(x => x.OverridePrice).HasPrecision(18, 4);
            builder.HasIndex(x => new { x.BusinessId, x.Barcode }).IsUnique();
            builder.HasOne(x => x.Product)
                   .WithMany(p => p.Variants)
                   .HasForeignKey(x => x.ProductId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PriceLevel>(builder =>
        {
            builder.ToTable("price_levels");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.LevelName).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Price).HasPrecision(18, 4);
            builder.Property(x => x.MinQuantity).HasPrecision(18, 4);
            builder.HasOne(x => x.Product)
                   .WithMany(p => p.PriceLevels)
                   .HasForeignKey(x => x.ProductId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<OutboxMessage>(builder =>
        {
            builder.ToTable("outbox_messages");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.EventType).HasMaxLength(250).IsRequired();
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.HasIndex(x => x.ProcessedAt);
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
        });

        base.OnModelCreating(modelBuilder);
    }
}
