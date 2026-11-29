using CaloriesTracker.Application.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace CaloriesTracker.Api.Middleware;

public sealed class GlobalExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ProblemDetails problem = exception switch
        {
            ValidationException v => new HttpValidationProblemDetails(v.Errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = v.Message
            },
            NotFoundException => Problem(StatusCodes.Status404NotFound, "Ressource introuvable", exception.Message),
            ConflictException => Problem(StatusCodes.Status409Conflict, "Conflit", exception.Message),
            ForbiddenException => Problem(StatusCodes.Status403Forbidden, "Accès refusé", exception.Message),
            UnauthorizedException => Problem(StatusCodes.Status401Unauthorized, "Non autorisé", exception.Message),
            BadHttpRequestException bad => Problem(bad.StatusCode, "Requête invalide", "Paramètres de requête invalides."),
            _ => Problem(StatusCodes.Status500InternalServerError, "Erreur interne", "Une erreur inattendue est survenue.")
        };

        if (problem.Status >= 500)
            logger.LogError(exception, "Erreur non gérée sur {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);

        httpContext.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception
        });
    }

    private static ProblemDetails Problem(int status, string title, string detail) =>
        new() { Status = status, Title = title, Detail = detail };
}
