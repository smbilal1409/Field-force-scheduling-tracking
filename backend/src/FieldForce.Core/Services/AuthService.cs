using FieldForce.Core.Dtos;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;

namespace FieldForce.Core.Services;

/// <summary>Login rules. Knows nothing about HTTP, JWT internals or BCrypt – only the interfaces.</summary>
public sealed class AuthService(IUserRepository users, IPasswordHasher hasher, ITokenService tokens)
{
    // A valid BCrypt hash of a random string. When the email is unknown we still run one Verify
    // against it, so "unknown email" and "wrong password" take the same time to answer and an
    // attacker cannot use response time to discover which emails exist.
    private const string DummyHash = "$2b$11$t76XP/icOJLinWKxKvIp2uxIfBbDZTqDhwb3zQQiS5S8noO9VINJi";

    public async Task<LoginResponse> LoginAsync(LoginRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(request.Email)) errors["email"] = ["Email is required."];
        if (string.IsNullOrEmpty(request.Password)) errors["password"] = ["Password is required."];
        if (errors.Count > 0) throw new DomainValidationException(errors);

        var user = await users.GetByEmailAsync(request.Email!.Trim());

        if (user is null)
        {
            hasher.Verify(request.Password!, DummyHash); // equal timing, result ignored
            throw new AuthenticationFailedException();
        }

        if (!hasher.Verify(request.Password!, user.PasswordHash))
            throw new AuthenticationFailedException();

        // Only reveal "deactivated" to someone who knows the correct password.
        if (!user.IsActive)
            throw new ForbiddenException("This account has been deactivated. Please contact your administrator.");

        var token = tokens.CreateToken(user);
        return new LoginResponse(token.Token, token.ExpiresAtUtc, UserDto.From(user));
    }

    /// <summary>The logged-in user's profile. Fails if the account was deactivated after login.</summary>
    public async Task<UserDto> GetCurrentAsync(int userId)
    {
        var user = await users.GetByIdAsync(userId) ?? throw new NotFoundException("User", userId);
        if (!user.IsActive)
            throw new ForbiddenException("This account has been deactivated.");
        return UserDto.From(user);
    }
}
