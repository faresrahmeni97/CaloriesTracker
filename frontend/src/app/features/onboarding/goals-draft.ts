import { Goals, UpsertGoals } from '../../core/api/models';
import { todayIso } from '../../core/util/dates';

export const DEFAULT_STEPS_GOAL = 10_000;

/** Brouillon d'objectifs éditable (onboarding et profil). */
export interface GoalsDraft {
  dailyCaloriesMax: number | null;
  activeCaloriesGoal: number | null;
  stepsGoal: number | null;
  maintenanceCalories: number | null;
  proteinMinG: number | null;
  fiberMinG: number | null;
  carbsMaxG: number | null;
  fatMaxG: number | null;
  initialWeightKg: number | null;
  targetWeightKg: number | null;
  heightCm: number | null;
  startDate: string;
}

export function draftFrom(g: Goals | null): GoalsDraft {
  return g
    ? { ...g }
    : {
        dailyCaloriesMax: 1500,
        activeCaloriesGoal: 500,
        stepsGoal: DEFAULT_STEPS_GOAL,
        maintenanceCalories: null,
        proteinMinG: null,
        fiberMinG: 30,
        carbsMaxG: null,
        fatMaxG: null,
        initialWeightKg: null,
        targetWeightKg: null,
        heightCm: null,
        startDate: todayIso(),
      };
}

const n = (v: number | null | undefined) => (v == null || (v as unknown) === '' || Number.isNaN(+v) ? null : +v);

export function toUpsert(d: GoalsDraft): UpsertGoals {
  return {
    dailyCaloriesMax: n(d.dailyCaloriesMax) ?? 0,
    activeCaloriesGoal: n(d.activeCaloriesGoal) ?? 0,
    stepsGoal: n(d.stepsGoal) ?? DEFAULT_STEPS_GOAL,
    maintenanceCalories: n(d.maintenanceCalories),
    proteinMinG: n(d.proteinMinG) ?? 0,
    fiberMinG: n(d.fiberMinG) ?? 0,
    carbsMaxG: n(d.carbsMaxG),
    fatMaxG: n(d.fatMaxG),
    initialWeightKg: n(d.initialWeightKg) ?? 0,
    targetWeightKg: n(d.targetWeightKg),
    heightCm: n(d.heightCm),
    startDate: d.startDate || null,
  };
}

/** ~1,8 g de protéines par kg (poids cible si connu) : repère courant en sèche. */
export const suggestProtein = (d: GoalsDraft) => {
  const w = n(d.targetWeightKg) ?? n(d.initialWeightKg);
  return w ? Math.round((w * 1.8) / 5) * 5 : null;
};

/** Ordre de grandeur sédentaire (≈ 24 kcal/kg × 1,2 hors sport, arrondi à 50). */
export const suggestMaintenance = (d: GoalsDraft) => {
  const w = n(d.initialWeightKg);
  return w ? Math.round((w * 24 * 1.2 * 0.85) / 50) * 50 : null;
};
