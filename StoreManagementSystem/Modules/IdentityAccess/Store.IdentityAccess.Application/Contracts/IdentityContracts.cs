namespace Store.IdentityAccess.Application.Contracts;

public sealed record CreateUserRequest(
    Guid BusinessId,
    string Username,
    string Email,
    string FullName,
    Guid? DefaultBranchId = null,
    string? Phone = null,
    string? ExternalSubjectId = null);

public sealed record UserDto(
    Guid Id,
    Guid BusinessId,
    Guid? DefaultBranchId,
    string Username,
    string Email,
    string FullName,
    string? Phone,
    bool IsActive,
    IReadOnlyList<string> Roles,
    DateTimeOffset CreatedAt);

public sealed record CreateRoleRequest(
    string Name,
    string Description = "",
    IReadOnlyList<string>? PermissionCodes = null);

public sealed record RoleDto(
    Guid Id,
    string Name,
    string Description,
    bool IsSystemRole,
    IReadOnlyList<string> Permissions);

public sealed record AssignRoleRequest(Guid RoleId, Guid? BranchId = null);
