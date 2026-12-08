using System.Globalization;
using System.Text.RegularExpressions;
using CaloriesTracker.Application.Dtos.Weights;

namespace CaloriesTracker.Application.Parsing;

/// <summary>
/// Lit un relevé de balance impédancemètre collé en texte (Huawei Health, Zepp, Withings…, en français
/// ou en anglais) : « Body fat percentage 42.2% », « IMC\n30,2 », « Basal metabolism 1,434 kcal/d ».
/// Le libellé peut être tronqué (« Skeletal mus… ») et la valeur sur la ligne suivante.
/// </summary>
public static partial class WeighInTextParser
{
    /// <summary>Entre le libellé et la valeur : pas de chiffre, 40 caractères au plus (retours à la ligne compris).</summary>
    private const string Gap = @"[^\d\r\n]{0,40}(?:\r?\n[^\d\r\n]{0,20}){0,2}?";

    private const string Num = @"(\d{1,3}(?:[   .,]\d{3})+(?![\d.,])|\d+(?:[.,]\d+)?)";

    private static Regex Field(string label, string unit = "") =>
        new($@"(?:{label}){Gap}{Num}{unit}", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex Weight = Field(@"\b(?:body\s*)?weight\b|\bpoids\b", @"\s*kg");
    private static readonly Regex WeightBare = new($@"(?<![\d.,]){Num}\s*\r?\n?\s*kg\b", RegexOptions.IgnoreCase);
    private static readonly Regex Bmi = Field(@"\bBMI\b|\bIMC\b|body\s*mass\s*index|indice\s*de\s*masse");
    private static readonly Regex BodyFat = Field(@"body\s*fat(?!\s*mass)|fat\s*(?:rate|%)|graisse\s*corporelle|taux\s*de\s*graisse|masse\s*grasse\s*\(?%");
    private static readonly Regex SkeletalMuscle = Field(@"skeletal\s*mus|muscle\s*squelet|masse\s*musculaire\s*squelet|muscles?\s*squelet");
    private static readonly Regex VisceralFat = Field(@"visceral\s*fat|graisse\s*visc");
    private static readonly Regex BasalMetabolism = Field(@"basal\s*metab|\bBMR\b|m[ée]tabolisme\s*(?:de\s*)?base|\bMB\b");
    private static readonly Regex BodyWater = Field(@"body\s*water|eau\s*corporelle|hydratation|taux\s*d.eau");
    private static readonly Regex BoneMass = Field(@"bone\s*(?:mineral|mass)|masse\s*osseuse|min[ée]raux?\s*osseu|min[ée]ral\s*osseu");
    private static readonly Regex ProteinPct = Field(@"\bprot[ée]ines?\b|\bprotein\b", @"\s*%");
    private static readonly Regex Protein = Field(@"\bprot[ée]ines?\b|\bprotein\b");
    private static readonly Regex FatFreeMass = Field(@"fat[\s-]*free\s*mass|lean\s*(?:body\s*)?mass|masse\s*(?:non\s*grasse|maigre|sans\s*graisse)");
    private static readonly Regex HeartRate = Field(@"heart\s*rate|fr[ée]quence\s*cardiaque|\bpulse\b|\bpouls\b");

    public static ParsedWeighIn Extract(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return new ParsedWeighIn(null, null, null, null, null, null, null, null, null, null, null);

        var weight = Dec(Weight, text) ?? Dec(WeightBare, text);
        return new ParsedWeighIn(
            InRange(weight, 25m, 400m),
            InRange(Dec(Bmi, text), 8m, 100m),
            InRange(Dec(BodyFat, text), 1m, 80m),
            InRange(Dec(SkeletalMuscle, text), 5m, 150m),
            InRange(Dec(VisceralFat, text), 1m, 60m),
            InRange(Int(BasalMetabolism, text), 500, 5000),
            InRange(Dec(BodyWater, text), 10m, 90m),
            InRange(Dec(BoneMass, text), 0.5m, 10m),
            // « Protein 10.3 % » ; à défaut, le premier nombre (la section « Body composition » en kg vient après).
            InRange(Dec(ProteinPct, text) ?? Dec(Protein, text), 1m, 50m),
            InRange(Dec(FatFreeMass, text), 10m, 200m),
            InRange(Int(HeartRate, text), 25, 250));
    }

    private static string? Raw(Regex re, string text)
    {
        var match = re.Match(text);
        return match.Success ? match.Groups[1].Value : null;
    }

    /// <summary>« 77,45 » / « 77.45 » → 77.45 ; « 1,434 » (séparateur de milliers) → 1434.</summary>
    /// <summary>« 77,45 » / « 77.45 » → 77.45 ; « 1,434 » ou « 1 434 » (séparateur de milliers) → 1434.</summary>
    private static decimal? Dec(Regex re, string text)
    {
        var raw = Compact(Raw(re, text));
        if (raw is null) return null;
        if (ThousandsOnly().IsMatch(raw)) raw = NonDigit().Replace(raw, "");
        return decimal.TryParse(raw.Replace(',', '.'), NumberStyles.Number, CultureInfo.InvariantCulture, out var v) ? v : null;
    }

    /// <summary>Mesure entière : séparateur de milliers ignoré, vraie décimale tronquée (« 71.5 bpm » → 71).</summary>
    private static int? Int(Regex re, string text)
    {
        var raw = Compact(Raw(re, text));
        if (raw is null) return null;
        var digits = ThousandsOnly().IsMatch(raw) ? NonDigit().Replace(raw, "") : raw.Split('.', ',')[0];
        return int.TryParse(digits, NumberStyles.None, CultureInfo.InvariantCulture, out var v) ? v : null;
    }

    /// <summary>Espaces (y compris insécables) retirés : « 1 434 » → « 1434 ».</summary>
    private static string? Compact(string? raw) => raw is null ? null : Spaces().Replace(raw, "");

    private static decimal? InRange(decimal? v, decimal min, decimal max) => v is { } x && x >= min && x <= max ? x : null;

    private static int? InRange(int? v, int min, int max) => v is { } x && x >= min && x <= max ? x : null;

    [GeneratedRegex(@"^\d{1,3}(?:[.,]\d{3})+$")]
    private static partial Regex ThousandsOnly();

    [GeneratedRegex(@"[\s  ]")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"\D")]
    private static partial Regex NonDigit();
}
