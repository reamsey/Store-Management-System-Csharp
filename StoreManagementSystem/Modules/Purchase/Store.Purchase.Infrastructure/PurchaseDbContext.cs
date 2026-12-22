using Microsoft.EntityFrameworkCore;
using Store.Purchase.Domain;
using Store.Purchase.Domain.Entities;
using Store.SharedKernel;

namespace Store.Purchase.Infrastructure;

public sealed class PurchaseDbContext(DbContextOptions<PurchaseDbContext> options) : DbContext(options)
{
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();
    public DbSet<PurchaseOrderItem> PurchaseOrderItems => Set<PurchaseOrderItem>();
    public DbSet<GoodsReceipt> GoodsReceipts => Set<GoodsReceipt>();
    public DbSet<GoodsReceiptItem> GoodsReceiptItems => Set<GoodsReceiptItem>();
    public DbSet<SupplierInvoice> SupplierInvoices => Set<SupplierInvoice>();
    public DbSet<SupplierPayment> SupplierPayments => Set<SupplierPayment>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(PurchaseDomainAssembly.SchemaName);

        modelBuilder.Entity<Supplier>(builder =>
        {
            builder.ToTable("suppliers");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.Property(x => x.ContactName).HasMaxLength(150);
            builder.Property(x => x.Phone).HasMaxLength(50);
            builder.Property(x => x.Email).HasMaxLength(200);
            builder.Property(x => x.Address).HasMaxLength(400);
            builder.HasIndex(x => new { x.BusinessId, x.Code }).IsUnique();
        });

        modelBuilder.Entity<PurchaseOrder>(builder =>
        {
            builder.ToTable("purchase_orders");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.OrderNumber).HasMaxLength(80).IsRequired();
            builder.Property(x => x.TotalAmount).HasPrecision(18, 4);
            builder.Property(x => x.Notes).HasMaxLength(500);
            builder.Property(x => x.ApprovedBy).HasMaxLength(150);
            builder.HasIndex(x => new { x.BusinessId, x.OrderNumber }).IsUnique();
            builder.HasOne(x => x.Supplier)
                   .WithMany()
                   .HasForeignKey(x => x.SupplierId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PurchaseOrderItem>(builder =>
        {
            builder.ToTable("purchase_order_items");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.OrderedQuantity).HasPrecision(18, 4);
            builder.Property(x => x.ReceivedQuantity).HasPrecision(18, 4);
            builder.Property(x => x.UnitCost).HasPrecision(18, 4);
            builder.HasOne(x => x.PurchaseOrder)
                   .WithMany(o => o.Items)
                   .HasForeignKey(x => x.PurchaseOrderId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<GoodsReceipt>(builder =>
        {
            builder.ToTable("goods_receipts");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.ReceiptNumber).HasMaxLength(80).IsRequired();
            builder.Property(x => x.IdempotencyKey).HasMaxLength(150).IsRequired();
            builder.Property(x => x.ReceivedBy).HasMaxLength(150);
            builder.HasIndex(x => x.IdempotencyKey).IsUnique();
            builder.HasOne(x => x.PurchaseOrder)
                   .WithMany(o => o.Receipts)
                   .HasForeignKey(x => x.PurchaseOrderId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<GoodsReceiptItem>(builder =>
        {
            builder.ToTable("goods_receipt_items");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.QuantityReceived).HasPrecision(18, 4);
            builder.Property(x => x.UnitCost).HasPrecision(18, 4);
            builder.HasOne(x => x.GoodsReceipt)
                   .WithMany(r => r.Items)
                   .HasForeignKey(x => x.GoodsReceiptId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SupplierInvoice>(builder =>
        {
            builder.ToTable("supplier_invoices");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.InvoiceNumber).HasMaxLength(80).IsRequired();
            builder.Property(x => x.Amount).HasPrecision(18, 4);
            builder.Property(x => x.PaidAmount).HasPrecision(18, 4);
            builder.HasIndex(x => new { x.BusinessId, x.InvoiceNumber }).IsUnique();
            builder.HasOne(x => x.PurchaseOrder)
                   .WithMany(o => o.Invoices)
                   .HasForeignKey(x => x.PurchaseOrderId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SupplierPayment>(builder =>
        {
            builder.ToTable("supplier_payments");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Amount).HasPrecision(18, 4);
            builder.Property(x => x.PaymentMethod).HasMaxLength(60).IsRequired();
            builder.Property(x => x.ReferenceNumber).HasMaxLength(120);
            builder.Property(x => x.PaidBy).HasMaxLength(150).IsRequired();
            builder.HasOne(x => x.SupplierInvoice)
                   .WithMany(i => i.Payments)
                   .HasForeignKey(x => x.SupplierInvoiceId)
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
