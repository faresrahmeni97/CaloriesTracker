using CaloriesTracker.Application.Dtos.ApiKeys;
using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Localization;
using FluentValidation;

namespace CaloriesTracker.Application.Validators;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8).MaximumLength(128)
            .Matches("[A-Za-z]").WithMessage(_ => Lang.T("Le mot de passe doit contenir une lettre.", "The password must contain a letter."))
            .Matches("[0-9]").WithMessage(_ => Lang.T("Le mot de passe doit contenir un chiffre.", "The password must contain a digit."));
        RuleFor(x => x.DisplayName).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Language).Must(Lang.IsSupported).When(x => x.Language is not null)
            .WithMessage(_ => Lang.T("Langue non prise en charge.", "Unsupported language."));
    }
}

public sealed class UpdateProfileRequestValidator : AbstractValidator<UpdateProfileRequest>
{
    public UpdateProfileRequestValidator()
    {
        RuleFor(x => x.DisplayName!).NotEmpty().MaximumLength(100).When(x => x.DisplayName is not null);
        RuleFor(x => x.Language).Must(Lang.IsSupported).When(x => x.Language is not null)
            .WithMessage(_ => Lang.T("Langue non prise en charge.", "Unsupported language."));
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty();
        RuleFor(x => x.Password).NotEmpty();
    }
}

public sealed class RefreshRequestValidator : AbstractValidator<RefreshRequest>
{
    public RefreshRequestValidator() => RuleFor(x => x.RefreshToken).NotEmpty();
}

public sealed class LogoutRequestValidator : AbstractValidator<LogoutRequest>
{
    public LogoutRequestValidator() => RuleFor(x => x.RefreshToken).NotEmpty();
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty();
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(8).MaximumLength(128)
            .Matches("[A-Za-z]").WithMessage(_ => Lang.T("Le mot de passe doit contenir une lettre.", "The password must contain a letter."))
            .Matches("[0-9]").WithMessage(_ => Lang.T("Le mot de passe doit contenir un chiffre.", "The password must contain a digit."))
            .NotEqual(x => x.CurrentPassword).WithMessage(_ => Lang.T("Le nouveau mot de passe doit être différent.", "The new password must be different."));
    }
}

public sealed class CreateApiKeyRequestValidator : AbstractValidator<CreateApiKeyRequest>
{
    public CreateApiKeyRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(60);
        RuleFor(x => x.ExpiresInDays).InclusiveBetween(1, 365).When(x => x.ExpiresInDays.HasValue);
    }
}
