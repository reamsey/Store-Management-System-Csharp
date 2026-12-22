using Microsoft.EntityFrameworkCore;
using Store.Business.Domain;
using Store.Business.Domain.Entities;
using Store.SharedKernel;

namespace Store.Business.Infrastructure;

public sealed class BusinessDbContext(DbContextOptions<BusinessDbContext> options) : DbContext(options)
{
    public DbSet<Company> Companies => Set<Company>();
    public DbSet<StoreLocation> Stores => Set<StoreLocation>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(BusinessDomainAssembly.SchemaName);

        modelBuilder.Entity<Company>(builder =>
        {
            builder.ToTable("companies");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.Property(x => x.TaxId).HasMaxLength(100);
            builder.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            builder.Property(x => x.TimeZone).HasMaxLength(100).IsRequired();
            builder.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<StoreLocation>(builder =>
        {
            builder.ToTable("stores");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.Property(x => x.Description).HasMaxLength(500);
            builder.HasIndex(x => new { x.BusinessId, x.Code }).IsUnique();
            builder.HasOne(x => x.Company)
                   .WithMany(c => c.Stores)
                   .HasForeignKey(x => x.BusinessId)
                   .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Branch>(builder =>
        {
            builder.ToTable("branches");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
            builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
            builder.Property(x => x.Address).HasMaxLength(400);
            builder.Property(x => x.Phone).HasMaxLength(50);
            builder.Property(x => x.SyncNodeId).HasMaxLength(100).IsRequired();
            builder.HasIndex(x => new { x.BusinessId, x.Code }).IsUnique();
            builder.HasOne(x => x.Store)
                   .WithMany(s => s.Branches)
                   .HasForeignKey(x => x.StoreId)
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
