using FieldForce.Core.Dtos;
using FluentValidation;

namespace FieldForce.Core.Validators;

/// <summary>Rules shared by create and update. The Angular form applies the same limits.</summary>
internal static class UserRules
{
    public const int PasswordMinLength = 8;

    public static IRuleBuilderOptions<T, string?> ValidFullName<T>(this IRuleBuilderInitial<T, string?> rule) => rule
        .Cascade(CascadeMode.Stop)
        .NotEmpty().WithMessage("Name is required.")
        .MaximumLength(120).WithMessage("Name must be 120 characters or fewer.");

    public static IRuleBuilderOptions<T, string?> ValidEmail<T>(this IRuleBuilderInitial<T, string?> rule) => rule
        .Cascade(CascadeMode.Stop)
        .NotEmpty().WithMessage("Email is required.")
        .MaximumLength(190).WithMessage("Email must be 190 characters or fewer.")
        .EmailAddress().WithMessage("Enter a valid email address.");

    public static IRuleBuilderOptions<T, string?> ValidPassword<T>(this IRuleBuilderInitial<T, string?> rule) => rule
        .Cascade(CascadeMode.Stop)
        .MinimumLength(PasswordMinLength).WithMessage($"Password must be at least {PasswordMinLength} characters.")
        .MaximumLength(72).WithMessage("Password must be 72 characters or fewer.") // BCrypt ignores bytes after 72
        .Must(p => p!.Any(char.IsLetter) && p.Any(char.IsDigit)).WithMessage("Password must contain a letter and a number.");

    public static IRuleBuilderOptions<T, string?> ValidPhone<T>(this IRuleBuilder<T, string?> rule) => rule
        .MaximumLength(30).WithMessage("Phone must be 30 characters or fewer.")
        .Matches(@"^[0-9+()\-\s]*$").WithMessage("Phone may contain digits, spaces, +, - and brackets only.");
}

public sealed class CreateUserValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserValidator()
    {
        RuleFor(x => x.FullName).ValidFullName();
        RuleFor(x => x.Email).ValidEmail();
        RuleFor(x => x.Password).NotEmpty().WithMessage("Password is required.").DependentRules(() =>
            RuleFor(x => x.Password).ValidPassword());
        RuleFor(x => x.Role).NotNull().WithMessage("Role is required.").IsInEnum();
        RuleFor(x => x.Phone).ValidPhone();
    }
}

public sealed class UpdateUserValidator : AbstractValidator<UpdateUserRequest>
{
    public UpdateUserValidator()
    {
        RuleFor(x => x.FullName).ValidFullName();
        RuleFor(x => x.Email).ValidEmail();
        RuleFor(x => x.Role).NotNull().WithMessage("Role is required.").IsInEnum();
        RuleFor(x => x.Phone).ValidPhone();
        RuleFor(x => x.NewPassword).ValidPassword().When(x => !string.IsNullOrEmpty(x.NewPassword));
    }
}
