using Microsoft.EntityFrameworkCore;
using Store.SalesPayment.Domain;
using Store.SalesPayment.Domain.Entities;
using Store.SharedKernel;

namespace Store.SalesPayment.Infrastructure;

public sealed class SalesPaymentDbContext(DbContextOptions<SalesPaymentDbContext> options) : DbContext(options)
{
    public DbSet<CashierShift> CashierShifts => Set<CashierShift>();
    public DbSet<Sale> Sales => Set<Sale>();
    public DbSet<SaleItem> SaleItems => Set<SaleItem>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<SaleRefund> SaleRefunds => Set<SaleRefund>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(SalesPaymentDomainAssembly.SchemaName);

        modelBuilder.Entity<CashierShift>(builder =>
        {
            builder.ToTable("cashier_shifts");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.CashierUserId).HasMaxLength(150).IsRequired();
            builder.Property(x => x.DrawerCode).HasMaxLength(50).IsRequired();
            builder.Property(x => x.OpeningFloat).HasPrecision(18, 4);
            builder.Property(x => x.CashSalesTotal).HasPrecision(18, 4);
            builder.Property(x => x.CashRefundsTotal).HasPrecision(18, 4);
            builder.Property(x => x.CountedClosingCash).HasPrecision(18, 4);
            builder.Property(x => x.Variance).HasPrecision(18, 4);
            builder.HasIndex(x => new { x.BranchId, x.Status });
        });

        modelBuilder.Entity<Sale>(builder =>
        {
            builder.ToTable("sales");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.ReceiptNumber).HasMaxLength(80).IsRequired();
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.Property(x => x.CashierUserId).HasMaxLength(150).IsRequired();
            builder.Property(x => x.Currency).HasMaxLength(10).IsRequired();
            builder.Property(x => x.Subtotal).HasPrecision(18, 4);
            builder.Property(x => x.DiscountTotal).HasPrecision(18, 4);
            builder.Property(x => x.TaxTotal).HasPrecision(18, 4);
            builder.Property(x => x.TotalAmount).HasPrecision(18, 4);
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
            builder.HasIndex(x => new { x.BusinessId, x.ReceiptNumber }).IsUnique();
        });

        modelBuilder.Entity<SaleItem>(builder =>
        {
            builder.ToTable("sale_items");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Quantity).HasPrecision(18, 4);
            builder.Property(x => x.UnitPrice).HasPrecision(18, 4);
            builder.Property(x => x.DiscountAmount).HasPrecision(18, 4);
            builder.Property(x => x.TaxAmount).HasPrecision(18, 4);
            builder.Property(x => x.LineTotal).HasPrecision(18, 4);
            builder.HasOne(x => x.Sale)
                   .WithMany(s => s.Items)
                   .HasForeignKey(x => x.SaleId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Payment>(builder =>
        {
            builder.ToTable("payments");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Amount).HasPrecision(18, 4);
            builder.Property(x => x.Currency).HasMaxLength(10).IsRequired();
            builder.Property(x => x.ReferenceCode).HasMaxLength(150);
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
            builder.HasOne(x => x.Sale)
                   .WithMany(s => s.Payments)
                   .HasForeignKey(x => x.SaleId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SaleRefund>(builder =>
        {
            builder.ToTable("sale_refunds");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.RefundAmount).HasPrecision(18, 4);
            builder.Property(x => x.Reason).HasMaxLength(300).IsRequired();
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.Property(x => x.RefundedBy).HasMaxLength(150).IsRequired();
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
            builder.HasOne(x => x.OriginalSale)
                   .WithMany(s => s.Refunds)
                   .HasForeignKey(x => x.OriginalSaleId)
                   .OnDelete(DeleteBehavior.Restrict);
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
