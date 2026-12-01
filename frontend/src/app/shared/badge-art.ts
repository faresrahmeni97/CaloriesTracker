import { Achievement, AchievementCategory } from '../core/api/models';
import { CHALLENGE_FX } from './ring-variants';

export type MedalShape = 'circle' | 'hexagon' | 'shield' | 'octagon' | 'burst';
export type MedalIcon = 'flame' | 'rings' | 'spark' | 'target' | 'steps';

/** Apparence d'une médaille : forme par famille, teinte par famille, motif par trophée. */
export interface BadgeArt {
  shape: MedalShape;
  from: string;
  to: string;
  text?: string;
  icon?: MedalIcon;
}

export const CATEGORY_LABEL: Record<AchievementCategory, string> = {
  challenge: 'Défis',
  activity: 'Activité',
  steps: 'Pas',
  consistency: 'Régularité',
  nutrition: 'Nutrition',
  weight: 'Poids',
};

/** Une forme et une teinte par famille : on reconnaît la famille d'un coup d'œil, même en contour. */
const FAMILY: Record<AchievementCategory, Pick<BadgeArt, 'shape' | 'from' | 'to'>> = {
  challenge: { shape: 'burst', from: '#ffe27a', to: '#e07b00' },
  activity: { shape: 'shield', from: '#ffd60a', to: '#ff453a' },
  steps: { shape: 'octagon', from: '#7dffe6', to: '#00a094' },
  consistency: { shape: 'circle', from: '#64d2ff', to: '#0a84ff' },
  nutrition: { shape: 'hexagon', from: '#d4ff4f', to: '#30b94d' },
  weight: { shape: 'circle', from: '#e0a3ff', to: '#7d5cff' },
};

const GLYPH: Record<string, Pick<BadgeArt, 'text' | 'icon'>> = {
  'full-day': { text: '5/5' },
  'week-under-max': { text: 'MAX' },
  'week-protein': { text: 'P' },
  'week-fiber': { text: 'F' },
  'week-burn': { icon: 'flame' },
  'week-steps': { icon: 'steps' },
  'full-week': { text: '7/7' },
  'perfect-week': { icon: 'rings' },
  'burn-first': { icon: 'flame' },
  'burn-200': { text: '200%' },
  'burn-300': { text: '300%' },
  'burn-400': { text: '400%' },
  'burn-1000': { text: '1000' },
  'burn-goal-100': { text: '100' },
  'burn-total-10k': { text: '10k' },
  'burn-total-100k': { text: '100k' },
  'steps-first': { icon: 'steps' },
  'steps-streak-30': { text: '30' },
  'steps-goal-30': { text: '×30' },
  'steps-goal-100': { text: '×100' },
  'steps-15k': { text: '15k' },
  'steps-20k': { text: '20k' },
  'steps-30k': { text: '30k' },
  'steps-total-100k': { text: '100k' },
  'steps-total-1m': { text: '1M' },
  'first-day': { icon: 'spark' },
  'streak-7': { text: '7' },
  'streak-30': { text: '30' },
  'streak-100': { text: '100' },
  'days-50': { text: '50' },
  'days-365': { text: '365' },
  'perfect-day': { icon: 'rings' },
  'perfect-10': { text: '10' },
  'perfect-100': { text: '100' },
  'protein-30': { text: 'P' },
  'fiber-30': { text: 'F' },
  'weight-1': { text: '−1' },
  'weight-5': { text: '−5' },
  'weight-10': { text: '−10' },
  'weight-target': { icon: 'target' },
};

export function badgeArt(a: Pick<Achievement, 'id' | 'category'>): BadgeArt {
  const art: BadgeArt = { ...FAMILY[a.category], ...(GLYPH[a.id] ?? { icon: 'spark' }) };
  // Un défi prend les couleurs de son animation rare : on reconnaît l'Améthyste, l'Émeraude…
  const fx = a.category === 'challenge' ? CHALLENGE_FX[a.id] : undefined;
  if (fx) {
    art.from = fx.prism ? '#ff2a68' : fx.stops[0].color;
    art.to = fx.prism ? '#2ee8ff' : fx.nova ? '#b48cff' : fx.stops[fx.stops.length - 1].glow;
  }
  return art;
}

/** Avancement de 0 à 1 d'un trophée non gagné. */
export function progressOf(a: Achievement): number {
  return a.earned ? 1 : a.target > 0 ? Math.min(1, a.current / a.target) : 0;
}

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function progressText(a: Achievement): string {
  return `${nf.format(a.current)}/${nf.format(a.target)} ${a.unit}`;
}

/** « Plus que 3 jours », « Plus que 240 kcal »… */
export function remainingText(a: Achievement): string {
  return `Plus que ${nf.format(Math.max(0, a.target - a.current))} ${a.unit}`;
}
