import { DailyEntry, Goals } from '../core/api/models';
import { FxColors, VfxSpec, VfxStyle } from './vfx';

export type { FxColors } from './vfx';

/** Les cinq objectifs du jour, chacun avec son anneau. */
export type GoalKey = 'kcal' | 'prot' | 'fib' | 'burn' | 'steps';

/** Ordre des anneaux, de l'extérieur vers l'intérieur : les trois anneaux du Résumé, puis l'activité. */
export const GOAL_ORDER: GoalKey[] = ['kcal', 'prot', 'fib', 'burn', 'steps'];

export const GOAL_LABEL: Record<GoalKey, string> = {
  kcal: 'Calories',
  prot: 'Protéines',
  fib: 'Fibres',
  burn: 'Calories actives',
  steps: 'Pas',
};

/** Anneau des pas du Résumé : la couleur des pas vers le bleu ciel. */
export const STEPS_SKY = { color: '#00c7be', end: '#64d2ff' };

/** Couleurs de chaque anneau, plus vives que la palette des graphiques : c'est de la lumière. */
export const CLASSIC: Record<GoalKey, FxColors> = {
  kcal: { color: '#ff2a68', glow: '#ff0a4f', hot: '#ffd6e3' },
  prot: { color: '#b8ff1f', glow: '#7ddc00', hot: '#f3ffd0' },
  fib: { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
  burn: { color: '#ff9f0a', glow: '#e87a00', hot: '#ffe6bf' },
  // Pas : du turquoise au bleu ciel, comme l'anneau du Résumé.
  steps: { color: '#64d2ff', glow: '#00c7be', hot: '#e6f9ff' },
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

/**
 * Animation rare d'un défi : son effet (voir vfx/index.ts), ses couleurs et sa rareté.
 * Chaque famille a son effet : les flammes brûlent, les semaines fument, la Journée complète est une
 * étoile à cinq branches, la Semaine parfaite éclate en bulles prismatiques, la Semaine complète en supernova.
 */
export interface ChallengeFx {
  name: string;
  rarity: string;
  /** 1 = rare … 4 = mythique ; sert aussi d'intensité à l'effet. */
  tier: number;
  style: VfxStyle;
  /** Fond de la pastille de rareté ; dark = texte sombre sur fond clair. */
  chip: string;
  dark?: boolean;
  /** Couleurs de l'effet, reprises par l'émail de la médaille. */
  stops: FxColors[];
  /** Émail arc-en-ciel de la médaille. */
  prism?: boolean;
  /** Médaille nacrée (Supernova, Constellation). */
  nova?: boolean;
  /** Illustration qui saute à l'écran après le choc (trophées personnels). */
  image?: string;
  /** La médaille arrive en tournoyant pendant que le chiffre écrit par le feu d'artifice s'effrite (poids). */
  medal?: boolean;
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

/** Défis (trophées de la famille « Défis », flammes et records de pas) qui ont droit à une animation rare. */
export const CHALLENGE_FX: Record<string, ChallengeFx> = {
  'burn-200': { name: 'Feu', rarity: 'Rare', tier: 1, style: 'fire', chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE },
  'burn-300': { name: 'Feu', rarity: 'Épique', tier: 2, style: 'fire', chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE },
  'burn-400': { name: 'Feu', rarity: 'Légendaire', tier: 3, style: 'fire', chip: 'linear-gradient(90deg, #ff3b30, #ffd23f)', dark: true, stops: FIRE },
  'full-day': { name: 'Or', rarity: 'Rare', tier: 1, style: 'star', chip: 'linear-gradient(90deg, #c98a00, #ffe9a3, #e0a000)', dark: true, stops: GOLD },
  'week-under-max': {
    name: 'Améthyste', rarity: 'Épique', tier: 2, style: 'smoke', chip: 'linear-gradient(90deg, #8a4dff, #d9a3ff)',
    stops: [
      { color: '#e59cff', glow: '#c04dff', hot: '#fde6ff' },
      { color: '#c86bff', glow: '#9b3dff', hot: '#f3dcff' },
      { color: '#8f6bff', glow: '#5a3dff', hot: '#e6dcff' },
    ],
  },
  'week-protein': {
    name: 'Émeraude', rarity: 'Épique', tier: 2, style: 'smoke', chip: 'linear-gradient(90deg, #00a86b, #b8ff6b)', dark: true,
    stops: [
      { color: '#d4ff4f', glow: '#8ad400', hot: '#f6ffd6' },
      { color: '#3dff9e', glow: '#00c46a', hot: '#d6ffe9' },
      { color: '#00d68f', glow: '#008f5d', hot: '#ccffeb' },
    ],
  },
  'week-fiber': {
    name: 'Saphir', rarity: 'Épique', tier: 2, style: 'smoke', chip: 'linear-gradient(90deg, #0a5cff, #6bd5ff)',
    stops: [
      { color: '#7fe3ff', glow: '#1fb4ff', hot: '#e0f8ff' },
      { color: '#3d8bff', glow: '#0a5cff', hot: '#d9e7ff' },
      { color: '#5c5cff', glow: '#2e2ee6', hot: '#e0e0ff' },
    ],
  },
  'week-burn': {
    name: 'Rubis', rarity: 'Épique', tier: 2, style: 'smoke', chip: 'linear-gradient(90deg, #b3002d, #ff5c8a)',
    stops: [
      { color: '#ff6b8a', glow: '#ff1f4f', hot: '#ffe0e8' },
      { color: '#ff2d55', glow: '#d70032', hot: '#ffd1dc' },
      { color: '#c4002b', glow: '#8f001f', hot: '#ffc2cf' },
    ],
  },
  'week-steps': {
    name: 'Jade', rarity: 'Épique', tier: 2, style: 'smoke', chip: 'linear-gradient(90deg, #00a094, #7dffe6)', dark: true,
    stops: [
      { color: '#7dffe6', glow: '#1fd1c0', hot: '#e0fffa' },
      { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
      { color: '#00a3b5', glow: '#007a8a', hot: '#c7f6ff' },
    ],
  },
  // 10 000 pas chaque jour d'une semaine : l'étoile, dans le bleu ciel des pas.
  'week-steps-10k': {
    name: 'Étoile', rarity: 'Légendaire', tier: 3, style: 'star', chip: 'linear-gradient(90deg, #00c7be, #64d2ff, #e6f9ff)', dark: true,
    stops: [
      { color: '#9fe8ff', glow: '#1fa6ff', hot: '#ffffff' },
      { color: '#64d2ff', glow: '#00c7be', hot: '#e6f9ff' },
      { color: '#e6f9ff', glow: '#64d2ff', hot: '#ffffff' },
    ],
  },
  'perfect-week': {
    name: 'Prisme', rarity: 'Légendaire', tier: 3, style: 'bubbles',
    chip: 'linear-gradient(90deg, #ff2a68, #ffcc00, #6bff3a, #2ee8ff, #8a4dff, #ff2a68)', dark: true, prism: true,
    stops: [
      { color: '#ff2a8a', glow: '#ff2a68', hot: '#ffd6ea' },
      { color: '#8aff2a', glow: '#5fd400', hot: '#eaffd6' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
    ],
  },
  'full-week': {
    name: 'Supernova', rarity: 'Mythique', tier: 4, style: 'eclipse', chip: 'linear-gradient(90deg, #ffffff, #ffc2e6, #a8d8ff, #ffffff)',
    dark: true, nova: true,
    stops: [
      { color: '#e3f3ff', glow: '#7fc8ff', hot: '#ffffff' },
      { color: '#9fe8ff', glow: '#4dc3ff', hot: '#e6faff' },
      { color: '#ffe6f6', glow: '#b48cff', hot: '#ffffff' },
    ],
  },
  // Records de pas en une journée : un ruban par palier, chacun tiré par sa comète.
  'steps-15k': {
    name: 'Foulée', rarity: 'Rare', tier: 1, style: 'ribbon', chip: 'linear-gradient(90deg, #00b3a6, #ffe27a)', dark: true,
    stops: [{ color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' }],
  },
  'steps-20k': {
    name: 'Sprint', rarity: 'Épique', tier: 2, style: 'ribbon', chip: 'linear-gradient(90deg, #ff9f0a, #ffe27a, #1ff2df)', dark: true,
    stops: [
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
    ],
  },
  'steps-30k': {
    name: 'Ultra', rarity: 'Légendaire', tier: 3, style: 'ribbon', chip: 'linear-gradient(90deg, #ff3b30, #ffd23f, #1ff2df, #7fe3ff)', dark: true,
    stops: [
      { color: '#ff7a1a', glow: '#ff4d00', hot: '#ffe0bf' },
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
      { color: '#1ff2df', glow: '#00b3a6', hot: '#ccfff9' },
    ],
  },
  // Semaines de pas en moyenne : chaque palier change de matière, du lagon à la constellation.
  'steps-avg-10k': {
    name: 'Lagon', rarity: 'Rare', tier: 1, style: 'smoke', chip: 'linear-gradient(90deg, #00a094, #7dffe6)', dark: true,
    stops: [
      { color: '#7dffe6', glow: '#1fd1c0', hot: '#e0fffa' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
      { color: '#1fb4ff', glow: '#0a84ff', hot: '#d9efff' },
    ],
  },
  'steps-avg-12k': {
    name: 'Aurore boréale', rarity: 'Épique', tier: 2, style: 'plasma', chip: 'linear-gradient(90deg, #00c46a, #2ee8ff, #b48cff)', dark: true,
    stops: [
      { color: '#6bffb8', glow: '#00c46a', hot: '#e0fff0' },
      { color: '#2ee8ff', glow: '#00b4e6', hot: '#d6fbff' },
      { color: '#b48cff', glow: '#7a3dff', hot: '#efe6ff' },
    ],
  },
  'steps-avg-15k': {
    name: 'Comète', rarity: 'Légendaire', tier: 3, style: 'ribbon', chip: 'linear-gradient(90deg, #3d8bff, #7fe3ff, #ffe27a)', dark: true,
    stops: [{ color: '#7fe3ff', glow: '#3d8bff', hot: '#ffffff' }],
  },
  'steps-avg-20k': {
    name: 'Constellation', rarity: 'Mythique', tier: 4, style: 'eclipse', chip: 'linear-gradient(90deg, #1ff2df, #8a4dff, #ffe27a, #1ff2df)',
    dark: true, nova: true,
    stops: [
      { color: '#e6dcff', glow: '#8a4dff', hot: '#ffffff' },
      { color: '#ffe9a3', glow: '#ffbf1f', hot: '#ffffff' },
      { color: '#7dffe6', glow: '#1ff2df', hot: '#ffffff' },
    ],
  },
  // Trophée personnel de Wijden : feu d'artifice, cœurs et étoiles, et son portrait qui saute à l'écran.
  'wijden-17k': {
    name: 'Coup de cœur', rarity: 'Unique', tier: 4, style: 'love', chip: 'linear-gradient(90deg, #ff3f8e, #ffb3d9, #ffd76a, #ff3f8e)', dark: true,
    image: '/awards/wijden-17k.webp',
    stops: [
      { color: '#ff3f8e', glow: '#e8174f', hot: '#ffd6ea' },
      { color: '#ffd23f', glow: '#ff9f0a', hot: '#fff6d6' },
      { color: '#b48cff', glow: '#7a3dff', hot: '#efe6ff' },
    ],
  },
};

/**
 * Trophées de poids : les plus prestigieux. Chaque palier a son feu d'artifice dans la couleur de sa médaille,
 * de plus en plus fourni ; la gerbe centrale écrit les kilos perdus, puis la médaille arrive.
 */
const weight = (name: string, rarity: string, tier: number, stops: [string, string, string][]): ChallengeFx => ({
  name,
  rarity,
  tier,
  style: 'fireworks',
  chip: `linear-gradient(90deg, ${[...stops.map(s => s[0]), stops[0][0]].join(', ')})`,
  dark: true,
  medal: true,
  stops: stops.map(([color, glow, hot]) => ({ color, glow, hot })),
});

Object.assign(CHALLENGE_FX, {
  'weight-1': weight('Rose', 'Rare', 1, [
    ['#ff6fae', '#ff2d8a', '#ffe0ef'],
    ['#ff9fd0', '#ff3fa0', '#fff0f7'],
    ['#ffd6ea', '#ff6fae', '#ffffff'],
  ]),
  'weight-2': weight('Corail', 'Rare', 1, [
    ['#ff8a65', '#ff5e3a', '#ffe3d9'],
    ['#ffb199', '#ff7a50', '#fff0ea'],
    ['#ffd23f', '#ff9f0a', '#fff6d6'],
  ]),
  'weight-3': weight('Turquoise', 'Rare', 1, [
    ['#7ff0ff', '#1fc8f2', '#e0fbff'],
    ['#2ee8ff', '#00b4e6', '#d6fbff'],
    ['#7dffe6', '#1fd1c0', '#e0fffa'],
  ]),
  'weight-5': weight('Orchidée', 'Épique', 2, [
    ['#d59cff', '#9b4dff', '#f3e6ff'],
    ['#b06bff', '#7a3dff', '#ecdcff'],
    ['#ff9fd0', '#e0128f', '#ffe0f6'],
  ]),
  'weight-10': weight('Minuit', 'Légendaire', 3, [
    ['#a8a4ff', '#5e5ce6', '#ecebff'],
    ['#ffd76a', '#ffb01f', '#fff4c2'],
    ['#7ec4ff', '#2f7bff', '#e0efff'],
  ]),
  'weight-15': weight('Grenat', 'Légendaire', 3, [
    ['#ff4d6d', '#d0103a', '#ffd6de'],
    ['#ffd76a', '#ffb01f', '#fff4c2'],
    ['#ff8fa3', '#ff2d55', '#ffe6eb'],
  ]),
  'weight-20': weight('Soleil', 'Légendaire', 3, [
    ['#ffd23f', '#ff9f0a', '#fff6d6'],
    ['#ffe9a3', '#ffbf1f', '#fffbe8'],
    ['#ff7a1a', '#ff4d00', '#ffe0bf'],
  ]),
  // L'objectif de poids : le diamant, blanc, violet et bleu ciel.
  'weight-target': weight('Diamant', 'Mythique', 4, [
    ['#ffffff', '#b48cff', '#ffffff'],
    ['#c9b6ff', '#8a4dff', '#f3eeff'],
    ['#9fe8ff', '#4dc3ff', '#e6faff'],
  ]),
});

/** Paliers de poids, du plus petit au plus grand : quand plusieurs tombent d'un coup, seul le plus haut est fêté. */
export const WEIGHT_TIERS = ['weight-1', 'weight-2', 'weight-3', 'weight-5', 'weight-10', 'weight-15', 'weight-20', 'weight-target'];

/** L'effet d'un défi, prêt à jouer ; text = ce qu'écrit le feu d'artifice. */
export function challengeSpec(fx: ChallengeFx, text?: string): VfxSpec {
  return { style: fx.style, colors: fx.stops, power: fx.tier, text };
}
