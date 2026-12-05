using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;

namespace FieldForce.Core.Interfaces;

/// <summary>Creates the signed bearer token (JWT) for a user who has logged in.</summary>
public interface ITokenService
{
    IssuedToken CreateToken(User user);
}
