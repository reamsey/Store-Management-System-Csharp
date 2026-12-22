using Microsoft.EntityFrameworkCore;
using Store.Inventory.Domain;
using Store.Inventory.Domain.Entities;
using Store.SharedKernel;

namespace Store.Inventory.Infrastructure;

public sealed class InventoryDbContext(DbContextOptions<InventoryDbContext> options) : DbContext(options)
{
    public DbSet<Warehouse> Warehouses => Set<Warehouse>();
    public DbSet<StockBalance> StockBalances => Set<StockBalance>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(InventoryDomainAssembly.SchemaName);

        modelBuilder.Entity<Warehouse>(builder =>
        {
            builder.ToTable("warehouses");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.HasIndex(x => new { x.BranchId, x.Code }).IsUnique();
        });

        modelBuilder.Entity<StockBalance>(builder =>
        {
            builder.ToTable("stock_balances");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.QuantityOnHand).HasPrecision(18, 4);
            builder.Property(x => x.ReorderLevel).HasPrecision(18, 4);
            builder.Property(x => x.AverageCost).HasPrecision(18, 4);
            builder.HasIndex(x => new { x.WarehouseId, x.ProductId }).IsUnique();
            builder.HasOne(x => x.Warehouse)
                   .WithMany(w => w.Balances)
                   .HasForeignKey(x => x.WarehouseId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<StockMovement>(builder =>
        {
            builder.ToTable("stock_movements");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.DeltaQuantity).HasPrecision(18, 4);
            builder.Property(x => x.BalanceAfter).HasPrecision(18, 4);
            builder.Property(x => x.UnitCost).HasPrecision(18, 4);
            builder.Property(x => x.ReferenceId).HasMaxLength(150);
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.Property(x => x.Reason).HasMaxLength(300);
            builder.Property(x => x.PerformedBy).HasMaxLength(150);
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
            builder.HasIndex(x => new { x.WarehouseId, x.ProductId, x.CreatedAt });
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
