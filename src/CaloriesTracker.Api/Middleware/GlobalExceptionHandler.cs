using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Localization;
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
                Title = Lang.T("Une ou plusieurs erreurs de validation.", "One or more validation errors occurred.")
            },
            NotFoundException => Problem(StatusCodes.Status404NotFound, Lang.T("Ressource introuvable", "Not found"), exception.Message),
            ConflictException => Problem(StatusCodes.Status409Conflict, Lang.T("Conflit", "Conflict"), exception.Message),
            ForbiddenException => Problem(StatusCodes.Status403Forbidden, Lang.T("Accès refusé", "Forbidden"), exception.Message),
            UnauthorizedException => Problem(StatusCodes.Status401Unauthorized, Lang.T("Non autorisé", "Unauthorized"), exception.Message),
            BadHttpRequestException bad => Problem(bad.StatusCode, Lang.T("Requête invalide", "Bad request"), Lang.T("Paramètres de requête invalides.", "Invalid request parameters.")),
            _ => Problem(StatusCodes.Status500InternalServerError, Lang.T("Erreur interne", "Internal error"), Lang.T("Une erreur inattendue est survenue.", "An unexpected error occurred."))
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
