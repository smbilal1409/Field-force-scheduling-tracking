using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Services;
using FieldForce.Infrastructure.Security;

namespace FieldForce.Tests;

public class AuthServiceTests
{
    private static readonly BCryptPasswordHasher Hasher = new();
    private static readonly string DemoHash = Hasher.Hash("Demo@123");

    private sealed class FakeUsers(params User[] users) : IUserRepository
    {
        public Task<User?> GetByIdAsync(int id) => Task.FromResult(users.FirstOrDefault(u => u.Id == id));
        public Task<User?> GetByEmailAsync(string email) =>
            Task.FromResult(users.FirstOrDefault(u => string.Equals(u.Email, email, StringComparison.OrdinalIgnoreCase)));
    }

    private sealed class FakeTokens : ITokenService
    {
        public IssuedToken CreateToken(User user) => new($"token-for-{user.Id}", DateTime.UtcNow.AddHours(1));
    }

    private static User Planner(bool active = true) => new()
    {
        Id = 2, FullName = "Hamza Qureshi", Email = "planner@fieldforce.local",
        PasswordHash = DemoHash, Role = UserRole.Planner, IsActive = active,
    };

    private static AuthService Service(params User[] users) => new(new FakeUsers(users), Hasher, new FakeTokens());

    [Fact]
    public async Task Login_CorrectCredentials_ReturnsTokenAndUserWithoutHash()
    {
        var result = await Service(Planner()).LoginAsync(new LoginRequest("planner@fieldforce.local", "Demo@123"));

        Assert.Equal("token-for-2", result.Token);
        Assert.Equal(UserRole.Planner, result.User.Role);
        Assert.Equal("Hamza Qureshi", result.User.FullName);
    }

    [Fact]
    public async Task Login_EmailIsCaseInsensitiveAndTrimmed()
    {
        var result = await Service(Planner()).LoginAsync(new LoginRequest("  Planner@FieldForce.local ", "Demo@123"));

        Assert.Equal(2, result.User.Id);
    }

    [Fact]
    public async Task Login_WrongPassword_FailsWithGenericMessage()
    {
        var ex = await Assert.ThrowsAsync<AuthenticationFailedException>(() =>
            Service(Planner()).LoginAsync(new LoginRequest("planner@fieldforce.local", "wrong")));

        Assert.Equal("Email or password is incorrect.", ex.Message);
    }

    [Fact]
    public async Task Login_UnknownEmail_FailsWithSameMessageAsWrongPassword()
    {
        var ex = await Assert.ThrowsAsync<AuthenticationFailedException>(() =>
            Service(Planner()).LoginAsync(new LoginRequest("nobody@fieldforce.local", "Demo@123")));

        Assert.Equal("Email or password is incorrect.", ex.Message); // no hint whether the email exists
    }

    [Fact]
    public async Task Login_DeactivatedWithCorrectPassword_IsForbidden()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service(Planner(active: false)).LoginAsync(new LoginRequest("planner@fieldforce.local", "Demo@123")));
    }

    [Fact]
    public async Task Login_DeactivatedWithWrongPassword_DoesNotRevealDeactivation()
    {
        await Assert.ThrowsAsync<AuthenticationFailedException>(() =>
            Service(Planner(active: false)).LoginAsync(new LoginRequest("planner@fieldforce.local", "wrong")));
    }

    [Fact]
    public async Task Login_MissingFields_ReturnsErrorPerField()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() =>
            Service().LoginAsync(new LoginRequest(" ", "")));

        Assert.Contains("email", ex.Errors.Keys);
        Assert.Contains("password", ex.Errors.Keys);
    }

    [Fact]
    public async Task GetCurrent_DeactivatedAfterLogin_IsForbidden()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => Service(Planner(active: false)).GetCurrentAsync(2));
    }

    [Fact]
    public void Hasher_CorruptHash_ReturnsFalseInsteadOfThrowing()
    {
        Assert.False(Hasher.Verify("Demo@123", "not-a-bcrypt-hash"));
    }
}
