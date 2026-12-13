import { Achievement, AchievementCategory } from '../core/api/models';
import { CHALLENGE_FX } from './ring-variants';
import { tr } from '../core/i18n/i18n';
import { numFmt } from '../core/util/dates';

export type MedalShape = 'circle' | 'hexagon' | 'shield' | 'octagon' | 'burst';
export type MedalIcon = 'flame' | 'rings' | 'spark' | 'target' | 'steps';

/**
 * Les quatre factures des récompenses Apple Fitness :
 * enamel  émail blanc et cercles d'émail colorés cloisonnés d'or, grand chiffre en fil d'or (Move Goals) ;
 * split   émail coloré en haut, bandeau de métal gravé en diagonale en bas (Perfect Month, défis mensuels) ;
 * dark    laque noire cerclée d'or, pictogramme en or massif (records d'entraînement) ;
 * half    moitié haute en or gravé, moitié basse noire striée de chevrons d'or (plus longue séance).
 */
export type MedalStyle = 'enamel' | 'split' | 'dark' | 'half';
export type MedalMetal = 'gold' | 'silver' | 'rose';

/** Apparence d'une médaille. from / to : teintes de l'émail (claire, profonde), reprises par les jauges. */
export interface BadgeArt {
  style: MedalStyle;
  shape: MedalShape;
  metal: MedalMetal;
  from: string;
  to: string;
  /** Émail arc-en-ciel (Semaine parfaite). */
  prism?: boolean;
  /** Émail à plusieurs teintes, à la place de from → to (diamant de l'objectif de poids). */
  stops?: string[];
  text?: string;
  icon?: MedalIcon;
  /** Gravure du bandeau (style split). */
  band?: string;
  /** Chevrons d'or (style half) : 1 à 4. */
  chevrons?: number;
  /** Étincelles autour de la médaille : réservé aux défis. */
  sparkle?: boolean;
  /** Nombre d'étincelles (4 par défaut, jusqu'à 8 pour les plus rares). */
  stars?: number;
  /** Illustration posée sur la médaille comme un autocollant, qui en déborde (trophées personnels). */
  image?: string;
  /** Varie la disposition des cercles d'émail d'une médaille à l'autre. */
  seed: number;
}

export const CATEGORY_LABEL: Record<AchievementCategory, string> = {
  challenge: 'Défis',
  activity: 'Activité',
  steps: 'Pas',
  consistency: 'Régularité',
  nutrition: 'Nutrition',
  weight: 'Poids',
};

/** Émaux vifs, dans l'esprit des récompenses Apple. */
const ENAMEL = {
  red: ['#ff8a7a', '#ff3b4f'],
  orange: ['#ffc15e', '#ff8a00'],
  yellow: ['#fff27a', '#ffcc00'],
  green: ['#b8f56e', '#34c759'],
  mint: ['#7dffe6', '#00c7be'],
  cyan: ['#7ff0ff', '#1fc8f2'],
  blue: ['#7ec4ff', '#2f7bff'],
  indigo: ['#a8a4ff', '#5e5ce6'],
  purple: ['#d59cff', '#9b4dff'],
  pink: ['#ff9fd0', '#ff3fa0'],
  coral: ['#ffb199', '#ff5e3a'],
  ruby: ['#ff8fa3', '#d0103a'],
  gold: ['#ffe9a3', '#ffa600'],
} as const;

type Design = Omit<BadgeArt, 'seed' | 'from' | 'to'> & { enamel?: keyof typeof ENAMEL };

/** Une famille = un style et une forme ; chaque trophée y ajoute son chiffre ou son pictogramme. */
const FAMILY: Record<AchievementCategory, Design> = {
  challenge: { style: 'split', shape: 'hexagon', metal: 'gold', sparkle: true },
  activity: { style: 'dark', shape: 'circle', metal: 'gold', enamel: 'orange' },
  steps: { style: 'dark', shape: 'hexagon', metal: 'gold', enamel: 'mint' },
  consistency: { style: 'enamel', shape: 'circle', metal: 'gold', enamel: 'indigo' },
  nutrition: { style: 'split', shape: 'hexagon', metal: 'silver', enamel: 'green' },
  weight: { style: 'enamel', shape: 'circle', metal: 'gold', enamel: 'pink' },
};

