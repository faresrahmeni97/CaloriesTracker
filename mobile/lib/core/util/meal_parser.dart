/// Lit le résumé de journée tel que Claude le renvoie (tableau markdown `| a | b |`
/// ou tableau copié depuis la page, séparé par tabulations) et en extrait les totaux.

enum MealRowKind { header, section, item, subtotal, total }

class MealRow {
  MealRow(this.kind, this.cells);
  final MealRowKind kind;
  final List<String> cells;
}

sealed class MealBlock {}

class MealTableBlock extends MealBlock {
  MealTableBlock(this.columns, this.rows);
  final List<String> columns;
  final List<MealRow> rows;
}

class MealTextBlock extends MealBlock {
  MealTextBlock(this.text);
  final String text;
}

class ParsedTotals {
  double? caloriesEaten, proteinG, carbsG, fatG, fiberG, caloriesBurned;
  int? steps;
}

final _separator = RegExp(r'^\s*\|?\s*:?-{2,}');

List<String>? _splitCells(String line) {
  final trimmed = line.trim();
  if (trimmed.isEmpty) return null;
  if (trimmed.contains('|')) {
    return trimmed
        .replaceFirst(RegExp(r'^\|'), '')
        .replaceFirst(RegExp(r'\|$'), '')
        .split('|')
        .map((c) => c.trim().replaceAll('**', ''))
        .toList();
  }
  if (line.contains('\t')) return line.split('\t').map((c) => c.trim().replaceAll('**', '')).toList();
  return null;
}

/// "1 869" → 1869, "0,3" → 0.3, "~9" → 9
double? parseNumber(String? raw) {
  if (raw == null) return null;
  final cleaned = raw.replaceAll(RegExp(r'[\s  ~≈]'), '').replaceAll(',', '.');
  final m = RegExp(r'-?\d+(\.\d+)?').firstMatch(cleaned);
  return m == null ? null : double.parse(m.group(0)!);
}

({int kcal, int protein, int carbs, int fat, int fiber}) _columnIndex(List<String> header) {
  int find(RegExp re) => header.indexWhere(re.hasMatch);
  return (
    kcal: find(RegExp(r'kcal|calor', caseSensitive: false)),
    protein: find(RegExp(r'prot', caseSensitive: false)),
    carbs: find(RegExp(r'gluc|carb', caseSensitive: false)),
    fat: find(RegExp(r'lip|fat|gras', caseSensitive: false)),
    fiber: find(RegExp(r'fib', caseSensitive: false)),
  );
}

MealRowKind _classify(List<String> cells) {
  final first = cells.isNotEmpty ? cells[0] : '';
  if (RegExp(r'(?:sous|sub)[-\s]?total', caseSensitive: false).hasMatch(first)) return MealRowKind.subtotal;
  if (RegExp(r'^total', caseSensitive: false).hasMatch(first)) return MealRowKind.total;
  if (cells.skip(1).every((c) => c.isEmpty)) return MealRowKind.section;
  return MealRowKind.item;
}

List<MealBlock> parseDescription(String? text) {
  if (text == null || text.isEmpty) return [];
  final blocks = <MealBlock>[];
  MealTableBlock? table;
  var buffer = <String>[];

  void flushText() {
    final t = buffer.join('\n').trim();
    if (t.isNotEmpty) blocks.add(MealTextBlock(t));
    buffer = [];
  }

  for (final line in text.split(RegExp(r'\r?\n'))) {
    if (_separator.hasMatch(line) && table != null) continue;
    final cells = _splitCells(line);
    if (cells == null) {
      if (table != null) {
        blocks.add(table);
        table = null;
      }
      buffer.add(line);
      continue;
    }

    if (table == null) {
      flushText();
      final looksLikeHeader = cells.any((c) => RegExp(r'kcal|calor', caseSensitive: false).hasMatch(c)) &&
          cells.any((c) => RegExp(r'prot', caseSensitive: false).hasMatch(c));
      table = MealTableBlock(looksLikeHeader ? cells : [], []);
      if (looksLikeHeader) continue;
    }
    table.rows.add(MealRow(_classify(cells), cells));
  }

  if (table != null) blocks.add(table);
  flushText();
  return blocks;
}

ParsedTotals extractTotals(String? text) {
  final result = ParsedTotals();
  if (text == null || text.isEmpty) return result;

  final tables = parseDescription(text).whereType<MealTableBlock>();
  for (final t in tables) {
    final idx = _columnIndex(t.columns.isNotEmpty ? t.columns : ['Aliment', 'kcal', 'Prot', 'Gluc', 'Lip']);
    final totals = t.rows.where((r) => r.kind == MealRowKind.total).toList();
    double? pick(MealRow row, int i) => i >= 0 && i < row.cells.length ? parseNumber(row.cells[i]) : null;

    MealRow? row;
    if (totals.isNotEmpty) {
      row = totals.firstWhere(
        (r) => RegExp(r'journ|jour|day', caseSensitive: false).hasMatch(r.cells[0]),
        orElse: () => totals.last,
      );
    }
    if (row != null) {
      result.caloriesEaten = pick(row, idx.kcal);
      result.proteinG = pick(row, idx.protein);
      result.carbsG = pick(row, idx.carbs);
      result.fatG = pick(row, idx.fat);
      if (idx.fiber >= 0) result.fiberG = pick(row, idx.fiber);
    } else {
      // Pas de ligne "Total" : on additionne les aliments.
      final items = t.rows.where((r) => r.kind == MealRowKind.item).toList();
      double? sum(int i) => i < 0
          ? null
          : (items.fold<double>(0, (s, r) => s + (i < r.cells.length ? parseNumber(r.cells[i]) ?? 0 : 0)) * 10)
                  .round() /
              10;
      result.caloriesEaten = sum(idx.kcal);
      result.proteinG = sum(idx.protein);
      result.carbsG = sum(idx.carbs);
      result.fatG = sum(idx.fat);
      if (idx.fiber >= 0) result.fiberG = sum(idx.fiber);
    }
    if (result.caloriesEaten != null) break;
  }

  if (result.fiberG == null) {
    final fiber = RegExp(r'fib(?:re|er)s?[^\n]*?[~≈]\s*(\d+(?:[.,]\d+)?)', caseSensitive: false).firstMatch(text) ??
        RegExp(r'fib(?:re|er)s?[^\n]*?(\d+(?:[.,]\d+)?)\s*/\s*\d+', caseSensitive: false).firstMatch(text);
    if (fiber != null) result.fiberG = parseNumber(fiber.group(1));
  }

  final burned = RegExp(r'(\d[\d\s  ]*)\s*(?:active\s+)?kcal\s+(?:actives?\s+)?(?:br[uû]l[ée]+s?|burn(?:ed|t))', caseSensitive: false)
      .firstMatch(text);
  if (burned != null) result.caloriesBurned = parseNumber(burned.group(1));

  // « 12 345 pas », « 8.500 steps » : séparateurs de milliers ignorés, sur une seule ligne.
  final steps = RegExp(r'(\d(?:[0-9   .,]*\d)?)[   ]*(?:pas|steps)\b', caseSensitive: false)
      .firstMatch(text);
  if (steps != null) {
    final digits = steps.group(1)!.replaceAll(RegExp(r'\D'), '');
    if (digits.isNotEmpty) result.steps = int.parse(digits);
  }

  return result;
}
