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
    }
}