const DESIGN: Record<string, Partial<Design>> = {
  // Défis : hexagone d'émail aux couleurs de leur animation, bandeau d'or gravé
  'full-day': { text: '5', band: 'JOURNÉE' },
  'week-under-max': { text: '7', band: 'PLAFOND' },
  'week-protein': { text: '7', band: 'PROTÉINES' },
  'week-fiber': { text: '7', band: 'FIBRES' },
  'week-burn': { text: '7', band: 'ACTIF' },
  'week-steps': { text: '7', band: 'PAS' },
  'week-steps-10k': { shape: 'burst', text: '10k', band: 'SEMAINE' },
  'perfect-week': { text: '7', band: 'PARFAITE' },
  'full-week': { text: '7', band: 'COMPLÈTE' },

  // Activité : laque noire et or, comme les records d'entraînement
  'burn-first': { icon: 'flame' },
  'burn-200': { style: 'half', icon: 'flame', chevrons: 2 },
  'burn-300': { style: 'half', icon: 'flame', chevrons: 3 },
  'burn-400': { style: 'half', icon: 'flame', chevrons: 4 },
  'burn-1000': { text: '1000' },
  'burn-goal-100': { text: '100' },
  'burn-total-10k': { text: '10k' },
  'burn-total-100k': { text: '100k' },

  // Pas : hexagone noir, et la montagne de chevrons pour les longues journées
  'steps-first': { icon: 'steps' },
  'steps-streak-30': { text: '30' },
  'steps-goal-30': { text: '×30' },
  'steps-goal-100': { text: '×100' },
  // Moyenne de la semaine : émail turquoise et bandeau d'or gravé, comme un défi mensuel Apple.
  'steps-avg-8k': { style: 'split', text: '8k', band: 'MOYENNE', enamel: 'mint' },
  // Paliers suivants : les couleurs de leur animation rare, et de plus en plus d'étincelles.
  'steps-avg-10k': { style: 'split', text: '10k', band: 'MOYENNE', sparkle: true, stars: 4 },
  'steps-avg-12k': { style: 'split', text: '12k', band: 'MOYENNE', sparkle: true, stars: 5 },
  'steps-avg-15k': { style: 'split', text: '15k', band: 'MOYENNE', sparkle: true, stars: 6 },
  'steps-avg-20k': { style: 'split', text: '20k', band: 'MOYENNE', sparkle: true, stars: 8 },
  'steps-15k': { style: 'half', shape: 'circle', icon: 'steps', chevrons: 1 },
  'steps-20k': { style: 'half', shape: 'circle', icon: 'steps', chevrons: 2 },
  'steps-30k': { style: 'half', shape: 'circle', icon: 'steps', chevrons: 3 },
  // Trophée personnel de Wijden : or rose, fond laqué rose, et son portrait en autocollant.
  'wijden-17k': { style: 'dark', shape: 'circle', metal: 'rose', image: '/awards/wijden-17k.webp', sparkle: true, stars: 8 },
  'steps-total-100k': { text: '100k' },
  'steps-total-1m': { text: '1M' },

  // Régularité : émail cloisonné et grands chiffres en fil d'or
  'first-day': { icon: 'spark', enamel: 'yellow' },
  'streak-7': { text: '7', enamel: 'cyan' },
  'streak-30': { text: '30', enamel: 'blue' },
  'streak-100': { text: '100', enamel: 'indigo' },
  'days-50': { text: '50', enamel: 'purple' },
  'days-365': { text: '365', enamel: 'red' },

  // Nutrition : hexagones à bandeau d'argent, comme les défis mensuels
  'perfect-day': { style: 'enamel', shape: 'circle', metal: 'gold', icon: 'rings', enamel: 'red' },
  'perfect-10': { text: '10', band: 'PARFAITES', enamel: 'red' },
  'perfect-100': { text: '100', band: 'PARFAITES', enamel: 'orange' },
  'protein-30': { text: '30', band: 'PROTÉINES', enamel: 'green' },
  'fiber-30': { text: '30', band: 'FIBRES', enamel: 'cyan' },

  // Poids : les plus prestigieux. Émail de la couleur de leur feu d'artifice, bandeau d'or gravé « KILOS »,
  // et de plus en plus d'étincelles ; l'objectif est un sceau de diamant serti de platine.
  'weight-1': { style: 'split', text: '−1', band: 'KILO', enamel: 'pink', sparkle: true, stars: 4 },
  'weight-2': { style: 'split', text: '−2', band: 'KILOS', enamel: 'coral', sparkle: true, stars: 4 },
  'weight-3': { style: 'split', text: '−3', band: 'KILOS', enamel: 'cyan', sparkle: true, stars: 5 },
  'weight-5': { style: 'split', text: '−5', band: 'KILOS', enamel: 'purple', sparkle: true, stars: 5 },
  'weight-10': { style: 'split', text: '−10', band: 'KILOS', enamel: 'indigo', sparkle: true, stars: 6 },
  'weight-15': { style: 'split', text: '−15', band: 'KILOS', enamel: 'ruby', sparkle: true, stars: 7 },
  'weight-20': { style: 'split', text: '−20', band: 'KILOS', enamel: 'gold', sparkle: true, stars: 7 },
  'weight-target': { style: 'split', shape: 'burst', metal: 'silver', icon: 'target', band: 'OBJECTIF', sparkle: true, stars: 8 },
};

