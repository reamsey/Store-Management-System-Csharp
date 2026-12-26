using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Business.Application.Contracts;
using Store.Business.Domain;
using Store.Business.Domain.Entities;
using Store.Business.Infrastructure;

namespace Store.Business.Api;

public static class BusinessModule
{
    public static IServiceCollection AddBusinessModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<BusinessDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", BusinessDomainAssembly.SchemaName)));

        return services;
    }

    public static IEndpointRouteBuilder MapBusinessEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/business").WithTags("Business & Branches");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "Business",
            schema = BusinessDomainAssembly.SchemaName,
            status = "healthy"
        }));

        // Companies
        group.MapGet("/companies", async (BusinessDbContext db, CancellationToken ct) =>
        {
            var items = await db.Companies.AsNoTracking()
                .OrderBy(c => c.Name)
                .Select(c => new CompanyDto(c.Id, c.Code, c.Name, c.TaxId, c.CurrencyCode, c.TimeZone, c.IsActive, c.CreatedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/companies", async (CreateCompanyRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var company = new Company
            {
                Code = req.Code.Trim().ToUpperInvariant(),
                Name = req.Name.Trim(),
                TaxId = req.TaxId?.Trim(),
                CurrencyCode = req.CurrencyCode.Trim().ToUpperInvariant(),
                TimeZone = req.TimeZone.Trim()
            };

            db.Companies.Add(company);
            await db.SaveChangesAsync(ct);

            var dto = new CompanyDto(company.Id, company.Code, company.Name, company.TaxId, company.CurrencyCode, company.TimeZone, company.IsActive, company.CreatedAt);
            return Results.Created($"/api/v1/business/companies/{company.Id}", dto);
        });

        group.MapPut("/companies/{id:guid}", async (Guid id, UpdateCompanyRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (company is null) return Results.NotFound(new { error = "Company not found." });

            company.Code = req.Code.Trim().ToUpperInvariant();
            company.Name = req.Name.Trim();
            company.TaxId = req.TaxId?.Trim();
            company.CurrencyCode = req.CurrencyCode.Trim().ToUpperInvariant();
            company.TimeZone = req.TimeZone.Trim();
            company.IsActive = req.IsActive;
            company.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new CompanyDto(company.Id, company.Code, company.Name, company.TaxId, company.CurrencyCode, company.TimeZone, company.IsActive, company.CreatedAt));
        });

        group.MapDelete("/companies/{id:guid}", async (Guid id, BusinessDbContext db, CancellationToken ct) =>
        {
            var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (company is null) return Results.NotFound(new { error = "Company not found." });

            var hasStores = await db.Stores.AnyAsync(s => s.BusinessId == id, ct);
            if (hasStores)
                return Results.BadRequest(new { error = "Cannot delete company that still has stores. Delete its stores first." });

            db.Companies.Remove(company);
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        // Stores
        group.MapGet("/stores", async (Guid? businessId, BusinessDbContext db, CancellationToken ct) =>
        {
            var query = db.Stores.AsNoTracking();
            if (businessId.HasValue) query = query.Where(s => s.BusinessId == businessId.Value);

            var items = await query
                .OrderBy(s => s.Name)
                .Select(s => new StoreDto(s.Id, s.BusinessId, s.Code, s.Name, s.Description, s.IsActive, s.CreatedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/stores", async (CreateStoreRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var companyExists = await db.Companies.AnyAsync(c => c.Id == req.BusinessId, ct);
            if (!companyExists)
                return Results.NotFound(new { error = "Company not found." });

            var store = new StoreLocation
            {
                BusinessId = req.BusinessId,
                Code = req.Code.Trim().ToUpperInvariant(),
                Name = req.Name.Trim(),
                Description = req.Description?.Trim()
            };

            db.Stores.Add(store);
            await db.SaveChangesAsync(ct);

            var dto = new StoreDto(store.Id, store.BusinessId, store.Code, store.Name, store.Description, store.IsActive, store.CreatedAt);
            return Results.Created($"/api/v1/business/stores/{store.Id}", dto);
        });

        group.MapPut("/stores/{id:guid}", async (Guid id, UpdateStoreRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var store = await db.Stores.FirstOrDefaultAsync(s => s.Id == id, ct);
            if (store is null) return Results.NotFound(new { error = "Store not found." });

            store.Code = req.Code.Trim().ToUpperInvariant();
            store.Name = req.Name.Trim();
            store.Description = req.Description?.Trim();
            store.IsActive = req.IsActive;
            store.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new StoreDto(store.Id, store.BusinessId, store.Code, store.Name, store.Description, store.IsActive, store.CreatedAt));
        });

        group.MapDelete("/stores/{id:guid}", async (Guid id, BusinessDbContext db, CancellationToken ct) =>
        {
            var store = await db.Stores.FirstOrDefaultAsync(s => s.Id == id, ct);
            if (store is null) return Results.NotFound(new { error = "Store not found." });

            var hasBranches = await db.Branches.AnyAsync(b => b.StoreId == id, ct);
            if (hasBranches)
                return Results.BadRequest(new { error = "Cannot delete store that still has branches. Delete its branches first." });

            db.Stores.Remove(store);
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        // Branches
        group.MapGet("/branches", async (Guid? businessId, Guid? storeId, BusinessDbContext db, CancellationToken ct) =>
        {
            var query = db.Branches.AsNoTracking();
            if (businessId.HasValue) query = query.Where(b => b.BusinessId == businessId.Value);
            if (storeId.HasValue) query = query.Where(b => b.StoreId == storeId.Value);

            var items = await query
                .OrderBy(b => b.Name)
                .Select(b => new BranchDto(b.Id, b.BusinessId, b.StoreId, b.Code, b.Name, b.Address, b.Phone, b.SyncNodeId, b.IsHeadquarters, b.IsActive, b.CreatedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/branches", async (CreateBranchRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var storeExists = await db.Stores.AnyAsync(s => s.Id == req.StoreId && s.BusinessId == req.BusinessId, ct);
            if (!storeExists)
                return Results.NotFound(new { error = "Store not found for this business." });

            var branch = new Branch
            {
                BusinessId = req.BusinessId,
                StoreId = req.StoreId,
                Code = req.Code.Trim().ToUpperInvariant(),
                Name = req.Name.Trim(),
                Address = req.Address?.Trim(),
                Phone = req.Phone?.Trim(),
                SyncNodeId = string.IsNullOrWhiteSpace(req.SyncNodeId)
                    ? $"node-{req.Code.Trim().ToLowerInvariant()}"
                    : req.SyncNodeId.Trim(),
                IsHeadquarters = req.IsHeadquarters
            };

            db.Branches.Add(branch);
            await db.SaveChangesAsync(ct);

            var dto = new BranchDto(branch.Id, branch.BusinessId, branch.StoreId, branch.Code, branch.Name, branch.Address, branch.Phone, branch.SyncNodeId, branch.IsHeadquarters, branch.IsActive, branch.CreatedAt);
            return Results.Created($"/api/v1/business/branches/{branch.Id}", dto);
        });

        group.MapPut("/branches/{id:guid}", async (Guid id, UpdateBranchRequest req, BusinessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var branch = await db.Branches.FirstOrDefaultAsync(b => b.Id == id, ct);
            if (branch is null) return Results.NotFound(new { error = "Branch not found." });

            branch.Code = req.Code.Trim().ToUpperInvariant();
            branch.Name = req.Name.Trim();
            branch.Address = req.Address?.Trim();
            branch.Phone = req.Phone?.Trim();
            if (!string.IsNullOrWhiteSpace(req.SyncNodeId))
                branch.SyncNodeId = req.SyncNodeId.Trim();
            branch.IsHeadquarters = req.IsHeadquarters;
            branch.IsActive = req.IsActive;
            branch.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new BranchDto(branch.Id, branch.BusinessId, branch.StoreId, branch.Code, branch.Name, branch.Address, branch.Phone, branch.SyncNodeId, branch.IsHeadquarters, branch.IsActive, branch.CreatedAt));
        });

        group.MapDelete("/branches/{id:guid}", async (Guid id, BusinessDbContext db, CancellationToken ct) =>
        {
            var branch = await db.Branches.FirstOrDefaultAsync(b => b.Id == id, ct);
            if (branch is null) return Results.NotFound(new { error = "Branch not found." });

            db.Branches.Remove(branch);
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        return endpoints;
    }
}
