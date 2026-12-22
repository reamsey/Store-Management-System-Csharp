using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Common;
using Store.IdentityAccess.Application.Contracts;
using Store.IdentityAccess.Domain;
using Store.IdentityAccess.Domain.Entities;
using Store.IdentityAccess.Infrastructure;

namespace Store.IdentityAccess.Api;

public static class IdentityAccessModule
{
    public static IServiceCollection AddIdentityAccessModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<IdentityAccessDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", IdentityAccessDomainAssembly.SchemaName)));

        return services;
    }

    public static IEndpointRouteBuilder MapIdentityAccessEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/identity").WithTags("Identity & Access");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "IdentityAccess",
            schema = IdentityAccessDomainAssembly.SchemaName,
            status = "healthy"
        }));

        group.MapGet("/permissions", () => Results.Ok(Permissions.All));

        // Users
        group.MapGet("/users", async (Guid? businessId, IdentityAccessDbContext db, CancellationToken ct) =>
        {
            var query = db.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
                .AsQueryable();

            if (businessId.HasValue) query = query.Where(u => u.BusinessId == businessId.Value);

            var users = await query
                .OrderBy(u => u.FullName)
                .Select(u => new UserDto(
                    u.Id,
                    u.BusinessId,
                    u.DefaultBranchId,
                    u.Username,
                    u.Email,
                    u.FullName,
                    u.Phone,
                    u.IsActive,
                    u.UserRoles.Where(ur => ur.Role != null).Select(ur => ur.Role!.Name).ToList(),
                    u.CreatedAt))
                .ToListAsync(ct);

            return Results.Ok(users);
        });

        group.MapPost("/users", async (CreateUserRequest req, IdentityAccessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.FullName))
                return Results.BadRequest(new { error = "Username, Email, and FullName are required." });

            var user = new AppUser
            {
                BusinessId = req.BusinessId,
                DefaultBranchId = req.DefaultBranchId,
                Username = req.Username.Trim().ToLowerInvariant(),
                Email = req.Email.Trim().ToLowerInvariant(),
                FullName = req.FullName.Trim(),
                Phone = req.Phone?.Trim(),
                ExternalSubjectId = req.ExternalSubjectId?.Trim()
            };

            db.Users.Add(user);
            await db.SaveChangesAsync(ct);

            var dto = new UserDto(user.Id, user.BusinessId, user.DefaultBranchId, user.Username, user.Email, user.FullName, user.Phone, user.IsActive, [], user.CreatedAt);
            return Results.Created($"/api/v1/identity/users/{user.Id}", dto);
        });

        group.MapPost("/users/{userId:guid}/roles", async (Guid userId, AssignRoleRequest req, IdentityAccessDbContext db, CancellationToken ct) =>
        {
            var userExists = await db.Users.AnyAsync(u => u.Id == userId, ct);
            var roleExists = await db.Roles.AnyAsync(r => r.Id == req.RoleId, ct);
            if (!userExists || !roleExists)
                return Results.NotFound(new { error = "User or Role not found." });

            var alreadyAssigned = await db.UserRoles.AnyAsync(ur => ur.UserId == userId && ur.RoleId == req.RoleId, ct);
            if (!alreadyAssigned)
            {
                db.UserRoles.Add(new UserRole { UserId = userId, RoleId = req.RoleId, BranchId = req.BranchId });
                await db.SaveChangesAsync(ct);
            }

            return Results.NoContent();
        });

        // Roles
        group.MapGet("/roles", async (IdentityAccessDbContext db, CancellationToken ct) =>
        {
            var roles = await db.Roles
                .AsNoTracking()
                .Include(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .OrderBy(r => r.Name)
                .Select(r => new RoleDto(
                    r.Id,
                    r.Name,
                    r.Description,
                    r.IsSystemRole,
                    r.RolePermissions.Where(rp => rp.Permission != null).Select(rp => rp.Permission!.Code).ToList()))
                .ToListAsync(ct);

            return Results.Ok(roles);
        });

        group.MapPost("/roles", async (CreateRoleRequest req, IdentityAccessDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Role Name is required." });

            var role = new Role
            {
                Name = req.Name.Trim(),
                Description = req.Description.Trim()
            };

            if (req.PermissionCodes is { Count: > 0 })
            {
                var permissions = await db.Permissions
                    .Where(p => req.PermissionCodes.Contains(p.Code))
                    .ToListAsync(ct);

                foreach (var permission in permissions)
                {
                    role.RolePermissions.Add(new RolePermission { Role = role, Permission = permission });
                }
            }

            db.Roles.Add(role);
            await db.SaveChangesAsync(ct);

            var dto = new RoleDto(
                role.Id,
                role.Name,
                role.Description,
                role.IsSystemRole,
                role.RolePermissions.Where(rp => rp.Permission != null).Select(rp => rp.Permission!.Code).ToList());

            return Results.Created($"/api/v1/identity/roles/{role.Id}", dto);
        });

        return endpoints;
    }
}
