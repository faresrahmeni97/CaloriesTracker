import { BodyComposition } from '../../core/api/models';

export type CompositionKey = keyof BodyComposition;

export interface CompositionField {
  key: CompositionKey;
  /** Libellé français (clé de traduction). */
  label: string;
  unit: string;
  decimals: number;
}

/** Mesures d'une balance impédancemètre, dans l'ordre du relevé Huawei Health. */
export const COMPOSITION_FIELDS: CompositionField[] = [
  { key: 'bmi', label: 'IMC', unit: '', decimals: 1 },
  { key: 'bodyFatPct', label: 'Masse grasse', unit: '%', decimals: 1 },
  { key: 'skeletalMuscleKg', label: 'Muscle squelettique', unit: 'kg', decimals: 1 },
  { key: 'visceralFat', label: 'Graisse viscérale', unit: 'niv.', decimals: 1 },
  { key: 'basalMetabolismKcal', label: 'Métabolisme de base', unit: 'kcal/j', decimals: 0 },
  { key: 'bodyWaterPct', label: 'Eau corporelle', unit: '%', decimals: 1 },
  { key: 'boneMassKg', label: 'Masse osseuse', unit: 'kg', decimals: 2 },
  { key: 'proteinPct', label: 'Protéines', unit: '%', decimals: 1 },
  { key: 'fatFreeMassKg', label: 'Masse non grasse', unit: 'kg', decimals: 1 },
  { key: 'heartRateBpm', label: 'Fréquence cardiaque', unit: 'bpm', decimals: 0 },
];

export const hasComposition = (c: Partial<BodyComposition> | null | undefined): boolean =>
  !!c && COMPOSITION_FIELDS.some(f => c[f.key] != null);
