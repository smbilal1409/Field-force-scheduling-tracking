namespace FieldForce.Core.Exceptions;

// Services throw these when a business rule is broken. They know nothing about HTTP:
// the API's exception handler turns each one into the right status code + ProblemDetails.

/// <summary>Base type for every expected (non-bug) error.</summary>
public abstract class DomainException(string message) : Exception(message);

/// <summary>The requested record does not exist (→ 404).</summary>
public sealed class NotFoundException(string entity, object id)
    : DomainException($"{entity} {id} was not found.");

/// <summary>Login failed: wrong email or password (→ 401). Same message for both, on purpose.</summary>
public sealed class AuthenticationFailedException(string message = "Email or password is incorrect.")
    : DomainException(message);

/// <summary>The user is logged in but not allowed to do this (→ 403).</summary>
public sealed class ForbiddenException(string message = "You are not allowed to do this.")
    : DomainException(message);

/// <summary>Input broke a business rule; errors are keyed by field name (→ 400).</summary>
public sealed class DomainValidationException : DomainException
{
    public IReadOnlyDictionary<string, string[]> Errors { get; }

    public DomainValidationException(string field, string message) : base(message)
        => Errors = new Dictionary<string, string[]> { [field] = [message] };

    public DomainValidationException(IReadOnlyDictionary<string, string[]> errors)
        : base("One or more fields are invalid.") => Errors = errors;
}

/// <summary>
/// The request conflicts with the current state (→ 409), e.g. "concurrency_conflict"
/// (someone else changed the record first) or "invalid_transition" (job status flow).
/// </summary>
public sealed class ConflictException(string code, string message, object? current = null)
    : DomainException(message)
{
    public string Code { get; } = code;

    /// <summary>Optional current state of the record so the client can reload it.</summary>
    public object? Current { get; } = current;
}

/// <summary>
/// Thrown by the history repository when a client request id was already stored (unique key).
/// Means "this offline retry was already applied" – the service answers with the current job.
/// </summary>
public sealed class DuplicateClientRequestException(Guid clientRequestId)
    : Exception($"Client request {clientRequestId} was already processed.");
