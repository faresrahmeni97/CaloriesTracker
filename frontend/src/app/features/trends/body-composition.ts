import { BodyComposition } from '../../core/api/models';
import { locale } from '../../core/i18n/i18n';

export type CompositionKey = keyof BodyComposition;

export interface CompositionField {
  key: CompositionKey;
  /** Libellé français (clé de traduction). */
  label: string;
  unit: string;
  decimals: number;
  /** Sens d'une bonne évolution ; « goal » : comme le poids (baisse si on vise une perte). */
  better: 'up' | 'down' | 'goal';
  color: string;
}

/** Mesures d'une balance impédancemètre, dans l'ordre du relevé Huawei Health. */
export const COMPOSITION_FIELDS: CompositionField[] = [
  { key: 'bmi', label: 'IMC', unit: '', decimals: 1, better: 'goal', color: '#bf5af2' },
  {
    key: 'bodyFatPct',
    label: 'Masse grasse',
    unit: '%',
    decimals: 1,
    better: 'down',
    color: '#ff6482',
  },
  {
    key: 'skeletalMuscleKg',
    label: 'Muscle squelettique',
    unit: 'kg',
    decimals: 1,
    better: 'up',
    color: '#30d158',
  },
  {
    key: 'visceralFat',
    label: 'Graisse viscérale',
    unit: 'niv.',
    decimals: 1,
    better: 'down',
    color: '#ff9f0a',
  },
  {
    key: 'basalMetabolismKcal',
    label: 'Métabolisme de base',
    unit: 'kcal/j',
    decimals: 0,
    better: 'up',
    color: '#ff7a45',
  },
  {
    key: 'bodyWaterPct',
    label: 'Eau corporelle',
    unit: '%',
    decimals: 1,
    better: 'up',
    color: '#64d2ff',
  },
  {
    key: 'boneMassKg',
    label: 'Masse osseuse',
    unit: 'kg',
    decimals: 2,
    better: 'up',
    color: '#e5e5ea',
  },
  { key: 'proteinPct', label: 'Protéines', unit: '%', decimals: 1, better: 'up', color: '#ffd60a' },
  {
    key: 'fatFreeMassKg',
    label: 'Masse non grasse',
    unit: 'kg',
    decimals: 1,
    better: 'up',
    color: '#7d7aff',
  },
  {
    key: 'heartRateBpm',
    label: 'Fréquence cardiaque',
    unit: 'bpm',
    decimals: 0,
    better: 'down',
    color: '#ff375f',
  },
];

export const hasComposition = (c: Partial<BodyComposition> | null | undefined): boolean =>
  !!c && COMPOSITION_FIELDS.some((f) => c[f.key] != null);

/** « 42,2 » en français, « 42.2 » en anglais, avec exactement `decimals` décimales. */
export function formatMeasure(v: number, decimals: number): string {
  return new Intl.NumberFormat(locale(), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(v);
}

/** Unité affichée après une valeur : « % » collé, les autres précédées d'une espace. */
export const unitSuffix = (unit: string, translate: (s: string) => string): string =>
  !unit ? '' : unit === '%' ? '%' : ' ' + translate(unit);

export type DeltaTone = 'ok' | 'bad' | 'none';

/**
 * Écart entre deux mesures, arrondi à `decimals` : « +0,3 kg », « −0,6 pt » ou « = ».
 * Vert s'il va dans le bon sens ; « goal » suit l'objectif de poids (baisse si on vise une perte).
 */
export function measureDelta(
  now: number,
  before: number,
  decimals: number,
  unit: string,
  better: CompositionField['better'],
  losing: boolean,
): { text: string; tone: DeltaTone; up: boolean } {
  const p = 10 ** decimals;
  const d = Math.round((now - before) * p) / p;
  if (d === 0) return { text: '=', tone: 'none', up: true };
  const upIsGood = better === 'up' || (better === 'goal' && !losing);
  return {
    text: `${d > 0 ? '+' : '−'}${formatMeasure(Math.abs(d), decimals)}${unit}`,
    tone: d > 0 === upIsGood ? 'ok' : 'bad',
    up: d > 0,
  };
}

/** Masse grasse en kg (poids × % de graisse), null sans mesure. */
export const fatMassKg = (l: { weightKg: number; bodyFatPct: number | null }): number | null =>
  l.bodyFatPct == null ? null : (l.weightKg * l.bodyFatPct) / 100;
