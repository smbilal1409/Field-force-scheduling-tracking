using FieldForce.Core.Dtos;
using FluentValidation;

namespace FieldForce.Core.Validators;

public sealed class CreateJobValidator : AbstractValidator<CreateJobRequest>
{
    public CreateJobValidator()
    {
        RuleFor(x => x.Title).NotEmpty().WithMessage("Title is required.").MaximumLength(150).WithMessage("Title must be 150 characters or fewer.");
        RuleFor(x => x.Description).MaximumLength(2000).WithMessage("Description must be 2000 characters or fewer.");
        RuleFor(x => x.SiteId).NotNull().WithMessage("Choose a site.");
        RuleFor(x => x.ScheduledDate).NotNull().WithMessage("Choose a date.");
        RuleFor(x => x.WindowStart).NotNull().WithMessage("Start time is required.");
        RuleFor(x => x.WindowEnd).NotNull().WithMessage("End time is required.")
            .GreaterThan(x => x.WindowStart).When(x => x.WindowStart is not null).WithMessage("End time must be after the start time.");
        RuleFor(x => x.Priority).NotNull().WithMessage("Choose a priority.").IsInEnum();
    }
}

public sealed class UpdateJobValidator : AbstractValidator<UpdateJobRequest>
{
    public UpdateJobValidator()
    {
        RuleFor(x => x.Title).NotEmpty().WithMessage("Title is required.").MaximumLength(150).WithMessage("Title must be 150 characters or fewer.");
        RuleFor(x => x.Description).MaximumLength(2000).WithMessage("Description must be 2000 characters or fewer.");
        RuleFor(x => x.SiteId).NotNull().WithMessage("Choose a site.");
        RuleFor(x => x.ScheduledDate).NotNull().WithMessage("Choose a date.");
        RuleFor(x => x.WindowStart).NotNull().WithMessage("Start time is required.");
        RuleFor(x => x.WindowEnd).NotNull().WithMessage("End time is required.")
            .GreaterThan(x => x.WindowStart).When(x => x.WindowStart is not null).WithMessage("End time must be after the start time.");
        RuleFor(x => x.Priority).NotNull().WithMessage("Choose a priority.").IsInEnum();
    }
}
