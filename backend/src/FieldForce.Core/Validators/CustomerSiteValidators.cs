using FieldForce.Core.Dtos;
using FluentValidation;

namespace FieldForce.Core.Validators;

public sealed class SaveCustomerValidator : AbstractValidator<SaveCustomerRequest>
{
    public SaveCustomerValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Customer name is required.")
            .MaximumLength(150).WithMessage("Name must be 150 characters or fewer.");
        RuleFor(x => x.ContactName).MaximumLength(120).WithMessage("Contact name must be 120 characters or fewer.");
        RuleFor(x => x.ContactPhone).ValidPhone();
        RuleFor(x => x.ContactEmail)
            .MaximumLength(190).WithMessage("Email must be 190 characters or fewer.")
            .EmailAddress().WithMessage("Enter a valid email address.")
            .When(x => !string.IsNullOrWhiteSpace(x.ContactEmail));
        RuleFor(x => x.Notes).MaximumLength(1000).WithMessage("Notes must be 1000 characters or fewer.");
    }
}

public sealed class SaveSiteValidator : AbstractValidator<SaveSiteRequest>
{
    public SaveSiteValidator()
    {
        RuleFor(x => x.CustomerId).NotNull().WithMessage("Choose the customer this site belongs to.");
        RuleFor(x => x.Name).NotEmpty().WithMessage("Site name is required.")
            .MaximumLength(150).WithMessage("Name must be 150 characters or fewer.");
        RuleFor(x => x.AddressLine).NotEmpty().WithMessage("Address is required.")
            .MaximumLength(255).WithMessage("Address must be 255 characters or fewer.");
        RuleFor(x => x.City).NotEmpty().WithMessage("City is required.")
            .MaximumLength(100).WithMessage("City must be 100 characters or fewer.");
        RuleFor(x => x.Latitude).NotNull().WithMessage("Pick the location on the map.")
            .InclusiveBetween(-90, 90).WithMessage("Latitude must be between -90 and 90.");
        RuleFor(x => x.Longitude).NotNull().WithMessage("Pick the location on the map.")
            .InclusiveBetween(-180, 180).WithMessage("Longitude must be between -180 and 180.");
        RuleFor(x => x.AccessNotes).MaximumLength(500).WithMessage("Access notes must be 500 characters or fewer.");
    }
}
