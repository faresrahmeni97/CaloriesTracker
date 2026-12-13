import { Injectable, Injector, inject, signal } from '@angular/core';
import { Achievement, DailyEntry, Goals } from './api/models';
import { AuthService } from './auth/auth.service';
import { addDays, numFmt, todayIso } from './util/dates';
import { ViewContext } from './view-context';
import { tr } from './i18n/i18n';
import { VfxSpec } from '../shared/vfx';
import { BadgeArt, badgeArt } from '../shared/badge-art';
import { TrackingStore } from './tracking-store';
import { CHALLENGE_FX, CLASSIC, GOAL_LABEL, GOAL_ORDER, GoalKey, challengeSpec, closedGoals } from '../shared/ring-variants';

const SEEN_KEY = 'ct.rings.';

/** Une animation à jouer : objectifs du jour (classique) ou défi relevé (rare). */
export interface RingShow {
  id: number;
  eyebrow: string | null;
  title: string;
  subtitle: string;
  chip: { label: string; background: string; dark: boolean } | null;
  fx: VfxSpec;
  /** 0 = objectifs du jour, 1 à 4 = rareté du défi. Les plus simples passent en premier. */
  tier: number;
  replay: boolean;
  /** Illustration qui saute à l'écran au choc (trophées personnels). */
  image?: string;
  /** Médaille qui arrive en tournoyant, et la lueur de son halo (trophées de poids). */
  medal?: { art: BadgeArt; halo: string };
  /** Objectif de pas : l'animation de l'anneau bleu ciel et sa médaille, à la place des anneaux classiques. */
  steps?: { value: number; goal: number };
}

const TITLE: Record<GoalKey, string> = {
  kcal: 'Plafond respecté',
  prot: 'Protéines atteintes',
  fib: 'Fibres atteintes',
  burn: 'Objectif actif atteint',
  steps: 'Objectif de pas atteint',
};

const SUBTITLE: Record<GoalKey, string> = {
  kcal: 'Vous restez sous votre plafond de calories.',
  prot: 'Votre minimum de protéines est atteint.',
  fib: 'Votre minimum de fibres est atteint.',
  burn: 'Vos calories actives du jour sont brûlées.',
  steps: 'Votre objectif de pas est atteint.',
};

/**
 * Animations des anneaux. Les objectifs du jour atteints depuis la dernière visite (aujourd'hui ou hier,
 * pour une journée saisie le lendemain matin) ont l'animation classique, chacun dans sa couleur.
 * L'objectif de pas a la sienne, façon anneau Bouger de l'app Forme : anneau bleu ciel et médaille.
 * Les défis difficiles (trophées de semaine, journée complète, flammes) ont chacun leur animation rare ;
 * ils arrivent par AchievementsStore, qui les repère comme n'importe quel trophée gagné.
 */
@Injectable({ providedIn: 'root' })
export class RingsStore {
  private readonly auth = inject(AuthService);
  private readonly view = inject(ViewContext);
  // TrackingStore dépend (indirectement) de ce store : on le demande au moment de s'en servir.
  private readonly injector = inject(Injector);
  private nextId = 1;

  readonly queue = signal<RingShow[]>([]);

  /** Après un chargement : met en file les objectifs du jour atteints depuis la dernière visite. */
  check(entries: DailyEntry[], goals: Goals | null): void {
    const userId = this.auth.user()?.id;
    if (!userId || !goals || this.view.isOther()) return;

    const today = todayIso();
    const yesterday = addDays(today, -1);
    const key = SEEN_KEY + userId;
    const seen = this.readSeen(key);
    let changed = false;

    for (const e of entries) {
      if (e.date < yesterday || e.date > today) continue;
      const closed = closedGoals(e, goals);
      const before = new Set(seen[e.date] ?? []);
      const fresh = closed.filter(k => !before.has(k));
      if (!fresh.length) continue;

      seen[e.date] = [...new Set([...before, ...closed])];
      changed = true;
      const others = fresh.filter(k => k !== 'steps');
      // Les cinq d'un coup : c'est le défi « Journée complète », fêté en or par les trophées.
      if (others.length && closed.length < GOAL_ORDER.length) this.push(this.classic(others, false));
      if (fresh.includes('steps')) this.push(this.stepsAward(e, goals, false));
    }

    if (!changed) return;
    // On ne garde qu'une semaine d'historique dans le navigateur.
    const limit = addDays(today, -7);
    for (const d of Object.keys(seen)) if (d < limit) delete seen[d];
    localStorage.setItem(key, JSON.stringify(seen));
  }

