namespace CaloriesTracker.Application.Exceptions;

public abstract class AppException(string message) : Exception(message);

public sealed class NotFoundException(string message) : AppException(message);

public sealed class ConflictException(string message) : AppException(message);

public sealed class ForbiddenException(string message = "Accès refusé.") : AppException(message);

public sealed class UnauthorizedException(string message = "Non autorisé.") : AppException(message);

public sealed class ValidationException(IDictionary<string, string[]> errors)
    : AppException("Une ou plusieurs erreurs de validation.")
{
    public IDictionary<string, string[]> Errors { get; } = errors;

    public ValidationException(string field, string error)
        : this(new Dictionary<string, string[]> { [field] = [error] }) { }
}
