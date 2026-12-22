using Microsoft.EntityFrameworkCore;
using Store.IdentityAccess.Domain;
using Store.IdentityAccess.Domain.Entities;
using Store.SharedKernel;

namespace Store.IdentityAccess.Infrastructure;

public sealed class IdentityAccessDbContext(DbContextOptions<IdentityAccessDbContext> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(IdentityAccessDomainAssembly.SchemaName);

        modelBuilder.Entity<AppUser>(builder =>
        {
            builder.ToTable("users");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Username).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Email).HasMaxLength(200).IsRequired();
            builder.Property(x => x.FullName).HasMaxLength(200).IsRequired();
            builder.Property(x => x.Phone).HasMaxLength(50);
            builder.Property(x => x.ExternalSubjectId).HasMaxLength(150);
            builder.HasIndex(x => new { x.BusinessId, x.Username }).IsUnique();
            builder.HasIndex(x => new { x.BusinessId, x.Email }).IsUnique();
        });

        modelBuilder.Entity<Role>(builder =>
        {
            builder.ToTable("roles");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Name).HasMaxLength(100).IsRequired();
            builder.Property(x => x.Description).HasMaxLength(300);
            builder.HasIndex(x => x.Name).IsUnique();
        });

        modelBuilder.Entity<Permission>(builder =>
        {
            builder.ToTable("permissions");
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Code).HasMaxLength(120).IsRequired();
            builder.Property(x => x.Description).HasMaxLength(300);
            builder.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<UserRole>(builder =>
        {
            builder.ToTable("user_roles");
            builder.HasKey(x => new { x.UserId, x.RoleId });
            builder.HasOne(x => x.User)
                   .WithMany(u => u.UserRoles)
                   .HasForeignKey(x => x.UserId)
                   .OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(x => x.Role)
                   .WithMany(r => r.UserRoles)
                   .HasForeignKey(x => x.RoleId)
                   .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RolePermission>(builder =>
        {
            builder.ToTable("role_permissions");
            builder.HasKey(x => new { x.RoleId, x.PermissionId });
            builder.HasOne(x => x.Role)
                   .WithMany(r => r.RolePermissions)
                   .HasForeignKey(x => x.RoleId)
                   .OnDelete(DeleteBehavior.Cascade);
            builder.HasOne(x => x.Permission)
                   .WithMany(p => p.RolePermissions)
                   .HasForeignKey(x => x.PermissionId)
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
