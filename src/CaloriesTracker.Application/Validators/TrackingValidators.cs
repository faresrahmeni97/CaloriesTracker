using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Dtos.Shares;
using CaloriesTracker.Application.Dtos.Weights;
using FluentValidation;

namespace CaloriesTracker.Application.Validators;

public sealed class UpsertGoalsRequestValidator : AbstractValidator<UpsertGoalsRequest>
{
    public UpsertGoalsRequestValidator()
    {
        RuleFor(x => x.DailyCaloriesMax).InclusiveBetween(500, 10000);
        RuleFor(x => x.ActiveCaloriesGoal).InclusiveBetween(0, 5000);
        RuleFor(x => x.StepsGoal).InclusiveBetween(1000, 100_000).When(x => x.StepsGoal.HasValue);
        RuleFor(x => x.MaintenanceCalories).InclusiveBetween(800, 6000).When(x => x.MaintenanceCalories.HasValue);
        RuleFor(x => x.ProteinMinG).InclusiveBetween(0, 500);
        RuleFor(x => x.FiberMinG).InclusiveBetween(0, 150);
        RuleFor(x => x.CarbsMaxG).InclusiveBetween(0, 1000).When(x => x.CarbsMaxG.HasValue);
        RuleFor(x => x.FatMaxG).InclusiveBetween(0, 500).When(x => x.FatMaxG.HasValue);
        RuleFor(x => x.InitialWeightKg).InclusiveBetween(25m, 400m);
        RuleFor(x => x.TargetWeightKg).InclusiveBetween(25m, 400m).When(x => x.TargetWeightKg.HasValue);
        RuleFor(x => x.HeightCm).InclusiveBetween(100, 250).When(x => x.HeightCm.HasValue);
    }
}

public sealed class UpsertDailyEntryRequestValidator : AbstractValidator<UpsertDailyEntryRequest>
{
    internal const int StepsMax = 200_000;

    public UpsertDailyEntryRequestValidator()
    {
        RuleFor(x => x.CaloriesEaten).InclusiveBetween(0, 20000);
        RuleFor(x => x.CaloriesBurned).InclusiveBetween(0, 20000);
        RuleFor(x => x.ProteinG).InclusiveBetween(0m, 2000m);
        RuleFor(x => x.CarbsG).InclusiveBetween(0m, 2000m);
        RuleFor(x => x.FatG).InclusiveBetween(0m, 2000m);
        RuleFor(x => x.FiberG).InclusiveBetween(0m, 500m);
        RuleFor(x => x.Steps).InclusiveBetween(0, StepsMax).When(x => x.Steps.HasValue);
        RuleFor(x => x.Description).MaximumLength(20000);
    }
}

public sealed class UpdateStepsRequestValidator : AbstractValidator<UpdateStepsRequest>
{
    public UpdateStepsRequestValidator() => RuleFor(x => x.Steps).InclusiveBetween(0, UpsertDailyEntryRequestValidator.StepsMax);
}

public sealed class UpsertWeightRequestValidator : AbstractValidator<UpsertWeightRequest>
{
    public UpsertWeightRequestValidator() => RuleFor(x => x.WeightKg).InclusiveBetween(25m, 400m);
}

public sealed class RequestShareRequestValidator : AbstractValidator<RequestShareRequest>
{
    public RequestShareRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Permission).IsInEnum();
    }
}

public sealed class SetSharePermissionRequestValidator : AbstractValidator<SetSharePermissionRequest>
{
    public SetSharePermissionRequestValidator() => RuleFor(x => x.Permission).IsInEnum();
}
