using System.Globalization;

namespace CaloriesTracker.Application.Localization;

/// <summary>
/// Langues de l'interface. La culture de la requête vient de l'en-tête Accept-Language
/// (UseRequestLocalization) : le français par défaut, l'anglais si le client le demande.
/// </summary>
public static class Lang
{
    public const string French = "fr";
    public const string English = "en";
    public static readonly string[] Supported = [French, English];

    public static bool IsSupported(string? language) => language is not null && Supported.Contains(language);

    public static bool IsEnglish => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == English;

    /// <summary>Texte dans la langue de la requête.</summary>
    public static string T(string fr, string en) => IsEnglish ? en : fr;
}
