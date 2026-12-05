import { DailyEntry, Goals } from '../core/api/models';

/** Les cinq objectifs du jour, chacun avec son anneau. */
export type GoalKey = 'kcal' | 'prot' | 'fib' | 'burn' | 'steps';

/** Couleurs d'un anneau pour l'animation : trait, halo, et blanc chaud de la tête. */
export interface FxColors {
  color: string;
  glow: string;
  hot: string;
}

/** Ordre des anneaux, de l'extérieur vers l'intérieur : les trois anneaux du Résumé, puis l'activité. */
export const GOAL_ORDER: GoalKey[] = ['kcal', 'prot', 'fib', 'burn', 'steps'];

export const GOAL_LABEL: Record<GoalKey, string> = {
  kcal: 'Calories',
  prot: 'Protéines',
  fib: 'Fibres',
  burn: 'Calories actives',
  steps: 'Pas',
};

/** Couleurs de chaque anneau, plus vives que la palette des graphiques : c'est de la lumière. */
export const CLASSIC: Record<GoalKey, FxColors> = {
  kcal: { color: '#ff2a68', glow: '#ff0a4f', hot: '#ffd6e3' },
  prot: { color: '#b8ff1f', glow: '#7ddc00', hot: '#f3ffd0' },
  fib: { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
  burn: { color: '#ff9f0a', glow: '#e87a00', hot: '#ffe6bf' },
  steps: { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
};

/** Objectifs du jour atteints, avec les mêmes règles que les trophées côté API. */
export function closedGoals(e: DailyEntry | null | undefined, g: Goals | null): GoalKey[] {
  if (!e || !g) return [];
  const met: Record<GoalKey, boolean> = {
    kcal: e.caloriesEaten > 0 && e.caloriesEaten <= g.dailyCaloriesMax,
    prot: g.proteinMinG > 0 && e.proteinG >= g.proteinMinG,
    fib: g.fiberMinG > 0 && e.fiberG >= g.fiberMinG,
    burn: g.activeCaloriesGoal > 0 && e.caloriesBurned >= g.activeCaloriesGoal,
    steps: (e.steps ?? 0) >= g.stepsGoal,
  };
  return GOAL_ORDER.filter(k => met[k]);
}

/** Animation rare d'un défi : sa propre matière, et un anneau par jour (semaines) ou par objectif. */
export interface ChallengeFx {
  name: string;
  rarity: string;
  /** 1 = rare … 4 = mythique. */
  tier: number;
  /** Fond de la pastille de rareté ; dark = texte sombre sur fond clair. */
  chip: string;
  dark?: boolean;
  /** Couleurs réparties de l'anneau extérieur à l'anneau intérieur. */
  stops: FxColors[];
  count: number;
  prism?: boolean;
  nova?: boolean;
  fire?: boolean;
  /** Pluie de paillettes après le flash : 1 (fine) à 4 (déluge d'étoiles). */
  glitter?: number;
  /** Les couleurs ondulent comme une aurore boréale. */
  aurora?: boolean;
  /** Nombre d'ondes de choc au flash (1 par défaut, 3 pour une supernova). */
  waves?: number;
  /** Comètes qui foncent autour de chaque anneau avant le flash (records de pas en un jour). */
  comets?: number;
}

const FIRE: FxColors[] = [
  { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
  { color: '#ff7a1a', glow: '#ff4d00', hot: '#ffe0bf' },
  { color: '#ff3b30', glow: '#d70015', hot: '#ffd1cc' },
];
const GOLD: FxColors[] = [
  { color: '#ffc935', glow: '#ff9d00', hot: '#fff4d1' },
  { color: '#ffe27a', glow: '#ffbf1f', hot: '#fffbe8' },
  { color: '#f2a93b', glow: '#e07b00', hot: '#ffe9c4' },
];

/** Défis (trophées de la famille « Défis » et flammes) qui ont droit à une animation rare. */
export const CHALLENGE_FX: Record<string, ChallengeFx> = {
  'burn-200': { name: 'Feu', rarity: 'Rare', tier: 1, chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE, count: 2, fire: true },
  'burn-300': { name: 'Feu', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE, count: 3, fire: true },
  'burn-400': { name: 'Feu', rarity: 'Légendaire', tier: 3, chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE, count: 4, fire: true },
  'full-day': { name: 'Or', rarity: 'Rare', tier: 1, chip: 'linear-gradient(90deg, #c98a00, #ffe9a3, #e0a000)', dark: true, stops: GOLD, count: 5 },
  'week-under-max': {
    name: 'Améthyste', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #8a4dff, #d9a3ff)', count: 7,
    stops: [
      { color: '#e59cff', glow: '#c04dff', hot: '#fde6ff' },
      { color: '#c86bff', glow: '#9b3dff', hot: '#f3dcff' },
      { color: '#8f6bff', glow: '#5a3dff', hot: '#e6dcff' },
    ],
  },
  'week-protein': {
    name: 'Émeraude', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #00a86b, #b8ff6b)', dark: true, count: 7,
    stops: [
      { color: '#d4ff4f', glow: '#8ad400', hot: '#f6ffd6' },
      { color: '#3dff9e', glow: '#00c46a', hot: '#d6ffe9' },
      { color: '#00d68f', glow: '#008f5d', hot: '#ccffeb' },
    ],
  },
  'week-fiber': {
    name: 'Saphir', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #0a5cff, #6bd5ff)', count: 7,
    stops: [
      { color: '#7fe3ff', glow: '#1fb4ff', hot: '#e0f8ff' },
      { color: '#3d8bff', glow: '#0a5cff', hot: '#d9e7ff' },
      { color: '#5c5cff', glow: '#2e2ee6', hot: '#e0e0ff' },
    ],
  },
  'week-burn': {
    name: 'Rubis', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #b3002d, #ff5c8a)', count: 7, fire: true,
    stops: [
      { color: '#ff6b8a', glow: '#ff1f4f', hot: '#ffe0e8' },
      { color: '#ff2d55', glow: '#d70032', hot: '#ffd1dc' },
      { color: '#c4002b', glow: '#8f001f', hot: '#ffc2cf' },
    ],
  },
  'week-steps': {
    name: 'Jade', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #00a094, #7dffe6)', dark: true, count: 7,
    stops: [
      { color: '#7dffe6', glow: '#1fd1c0', hot: '#e0fffa' },
      { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
      { color: '#00a3b5', glow: '#007a8a', hot: '#c7f6ff' },
    ],
  },
  'perfect-week': {
    name: 'Prisme', rarity: 'Légendaire', tier: 3, chip: 'linear-gradient(90deg, #ff2a68, #ffcc00, #6bff3a, #2ee8ff, #8a4dff, #ff2a68)',
    dark: true, count: 7, prism: true,
    stops: [
      { color: '#ff2a68', glow: '#ff2a68', hot: '#ffffff' },
      { color: '#6bff3a', glow: '#6bff3a', hot: '#ffffff' },
      { color: '#2ee8ff', glow: '#2ee8ff', hot: '#ffffff' },
    ],
  },
  'full-week': {
    name: 'Supernova', rarity: 'Mythique', tier: 4, chip: 'linear-gradient(90deg, #ffffff, #ffc2e6, #a8d8ff, #ffffff)',
    dark: true, count: 7, nova: true,
    stops: [
      { color: '#fff1e0', glow: '#ff7ac8', hot: '#ffffff' },
      { color: '#ffe6f6', glow: '#b48cff', hot: '#ffffff' },
      { color: '#e3f3ff', glow: '#4dc3ff', hot: '#ffffff' },
    ],
  },
  // Records de pas en une journée : des comètes foncent autour des anneaux, de plus en plus nombreuses.
  'steps-15k': {
    name: 'Foulée', rarity: 'Rare', tier: 1, chip: 'linear-gradient(90deg, #00b3a6, #ffe27a)', dark: true, count: 3, comets: 1,
    stops: [
      { color: '#ffe27a', glow: '#ffbf1f', hot: '#fffbe8' },
      { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
    ],
  },
  'steps-20k': {
    name: 'Sprint', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #ff9f0a, #ffe27a, #1ff2df)', dark: true, count: 4,
    comets: 2, glitter: 1,
    stops: [
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
      { color: '#7dffe6', glow: '#1fd1c0', hot: '#e0fffa' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
    ],
  },
  'steps-30k': {
    name: 'Ultra', rarity: 'Légendaire', tier: 3, chip: 'linear-gradient(90deg, #ff3b30, #ffd23f, #1ff2df, #7fe3ff)', dark: true, count: 5,
    comets: 3, glitter: 2, waves: 2,
    stops: [
      { color: '#ff7a1a', glow: '#ff4d00', hot: '#ffe0bf' },
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
      { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
    ],
  },
  // Semaines de pas en moyenne : chaque palier est plus rare, plus étincelant, plus spectaculaire.
  'steps-avg-10k': {
    name: 'Lagon', rarity: 'Rare', tier: 1, chip: 'linear-gradient(90deg, #00a094, #7dffe6)', dark: true, count: 7, glitter: 1,
    stops: [
      { color: '#7dffe6', glow: '#1fd1c0', hot: '#e0fffa' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
      { color: '#1fb4ff', glow: '#0a84ff', hot: '#d9efff' },
    ],
  },
  'steps-avg-12k': {
    name: 'Aurore boréale', rarity: 'Épique', tier: 2, chip: 'linear-gradient(90deg, #00c46a, #2ee8ff, #b48cff)', dark: true, count: 7,
    glitter: 2, aurora: true,
    stops: [
      { color: '#6bffb8', glow: '#00c46a', hot: '#e0fff0' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
      { color: '#b48cff', glow: '#7a3dff', hot: '#efe6ff' },
    ],
  },
  'steps-avg-15k': {
    name: 'Comète', rarity: 'Légendaire', tier: 3, chip: 'linear-gradient(90deg, #3d8bff, #7fe3ff, #ffe27a)', dark: true, count: 7,
    glitter: 3, aurora: true, waves: 2,
    stops: [
      { color: '#ffffff', glow: '#7fe3ff', hot: '#ffffff' },
      { color: '#7fe3ff', glow: '#3d8bff', hot: '#e0f0ff' },
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
    ],
  },
  'steps-avg-20k': {
    name: 'Constellation', rarity: 'Mythique', tier: 4, chip: 'linear-gradient(90deg, #1ff2df, #8a4dff, #ffe27a, #1ff2df)', dark: true,
    count: 7, nova: true, glitter: 4, aurora: true, waves: 3,
    stops: [
      { color: '#ffffff', glow: '#1ff2df', hot: '#ffffff' },
      { color: '#e6dcff', glow: '#8a4dff', hot: '#ffffff' },
      { color: '#ffe9a3', glow: '#ffbf1f', hot: '#ffffff' },
    ],
  },
};

/** Les anneaux d'un défi : ses couleurs fondues de l'extérieur vers l'intérieur. */
export function challengeRings(fx: ChallengeFx): FxColors[] {
  return Array.from({ length: fx.count }, (_, i) => {
    const pos = fx.count === 1 ? 0 : (i / (fx.count - 1)) * (fx.stops.length - 1);
    const a = fx.stops[Math.floor(pos)];
    const b = fx.stops[Math.min(fx.stops.length - 1, Math.floor(pos) + 1)];
    const t = pos - Math.floor(pos);
    return { color: mix(a.color, b.color, t), glow: mix(a.glow, b.glow, t), hot: mix(a.hot, b.hot, t) };
  });
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}
