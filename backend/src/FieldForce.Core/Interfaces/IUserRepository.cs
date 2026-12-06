using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;

namespace FieldForce.Core.Interfaces;

public interface IUserRepository
{
    Task<User?> GetByIdAsync(int id);
    Task<User?> GetByEmailAsync(string email);
    Task<PagedResult<User>> ListAsync(UserQuery query);
    Task<bool> EmailExistsAsync(string email, int? exceptUserId = null);
    Task<int> InsertAsync(User user);
    Task UpdateAsync(User user);

    /// <summary>Activates or deactivates. Deactivating also takes the user off duty (ends tracking).</summary>
    Task SetActiveAsync(int id, bool isActive);

    /// <summary>How many rows in other tables point at this user (jobs, history, reports, duty sessions, pings).</summary>
    Task<int> CountReferencesAsync(int id);

    /// <summary>Deletes the user. False if another table started referring to them in the meantime (FK refused).</summary>
    Task<bool> DeleteAsync(int id);
}