/** Émail diamant de l'objectif de poids : blanc, violet et bleu ciel. */
const DIAMOND = ['#ffffff', '#e2d6ff', '#b48cff', '#9fe8ff', '#ffffff'];

const GOLD_FACE = ['#ffe9a3', '#c9971c'];

export function badgeArt(a: Pick<Achievement, 'id' | 'category'>): BadgeArt {
  const d: Design = { ...FAMILY[a.category], ...(DESIGN[a.id] ?? { icon: 'spark' }) };
  let [from, to]: readonly string[] = d.enamel ? ENAMEL[d.enamel] : GOLD_FACE;
  if (d.style === 'dark' || d.style === 'half') [from, to] = GOLD_FACE;

  // Un défi prend les couleurs de son animation rare : on reconnaît l'Améthyste, l'Émeraude…
  const fx = a.category === 'challenge' || a.id.startsWith('steps-avg-') ? CHALLENGE_FX[a.id] : undefined;
  if (fx) {
    from = fx.stops[0].color;
    to = fx.nova ? '#b48cff' : fx.stops[fx.stops.length - 1].glow;
  }

  const { enamel: _, ...rest } = d;
  const stops = a.id === 'weight-target' ? DIAMOND : undefined;
  if (stops) [from, to] = ['#e2d6ff', '#9fe8ff'];
  return { ...rest, band: rest.band && tr(rest.band), from, to, prism: fx?.prism, stops, seed: hash(a.id) };
}

/**
 * Médaille de l'objectif de pas du jour, remise par l'animation de fin de journée : émail bleu ciel
 * cloisonné d'or et grand chiffre en fil d'or, comme les Move Goals d'Apple.
 */
export function stepsGoalArt(goal: number): BadgeArt {
  const [from, to] = ENAMEL.cyan;
  const text = `${numFmt({ maximumFractionDigits: 1 }).format(goal / 1000)}k`;
  return { style: 'enamel', shape: 'circle', metal: 'gold', from, to, text, seed: 1 };
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** Avancement de 0 à 1 d'un trophée non gagné. */
export function progressOf(a: Achievement): number {
  return a.earned ? 1 : a.target > 0 ? Math.min(1, a.current / a.target) : 0;
}

const nf = () => numFmt({ maximumFractionDigits: 1 });

export function progressText(a: Achievement): string {
  return `${nf().format(a.current)}/${nf().format(a.target)} ${tr(a.unit)}`;
}

/** « Plus que 3 jours », « Plus que 240 kcal »… */
export function remainingText(a: Achievement): string {
  return tr('Plus que {n} {unit}', { n: nf().format(Math.max(0, a.target - a.current)), unit: tr(a.unit) });
}
