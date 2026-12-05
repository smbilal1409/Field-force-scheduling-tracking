using FieldForce.Core.Enums;

namespace FieldForce.Core.Interfaces;

/// <summary>Who is making the current request (read from the validated JWT by the Api layer).</summary>
public interface ICurrentUser
{
    bool IsAuthenticated { get; }
    int Id { get; }
    UserRole Role { get; }
}
