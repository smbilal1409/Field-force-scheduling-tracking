using FieldForce.Core.Interfaces;

namespace FieldForce.Infrastructure.Security;

/// <summary>
/// BCrypt: slow on purpose (work factor 11 ≈ 0.1–0.2 s per hash) and salted per password,
/// so a leaked database cannot be reversed with precomputed tables or fast guessing.
/// </summary>
public sealed class BCryptPasswordHasher : IPasswordHasher
{
    private const int WorkFactor = 11;

    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, WorkFactor);

    public bool Verify(string password, string hash)
    {
        try
        {
            return BCrypt.Net.BCrypt.Verify(password, hash);
        }
        catch (BCrypt.Net.SaltParseException)
        {
            return false; // corrupt hash in the database: treat as a failed login, not a crash
        }
    }
}
