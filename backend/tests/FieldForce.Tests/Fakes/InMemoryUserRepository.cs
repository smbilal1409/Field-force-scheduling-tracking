using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Interfaces;

namespace FieldForce.Tests.Fakes;

/// <summary>A list-backed IUserRepository so service rules can be tested without MySQL.</summary>
public sealed class InMemoryUserRepository(params User[] seed) : IUserRepository
{
    public List<User> Users { get; } = seed.ToList();

    public Task<User?> GetByIdAsync(int id) => Task.FromResult(Users.FirstOrDefault(u => u.Id == id));

    public Task<User?> GetByEmailAsync(string email) =>
        Task.FromResult(Users.FirstOrDefault(u => string.Equals(u.Email, email, StringComparison.OrdinalIgnoreCase)));

    public Task<PagedResult<User>> ListAsync(UserQuery q)
    {
        var all = Users.Where(u => (q.Role == null || u.Role == q.Role) && (q.Active == null || u.IsActive == q.Active)).ToList();
        return Task.FromResult(new PagedResult<User>(all.Skip((q.Page - 1) * q.PageSize).Take(q.PageSize).ToList(), all.Count, q.Page, q.PageSize));
    }

    public Task<bool> EmailExistsAsync(string email, int? exceptUserId = null) =>
        Task.FromResult(Users.Any(u => string.Equals(u.Email, email, StringComparison.OrdinalIgnoreCase) && u.Id != exceptUserId));

    public Task<int> InsertAsync(User user)
    {
        user.Id = Users.Count == 0 ? 1 : Users.Max(u => u.Id) + 1;
        Users.Add(user);
        return Task.FromResult(user.Id);
    }

    public Task UpdateAsync(User user) => Task.CompletedTask; // same object instance, already changed

    public Task SetActiveAsync(int id, bool isActive)
    {
        var u = Users.Single(x => x.Id == id);
        u.IsActive = isActive;
        if (!isActive) u.IsOnDuty = false;
        return Task.CompletedTask;
    }

    /// <summary>Ids the test pretends are referenced by jobs, history or pings.</summary>
    public HashSet<int> Referenced { get; } = [];

    public Task<int> CountReferencesAsync(int id) => Task.FromResult(Referenced.Contains(id) ? 1 : 0);

    public Task<bool> DeleteAsync(int id) => Task.FromResult(Users.RemoveAll(x => x.Id == id) == 1);
}

public sealed class FakeCurrentUser(int id, UserRole role) : ICurrentUser
{
    public bool IsAuthenticated => true;
    public int Id { get; } = id;
    public UserRole Role { get; } = role;
}