  /** Rejoue l'animation des objectifs atteints de la journée affichée. */
  replay(entry: DailyEntry, goals: Goals): void {
    const closed = closedGoals(entry, goals);
    const others = closed.filter(k => k !== 'steps');
    if (others.length) this.push(this.classic(others, true));
    if (closed.includes('steps')) this.push(this.stepsAward(entry, goals, true));
  }

  /** Vitrine : joue l'animation des objectifs donnés, comme un « Revoir ». */
  preview(keys: GoalKey[]): void {
    if (keys.length) this.push(this.classic(keys, true));
  }

  /** Vitrine : joue la récompense de l'objectif de pas. */
  previewSteps(steps: number, goal: number): void {
    this.push(this.stepsShow(steps, goal, true));
  }

  /** Un trophée vient d'être gagné : s'il s'agit d'un défi, il a son animation rare. Renvoie false sinon. */
  celebrate(badge: Achievement, replay = false): boolean {
    const fx = CHALLENGE_FX[badge.id];
    if (!fx) return false;
    const text = this.fireworksText(badge);
    const id = this.push({
      id: 0,
      eyebrow: replay ? tr('Revoir') : badge.count > 1 ? `${tr('Défi relevé')} · ×${badge.count}` : tr('Défi relevé'),
      title: badge.title,
      subtitle: badge.description,
      chip: { label: `${tr(fx.rarity)} · ${tr(fx.name)}`, background: fx.chip, dark: !!fx.dark },
      fx: challengeSpec(fx, text),
      tier: fx.tier,
      replay,
      image: fx.image,
      medal: fx.medal ? { art: badgeArt(badge), halo: fx.stops[0].glow } : undefined,
    });
    // Objectif de poids fêté avant que les objectifs soient chargés (Trophées, Vitrine) : on les charge, et la
    // scène repart avec le poids atteint, pendant sa pose d'ouverture.
    if (badge.id === 'weight-target' && !text)
      this.injector
        .get(TrackingStore)
        .loadGoals()
        .then(() => {
          const later = this.fireworksText(badge);
          if (later) this.queue.update(q => q.map(s => (s.id === id ? { ...s, fx: { ...s.fx, text: later } } : s)));
        })
        .catch(() => undefined);
    return true;
  }

  /** Ce qu'écrit le feu d'artifice d'un trophée de poids : les kilos perdus, ou le poids atteint pour l'objectif. */
  private fireworksText(badge: Achievement): string | undefined {
    if (badge.id === 'weight-target') {
      const target = this.injector.get(TrackingStore).goals()?.targetWeightKg;
      return target == null ? undefined : `${numFmt({ maximumFractionDigits: 1 }).format(target)} kg`;
    }
    const kg = /^weight-(\d+)$/.exec(badge.id)?.[1];
    return kg ? `−${kg}` : undefined;
  }

  dismiss(): void {
    this.queue.update(q => q.slice(1));
  }

  reset(): void {
    this.queue.set([]);
  }

  private classic(keys: GoalKey[], replay: boolean): RingShow {
    const labels = keys.map(k => tr(GOAL_LABEL[k]).toLowerCase());
    const list = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} ${tr('et')} ${labels[labels.length - 1]}` : labels[0];
    return {
      id: 0,
      eyebrow: replay ? tr('Revoir') : null,
      title: keys.length === 1 ? tr(TITLE[keys[0]]) : tr('{n} objectifs atteints', { n: keys.length }),
      subtitle: keys.length === 1 ? tr(SUBTITLE[keys[0]]) : `${list.charAt(0).toUpperCase()}${list.slice(1)}.`,
      chip: null,
      fx: { style: 'silk', colors: keys.map(k => CLASSIC[k]) },
      tier: 0,
      replay,
    };
  }

  private stepsAward(entry: DailyEntry, goals: Goals, replay: boolean): RingShow {
    return this.stepsShow(entry.steps ?? 0, goals.stepsGoal, replay);
  }

  private stepsShow(value: number, goal: number, replay: boolean): RingShow {
    return {
      id: 0,
      eyebrow: null,
      title: tr(TITLE.steps),
      subtitle: tr(SUBTITLE.steps),
      chip: null,
      fx: { style: 'sparkler', colors: [CLASSIC.steps] },
      tier: 0,
      replay,
      steps: { value, goal },
    };
  }

  /** La file garde l'animation en cours en tête ; derrière, les objectifs du jour passent avant les défis. */
  private push(show: RingShow): number {
    const item = { ...show, id: this.nextId++ };
    this.queue.update(q => {
      if (!q.length) return [item];
      const rest = [...q.slice(1), item].sort((a, b) => a.tier - b.tier);
      return [q[0], ...rest];
    });
    return item.id;
  }

  private readSeen(key: string): Record<string, GoalKey[]> {
    try {
      return (JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, GoalKey[]>) ?? {};
    } catch {
      return {};
    }
  }
}
