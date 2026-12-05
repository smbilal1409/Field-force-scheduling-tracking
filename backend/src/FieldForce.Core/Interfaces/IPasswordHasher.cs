namespace FieldForce.Core.Interfaces;

/// <summary>One-way password hashing (BCrypt in Infrastructure). Core never sees how it works.</summary>
public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string hash);
}
