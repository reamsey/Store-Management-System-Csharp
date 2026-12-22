using Store.SharedKernel;

namespace Store.IdentityAccess.Domain.Entities;

public sealed class AppUser : EntityBase, ITenantScoped
{
    public Guid BusinessId { get; set; }
    public Guid? DefaultBranchId { get; set; }
    public string? ExternalSubjectId { get; set; } // Keycloak "sub" claim
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<UserRole> UserRoles { get; set; } = [];
}

public sealed class Role : EntityBase
{
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsSystemRole { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = [];
    public ICollection<RolePermission> RolePermissions { get; set; } = [];
}

public sealed class Permission : EntityBase
{
    public string Code { get; set; } = string.Empty; // e.g. Product.Create
    public string Description { get; set; } = string.Empty;

    public ICollection<RolePermission> RolePermissions { get; set; } = [];
}

public sealed class UserRole
{
    public Guid UserId { get; set; }
    public Guid RoleId { get; set; }
    public Guid? BranchId { get; set; } // Optional branch-scoped role assignment

    public AppUser? User { get; set; }
    public Role? Role { get; set; }
}

public sealed class RolePermission
{
    public Guid RoleId { get; set; }
    public Guid PermissionId { get; set; }

    public Role? Role { get; set; }
    public Permission? Permission { get; set; }
}
