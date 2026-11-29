using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Security;
using Microsoft.AspNetCore.Http;

namespace CaloriesTracker.Infrastructure.Security;

public sealed class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public Guid? Id
    {
        get
        {
            var raw = Principal?.FindFirstValue(JwtRegisteredClaimNames.Sub)
                      ?? Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(raw, out var id) ? id : null;
        }
    }

    public Guid RequireId() => Id ?? throw new UnauthorizedException();
}
