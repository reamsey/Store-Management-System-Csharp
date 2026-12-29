using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Store.Business.Infrastructure;
using Store.IdentityAccess.Infrastructure;
using Store.Inventory.Infrastructure;
using Store.Product.Infrastructure;
using Store.Purchase.Infrastructure;
using Store.SalesPayment.Infrastructure;

namespace Store.Api;

public static class DatabaseInitializer
{
    /// <summary>
    /// Ensures each module's PostgreSQL schema and tables exist in Phase 1 development
    /// when Database:AutoInitialize is enabled.
    /// Uses IRelationalDatabaseCreator.CreateTablesAsync() because EnsureCreatedAsync()
    /// skips table creation when another module's schema already has tables in the database.
    /// </summary>
    public static async Task InitializeSchemasAsync(IServiceProvider services, ILogger logger)
    {
        using var scope = services.CreateScope();
        var sp = scope.ServiceProvider;

        var contexts = new DbContext[]
        {
            sp.GetRequiredService<IdentityAccessDbContext>(),
            sp.GetRequiredService<BusinessDbContext>(),
            sp.GetRequiredService<ProductDbContext>(),
            sp.GetRequiredService<InventoryDbContext>(),
            sp.GetRequiredService<PurchaseDbContext>(),
            sp.GetRequiredService<SalesPaymentDbContext>()
        };

        var databaseCreator = contexts[0].GetService<IRelationalDatabaseCreator>();
        if (!await databaseCreator.ExistsAsync())
        {
            await databaseCreator.CreateAsync();
        }

        foreach (var ctx in contexts)
        {
            var schema = ctx.Model.GetDefaultSchema() ?? "public";
            var tableCount = await ctx.Database
                .SqlQueryRaw<int>(
                    "SELECT COUNT(*)::int AS \"Value\" FROM information_schema.tables WHERE table_schema = {0}",
                    schema)
                .SingleAsync();

            if (tableCount > 0)
            {
                logger.LogInformation("Schema {Schema} already initialized ({Count} tables)", schema, tableCount);
                continue;
            }

            logger.LogInformation("Creating tables for schema {Schema} ({Context})", schema, ctx.GetType().Name);
            var createSchemaSql = schema switch
            {
                "identity_access" => "CREATE SCHEMA IF NOT EXISTS \"identity_access\"",
                "business" => "CREATE SCHEMA IF NOT EXISTS \"business\"",
                "product" => "CREATE SCHEMA IF NOT EXISTS \"product\"",
                "inventory" => "CREATE SCHEMA IF NOT EXISTS \"inventory\"",
                "purchase" => "CREATE SCHEMA IF NOT EXISTS \"purchase\"",
                "sales_payment" => "CREATE SCHEMA IF NOT EXISTS \"sales_payment\"",
                _ => throw new InvalidOperationException($"Unexpected schema name: {schema}")
            };
            await ctx.Database.ExecuteSqlRawAsync(createSchemaSql);
            var creator = ctx.GetService<IRelationalDatabaseCreator>();
            await creator.CreateTablesAsync();
        }

        await SeedRecommendedRolesAsync(services, logger);
    }

    public static async Task<(int RolesAdded, int PermissionsAdded, int LinksAdded)> SeedRecommendedRolesAsync(
        IServiceProvider services,
        ILogger logger,
        CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityAccessDbContext>();

        var existingPermissions = await db.Permissions.ToDictionaryAsync(p => p.Code, StringComparer.OrdinalIgnoreCase, ct);
        var permissionsAdded = 0;

        foreach (var code in Store.Common.Permissions.All)
        {
            if (existingPermissions.ContainsKey(code)) continue;
            var perm = new Store.IdentityAccess.Domain.Entities.Permission
            {
                Code = code,
                Description = $"Allows {code.Replace('.', ' ').ToLowerInvariant()}"
            };
            db.Permissions.Add(perm);
            existingPermissions[code] = perm;
            permissionsAdded++;
        }

        if (permissionsAdded > 0)
            await db.SaveChangesAsync(ct);

        var specs = new (string Name, string Description, bool IsSystemRole, string[] PermissionCodes)[]
        {
            (Store.Common.Roles.SuperAdmin, "Full SaaS platform control", true, Store.Common.Permissions.All),
            (Store.Common.Roles.PlatformAdmin, "Platform operations", true, Store.Common.Permissions.All),
            (Store.Common.Roles.SupportAdmin, "Customer support with restricted access", true, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.PurchaseView,
                Store.Common.Permissions.ReportsView
            ]),
            (Store.Common.Roles.CompanyOwner, "Owns and manages a company", false, Store.Common.Permissions.All),
            (Store.Common.Roles.CompanyManager, "Manages assigned company operations", false,
                Store.Common.Permissions.All.Where(p => p != Store.Common.Permissions.ProductDelete).ToArray()),
            (Store.Common.Roles.BranchManager, "Manages assigned branch", false, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.ProductUpdate,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.InventoryAdjust,
                Store.Common.Permissions.PurchaseView,
                Store.Common.Permissions.PurchaseCreate,
                Store.Common.Permissions.PurchaseReceive,
                Store.Common.Permissions.SalesCreate,
                Store.Common.Permissions.SalesRefund,
                Store.Common.Permissions.ReportsView
            ]),
            (Store.Common.Roles.Cashier, "POS and sales operations", false, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.SalesCreate
            ]),
            (Store.Common.Roles.InventoryStaff, "Inventory operations", false, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.InventoryAdjust,
                Store.Common.Permissions.PurchaseView,
                Store.Common.Permissions.PurchaseReceive
            ]),
            (Store.Common.Roles.PurchasingStaff, "Purchasing operations", false, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.PurchaseView,
                Store.Common.Permissions.PurchaseCreate,
                Store.Common.Permissions.PurchaseReceive
            ]),
            (Store.Common.Roles.Accountant, "Financial operations and reports", false, [
                Store.Common.Permissions.ProductView,
                Store.Common.Permissions.InventoryView,
                Store.Common.Permissions.PurchaseView,
                Store.Common.Permissions.ReportsView
            ])
        };

        var existingRoles = await db.Roles
            .Include(r => r.RolePermissions)
            .ToDictionaryAsync(r => r.Name, StringComparer.OrdinalIgnoreCase, ct);

        var rolesAdded = 0;
        var linksAdded = 0;

        foreach (var (name, desc, isSystem, permCodes) in specs)
        {
            if (!existingRoles.TryGetValue(name, out var role))
            {
                role = new Store.IdentityAccess.Domain.Entities.Role
                {
                    Name = name,
                    Description = desc,
                    IsSystemRole = isSystem
                };
                db.Roles.Add(role);
                existingRoles[name] = role;
                rolesAdded++;
            }

            var assignedPermIds = role.RolePermissions.Select(rp => rp.PermissionId).ToHashSet();
            foreach (var code in permCodes)
            {
                if (!existingPermissions.TryGetValue(code, out var perm)) continue;
                if (assignedPermIds.Contains(perm.Id)) continue;
                role.RolePermissions.Add(new Store.IdentityAccess.Domain.Entities.RolePermission
                {
                    Role = role,
                    Permission = perm
                });
                assignedPermIds.Add(perm.Id);
                linksAdded++;
            }
        }

        if (rolesAdded > 0 || linksAdded > 0)
            await db.SaveChangesAsync(ct);

        logger.LogInformation("Recommended role seed complete: {RolesAdded} roles added, {PermissionsAdded} permissions added, {LinksAdded} links added.",
            rolesAdded, permissionsAdded, linksAdded);

        return (rolesAdded, permissionsAdded, linksAdded);
    }
}
