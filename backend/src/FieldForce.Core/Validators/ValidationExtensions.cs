using FieldForce.Core.Exceptions;
using FluentValidation;

namespace FieldForce.Core.Validators;

public static class ValidationExtensions
{
    /// <summary>
    /// Runs a FluentValidation validator and throws DomainValidationException with errors keyed by
    /// camelCase property name ("fullName"), exactly the names the Angular form controls use.
    /// </summary>
    public static async Task ValidateOrThrowAsync<T>(this IValidator<T> validator, T instance)
    {
        var result = await validator.ValidateAsync(instance);
        if (result.IsValid) return;

        var errors = result.Errors
            .GroupBy(e => CamelCase(e.PropertyName))
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());
        throw new DomainValidationException(errors);
    }

    private static string CamelCase(string name) =>
        string.IsNullOrEmpty(name) ? name : char.ToLowerInvariant(name[0]) + name[1..];
}
