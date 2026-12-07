/**
 * Lit le résumé de journée tel que Claude le renvoie (tableau markdown `| a | b |`
 * ou tableau copié depuis la page, séparé par tabulations) et en extrait les totaux.
 */

export type MealRowKind = 'header' | 'section' | 'item' | 'subtotal' | 'total';

export interface MealRow {
  kind: MealRowKind;
  cells: string[];
}

export type MealBlock = { type: 'table'; columns: string[]; rows: MealRow[] } | { type: 'text'; text: string };

export interface ParsedTotals {
  caloriesEaten?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number;
  caloriesBurned?: number;
  steps?: number;
}

const SEPARATOR = /^\s*\|?\s*:?-{2,}/;

function splitCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (trimmed.includes('|')) {
    return trimmed
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map(c => c.trim().replace(/\*\*/g, ''));
  }
  if (line.includes('\t')) return line.split('\t').map(c => c.trim().replace(/\*\*/g, ''));
  return null;
}

/** "1 869" → 1869, "0,3" → 0.3, "~9" → 9 */
export function parseNumber(raw: string | undefined): number | undefined {
  if (raw == null) return undefined;
  const cleaned = raw.replace(/[\s  ~≈]/g, '').replace(',', '.');
  const m = cleaned.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

function columnIndex(header: string[]) {
  const find = (re: RegExp) => header.findIndex(h => re.test(h));
  return {
    kcal: find(/kcal|calor/i),
    protein: find(/prot/i),
    carbs: find(/gluc|carb/i),
    fat: find(/lip|fat|gras/i),
    fiber: find(/fib/i),
  };
}

function classify(cells: string[], isHeader: boolean): MealRowKind {
  if (isHeader) return 'header';
  const first = cells[0] ?? '';
  if (/(?:sous|sub)[-\s]?total/i.test(first)) return 'subtotal';
  if (/^total/i.test(first)) return 'total';
  if (cells.slice(1).every(c => !c)) return 'section';
  return 'item';
}

export function parseDescription(text: string | null | undefined): MealBlock[] {
  if (!text) return [];
  const blocks: MealBlock[] = [];
  let table: { type: 'table'; columns: string[]; rows: MealRow[] } | null = null;
  let buffer: string[] = [];

  const flushText = () => {
    const t = buffer.join('\n').trim();
    if (t) blocks.push({ type: 'text', text: t });
    buffer = [];
  };

  for (const line of text.split(/\r?\n/)) {
    if (SEPARATOR.test(line) && table) continue;
    const cells = splitCells(line);
    if (!cells) {
      if (table) {
        blocks.push(table);
        table = null;
      }
      buffer.push(line);
      continue;
    }

    if (!table) {
      flushText();
      const looksLikeHeader = cells.some(c => /kcal|calor/i.test(c)) && cells.some(c => /prot/i.test(c));
      table = { type: 'table', columns: looksLikeHeader ? cells : [], rows: [] };
      if (looksLikeHeader) continue;
    }
    table.rows.push({ kind: classify(cells, false), cells });
  }

  if (table) blocks.push(table);
  flushText();
  return blocks;
}

export function extractTotals(text: string | null | undefined): ParsedTotals {
  const result: ParsedTotals = {};
  if (!text) return result;

  const tables = parseDescription(text).filter((b): b is Extract<MealBlock, { type: 'table' }> => b.type === 'table');
  for (const t of tables) {
    const idx = columnIndex(t.columns.length ? t.columns : ['Aliment', 'kcal', 'Prot', 'Gluc', 'Lip']);
    const totals = t.rows.filter(r => r.kind === 'total');
    const pick = (row: MealRow, i: number) => (i >= 0 ? parseNumber(row.cells[i]) : undefined);

    const row = totals.find(r => /journ|jour|day/i.test(r.cells[0])) ?? totals[totals.length - 1];
    if (row) {
      result.caloriesEaten = pick(row, idx.kcal);
      result.proteinG = pick(row, idx.protein);
      result.carbsG = pick(row, idx.carbs);
      result.fatG = pick(row, idx.fat);
      if (idx.fiber >= 0) result.fiberG = pick(row, idx.fiber);
    } else {
      // Pas de ligne "Total" : on additionne les aliments.
      const items = t.rows.filter(r => r.kind === 'item');
      const sum = (i: number) =>
        i < 0 ? undefined : Math.round(items.reduce((s, r) => s + (parseNumber(r.cells[i]) ?? 0), 0) * 10) / 10;
      result.caloriesEaten = sum(idx.kcal);
      result.proteinG = sum(idx.protein);
      result.carbsG = sum(idx.carbs);
      result.fatG = sum(idx.fat);
      if (idx.fiber >= 0) result.fiberG = sum(idx.fiber);
    }
    if (result.caloriesEaten != null) break;
  }

  if (result.fiberG == null) {
    const fiber =
      text.match(/fib(?:re|er)s?[^\n]*?[~≈]\s*(\d+(?:[.,]\d+)?)/i) ?? text.match(/fib(?:re|er)s?[^\n]*?(\d+(?:[.,]\d+)?)\s*\/\s*\d+/i);
    if (fiber) result.fiberG = parseNumber(fiber[1]);
  }

  const burned = text.match(/(\d[\d\s  ]*)\s*(?:active\s+)?kcal\s+(?:actives?\s+)?(?:br[uû]l[ée]+s?|burn(?:ed|t))/i);
  if (burned) result.caloriesBurned = parseNumber(burned[1]);

  // « 12 345 pas », « 8.500 steps » : séparateurs de milliers ignorés, sur une seule ligne.
  const steps = text.match(/(\d(?:[0-9   .,]*\d)?)[   ]*(?:pas|steps)\b/i);
  if (steps) result.steps = Number(steps[1].replace(/\D/g, ''));

  return result;
}
