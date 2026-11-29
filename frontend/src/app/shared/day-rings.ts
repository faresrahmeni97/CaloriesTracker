import { DailyEntry, Goals } from '../core/api/models';
import { Ring } from './activity-rings';

/** Les trois anneaux du jour : calories (plafond), protéines (minimum), fibres (minimum). */
export function dayRings(entry: DailyEntry | null | undefined, goals: Goals | null): Ring[] {
  return [
    {
      key: 'kcal',
      label: 'Calories',
      value: entry?.caloriesEaten ?? 0,
      goal: goals?.dailyCaloriesMax ?? 1,
      color: '#fa114f',
      colorEnd: '#ff4f7e',
    },
    {
      key: 'prot',
      label: 'Protéines',
      value: entry?.proteinG ?? 0,
      goal: goals?.proteinMinG || 1,
      color: '#5fb000',
      colorEnd: '#a6ff00',
    },
    {
      key: 'fib',
      label: 'Fibres',
      value: entry?.fiberG ?? 0,
      goal: goals?.fiberMinG || 1,
      color: '#0a9fd0',
      colorEnd: '#3fd0ff',
    },
  ];
}
