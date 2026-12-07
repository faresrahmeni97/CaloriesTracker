using System.Globalization;
using System.Text.RegularExpressions;
using CaloriesTracker.Application.Dtos.Entries;

namespace CaloriesTracker.Application.Parsing;

/// <summary>
/// Lit le résumé de journée tel que Claude le renvoie (tableau markdown `| a | b |` ou tableau
/// copié depuis la page, séparé par tabulations) et en extrait les totaux.
/// Port de frontend/src/app/core/util/meal-parser.ts : les deux doivent rester alignés.
/// </summary>
public static partial class MealTextParser
{
    private enum RowKind { Section, Item, Subtotal, Total }

    private sealed record Row(RowKind Kind, string[] Cells);

    private sealed class Table
    {
        public string[] Columns { get; init; } = [];
        public List<Row> Rows { get; } = [];
    }

    private sealed record ColumnIndex(int Kcal, int Protein, int Carbs, int Fat, int Fiber);

    private static readonly string[] DefaultColumns = ["Aliment", "kcal", "Prot", "Gluc", "Lip"];

    [GeneratedRegex(@"^\s*\|?\s*:?-{2,}")]
    private static partial Regex Separator();

    [GeneratedRegex(@"kcal|calor", RegexOptions.IgnoreCase)]
    private static partial Regex KcalHeader();

    [GeneratedRegex(@"prot", RegexOptions.IgnoreCase)]
    private static partial Regex ProteinHeader();

    [GeneratedRegex(@"gluc|carb", RegexOptions.IgnoreCase)]
    private static partial Regex CarbsHeader();

    [GeneratedRegex(@"lip|fat|gras", RegexOptions.IgnoreCase)]
    private static partial Regex FatHeader();

    [GeneratedRegex(@"fib", RegexOptions.IgnoreCase)]
    private static partial Regex FiberHeader();

    [GeneratedRegex(@"(?:sous|sub)[-\s]?total", RegexOptions.IgnoreCase)]
    private static partial Regex SubtotalLabel();

    [GeneratedRegex(@"^total", RegexOptions.IgnoreCase)]
    private static partial Regex TotalLabel();

    [GeneratedRegex(@"journ|jour|day", RegexOptions.IgnoreCase)]
    private static partial Regex DayTotalLabel();

    [GeneratedRegex(@"-?\d+(\.\d+)?")]
    private static partial Regex Number();

    [GeneratedRegex(@"[\s  ~≈]")]
    private static partial Regex NumberNoise();

    [GeneratedRegex(@"fib(?:re|er)s?[^\n]*?[~≈]\s*(\d+(?:[.,]\d+)?)", RegexOptions.IgnoreCase)]
    private static partial Regex FiberApprox();

    [GeneratedRegex(@"fib(?:re|er)s?[^\n]*?(\d+(?:[.,]\d+)?)\s*/\s*\d+", RegexOptions.IgnoreCase)]
    private static partial Regex FiberRatio();

    [GeneratedRegex(@"(\d[\d\s  ]*)\s*(?:active\s+)?kcal\s+(?:actives?\s+)?(?:br[uû]l[ée]+s?|burn(?:ed|t))", RegexOptions.IgnoreCase)]
    private static partial Regex BurnedCalories();

    /// <summary>« 12 345 pas », « 8.500 steps » : séparateurs de milliers ignorés, sur une seule ligne.</summary>
    [GeneratedRegex(@"(\d(?:[0-9   .,]*\d)?)[   ]*(?:pas|steps)\b", RegexOptions.IgnoreCase)]
    private static partial Regex StepsCount();

    [GeneratedRegex(@"\D")]
    private static partial Regex NonDigit();

