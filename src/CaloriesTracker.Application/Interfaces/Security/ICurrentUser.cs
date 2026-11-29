namespace CaloriesTracker.Application.Interfaces.Security;

public interface ICurrentUser
{
    Guid? Id { get; }
    bool IsAuthenticated { get; }
    /// <summary>Id de l'utilisateur connecté, sinon UnauthorizedException.</summary>
    Guid RequireId();
}
