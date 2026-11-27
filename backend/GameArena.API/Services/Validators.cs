using FluentValidation;
using GameArena.API.Domain;

namespace GameArena.API.Services;

public sealed class RegistrationValidator : AbstractValidator<Registration>
{
    public RegistrationValidator()
    {
        RuleFor(x => x.Username).NotEmpty().Matches("^[A-Za-z0-9_]{3,24}$")
            .WithMessage("Usernames use 3–24 letters, digits or underscores.");
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(254).WithMessage("Enter a valid email address.");
        RuleFor(x => x.Password).NotEmpty().Length(10, 128).WithMessage("Passwords need 10–128 characters.");
    }
}

public sealed class PasswordChangeValidator : AbstractValidator<PasswordChange>
{
    public PasswordChangeValidator()
    {
        RuleFor(x => x.Current).NotEmpty().WithMessage("Enter your current password.");
        RuleFor(x => x.Next).NotEmpty().Length(10, 128).WithMessage("Passwords need 10–128 characters.");
    }
}

public sealed class ProfileValidator : AbstractValidator<ProfileUpdate>
{
    public ProfileValidator()
    {
        RuleFor(x => x.Name).NotNull().Must(n => n.Trim().Length is >= 2 and <= 32)
            .WithMessage("Display names need 2–32 characters.");
        RuleFor(x => x.Bio).NotNull().MaximumLength(240).WithMessage("Keep your bio under 240 characters.");
        RuleFor(x => x.Country).NotNull().MaximumLength(60).WithMessage("Country is too long.");
        RuleFor(x => x.Avatar).NotNull().MaximumLength(24).WithMessage("Choose a shorter avatar.");
    }
}

public sealed class CreateRoomValidator : AbstractValidator<CreateRoomRequest>
{
    public CreateRoomValidator()
    {
        RuleFor(x => x.Game).NotEmpty().MaximumLength(64).WithMessage("Choose a game.");
        RuleFor(x => x.Capacity).InclusiveBetween(2, 16).WithMessage("Choose a supported player count.");
        RuleFor(x => x.Mode).Must(m => RoomModes.All.Contains(m)).WithMessage("Choose Quick, Private or Public.");
    }
}

public static class Validation
{
    /// <summary>Throws an <see cref="ArenaException"/> carrying the first validation message.</summary>
    public static void Ensure<T>(IValidator<T> validator, T value)
    {
        var result = validator.Validate(value);
        if (!result.IsValid) throw new ArenaException(result.Errors[0].ErrorMessage);
    }
}
