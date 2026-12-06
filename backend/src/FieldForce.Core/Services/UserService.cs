using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Validators;
using FluentValidation;

namespace FieldForce.Core.Services;

/// <summary>
/// Staff and user management rules:
///  - Administrators manage every account.
///  - Planners see and manage field staff only (they cannot create admins or promote anyone).
///  - Nobody can deactivate themselves or change their own role (no accidental lock-out).
///  - Emails are unique.
///  - A user can be deleted only while nothing refers to them (e.g. an account created by mistake).
///    Once they have jobs, history, reports or location data they can only be deactivated, so the
///    audit trail keeps pointing at a real person. Nobody can delete their own account.
/// </summary>
public sealed class UserService(
    IUserRepository users,
    IPasswordHasher hasher,
    ICurrentUser currentUser,
    IValidator<CreateUserRequest> createValidator,
    IValidator<UpdateUserRequest> updateValidator)
{
    private bool IsAdmin => currentUser.Role == UserRole.Admin;

    public async Task<PagedResult<UserDto>> ListAsync(UserQuery query)
    {
        // Planners only ever see field staff, whatever filter they send.
        var effective = query with
        {
            Role = IsAdmin ? query.Role : UserRole.FieldStaff,
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100),
            Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim(),
        };
        var page = await users.ListAsync(effective);
        return new PagedResult<UserDto>(page.Items.Select(UserDto.From).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<UserDto> GetAsync(int id) => UserDto.From(await LoadManageableAsync(id));

    public async Task<UserDto> CreateAsync(CreateUserRequest request)
    {
        await createValidator.ValidateOrThrowAsync(request);
        EnsureMayAssignRole(request.Role!.Value);

        var email = request.Email!.Trim();
        if (await users.EmailExistsAsync(email))
            throw new DomainValidationException("email", "This email is already used by another account.");

        var user = new User
        {
            FullName = request.FullName!.Trim(),
            Email = email,
            PasswordHash = hasher.Hash(request.Password!),
            Role = request.Role.Value,
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            IsActive = true,
        };
        user.Id = await users.InsertAsync(user);
        return UserDto.From((await users.GetByIdAsync(user.Id))!);
    }

    public async Task<UserDto> UpdateAsync(int id, UpdateUserRequest request)
    {
        await updateValidator.ValidateOrThrowAsync(request);
        var user = await LoadManageableAsync(id);

        var newRole = request.Role!.Value;
        if (newRole != user.Role)
        {
            if (id == currentUser.Id)
                throw new DomainValidationException("role", "You cannot change your own role.");
            EnsureMayAssignRole(newRole);
        }

        var email = request.Email!.Trim();
        if (await users.EmailExistsAsync(email, exceptUserId: id))
            throw new DomainValidationException("email", "This email is already used by another account.");

        user.FullName = request.FullName!.Trim();
        user.Email = email;
        user.Role = newRole;
        user.Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
        if (!string.IsNullOrEmpty(request.NewPassword))
            user.PasswordHash = hasher.Hash(request.NewPassword);

        await users.UpdateAsync(user);
        return UserDto.From((await users.GetByIdAsync(id))!);
    }

    public async Task<UserDto> SetActiveAsync(int id, bool isActive)
    {
        var user = await LoadManageableAsync(id);
        if (id == currentUser.Id && !isActive)
            throw new DomainValidationException("isActive", "You cannot deactivate your own account.");

        if (user.IsActive != isActive)
            await users.SetActiveAsync(id, isActive);
        return UserDto.From((await users.GetByIdAsync(id))!);
    }

    public async Task DeleteAsync(int id)
    {
        await LoadManageableAsync(id);
        if (id == currentUser.Id)
            throw new ConflictException("cannot_delete_self", "You cannot delete your own account.");

        var references = await users.CountReferencesAsync(id);
        if (references > 0 || !await users.DeleteAsync(id))
            throw new ConflictException("has_dependents",
                "This person already has jobs, history or location records, so the account cannot be deleted. Deactivate it instead – the history is kept.");
    }

    /// <summary>Loads a user the caller may see/manage; planners get 404 for non-field-staff (no hint they exist).</summary>
    private async Task<User> LoadManageableAsync(int id)
    {
        var user = await users.GetByIdAsync(id) ?? throw new NotFoundException("User", id);
        if (!IsAdmin && user.Role != UserRole.FieldStaff)
            throw new NotFoundException("User", id);
        return user;
    }

    private void EnsureMayAssignRole(UserRole role)
    {
        if (!IsAdmin && role != UserRole.FieldStaff)
            throw new ForbiddenException("Planners can only create and manage field staff accounts.");
    }
}