    public static ParsedMealTotals Extract(string? text)
    {
        decimal? kcal = null, protein = null, carbs = null, fat = null, fiber = null, burned = null;
        if (string.IsNullOrWhiteSpace(text))
            return new ParsedMealTotals(null, null, null, null, null, null);

        foreach (var table in ReadTables(text))
        {
            var idx = IndexColumns(table.Columns.Length > 0 ? table.Columns : DefaultColumns);
            var totals = table.Rows.Where(r => r.Kind == RowKind.Total).ToList();
            var row = totals.FirstOrDefault(r => DayTotalLabel().IsMatch(r.Cells[0])) ?? totals.LastOrDefault();

            if (row is not null)
            {
                kcal = Pick(row, idx.Kcal);
                protein = Pick(row, idx.Protein);
                carbs = Pick(row, idx.Carbs);
                fat = Pick(row, idx.Fat);
                if (idx.Fiber >= 0) fiber = Pick(row, idx.Fiber);
            }
            else
            {
                // Pas de ligne "Total" : on additionne les aliments.
                var items = table.Rows.Where(r => r.Kind == RowKind.Item).ToList();
                decimal? Sum(int i) => i < 0
                    ? null
                    : Math.Round(items.Sum(r => ParseNumber(r.Cells.ElementAtOrDefault(i)) ?? 0m), 1);

                kcal = Sum(idx.Kcal);
                protein = Sum(idx.Protein);
                carbs = Sum(idx.Carbs);
                fat = Sum(idx.Fat);
                if (idx.Fiber >= 0) fiber = Sum(idx.Fiber);
            }

            if (kcal is not null) break;
        }

        if (fiber is null)
        {
            var match = FiberApprox().Match(text);
            if (!match.Success) match = FiberRatio().Match(text);
            if (match.Success) fiber = ParseNumber(match.Groups[1].Value);
        }

        var burnedMatch = BurnedCalories().Match(text);
        if (burnedMatch.Success) burned = ParseNumber(burnedMatch.Groups[1].Value);

        var stepsMatch = StepsCount().Match(text);
        int? steps = stepsMatch.Success && int.TryParse(NonDigit().Replace(stepsMatch.Groups[1].Value, ""), CultureInfo.InvariantCulture, out var s)
            ? s
            : null;

        return new ParsedMealTotals(ToInt(kcal), protein, carbs, fat, fiber, ToInt(burned), steps);
    }

    /// <summary>"1 869" → 1869, "0,3" → 0.3, "~9" → 9.</summary>
    internal static decimal? ParseNumber(string? raw)
    {
        if (raw is null) return null;
        var cleaned = NumberNoise().Replace(raw, "").Replace(',', '.');
        var match = Number().Match(cleaned);
        return match.Success ? decimal.Parse(match.Value, CultureInfo.InvariantCulture) : null;
    }

    private static int? ToInt(decimal? value) =>
        value is null ? null : (int)Math.Round(value.Value, MidpointRounding.AwayFromZero);

    private static decimal? Pick(Row row, int index) =>
        index >= 0 ? ParseNumber(row.Cells.ElementAtOrDefault(index)) : null;

    private static ColumnIndex IndexColumns(string[] header)
    {
        int Find(Regex re) => Array.FindIndex(header, re.IsMatch);
        return new ColumnIndex(Find(KcalHeader()), Find(ProteinHeader()), Find(CarbsHeader()), Find(FatHeader()), Find(FiberHeader()));
    }

    private static string[]? SplitCells(string line)
    {
        var trimmed = line.Trim();
        if (trimmed.Length == 0) return null;

        if (trimmed.Contains('|'))
        {
            if (trimmed.StartsWith('|')) trimmed = trimmed[1..];
            if (trimmed.EndsWith('|')) trimmed = trimmed[..^1];
            return trimmed.Split('|').Select(Clean).ToArray();
        }

        return line.Contains('\t') ? line.Split('\t').Select(Clean).ToArray() : null;
    }

    private static string Clean(string cell) => cell.Trim().Replace("**", "");

    private static RowKind Classify(string[] cells)
    {
        var first = cells[0];
        if (SubtotalLabel().IsMatch(first)) return RowKind.Subtotal;
        if (TotalLabel().IsMatch(first)) return RowKind.Total;
        return cells.Skip(1).All(c => c.Length == 0) ? RowKind.Section : RowKind.Item;
    }

    private static List<Table> ReadTables(string text)
    {
        var tables = new List<Table>();
        Table? table = null;

        foreach (var line in text.Split('\n').Select(l => l.TrimEnd('\r')))
        {
            if (table is not null && Separator().IsMatch(line)) continue;

            var cells = SplitCells(line);
            if (cells is null)
            {
                if (table is not null)
                {
                    tables.Add(table);
                    table = null;
                }
                continue;
            }

            if (table is null)
            {
                var looksLikeHeader = cells.Any(c => KcalHeader().IsMatch(c)) && cells.Any(c => ProteinHeader().IsMatch(c));
                table = new Table { Columns = looksLikeHeader ? cells : [] };
                if (looksLikeHeader) continue;
            }

            table.Rows.Add(new Row(Classify(cells), cells));
        }

        if (table is not null) tables.Add(table);
        return tables;
    }
}
