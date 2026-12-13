import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Achievement, Achievements } from './api/models';
import { TrackingApi } from './api/tracking-api';
import { lang } from './i18n/i18n';
import { AuthService } from './auth/auth.service';
import { RingsStore } from './rings-store';
import { WEIGHT_TIERS } from '../shared/ring-variants';
import { todayIso } from './util/dates';
import { ViewContext } from './view-context';

const SEEN_KEY = 'ct.badges.';

/** Trophée à célébrer ; replay = rejoué depuis sa fiche. */
export type Celebrated = Achievement & { replay?: boolean };

/**
 * Trophées et records du suivi affiché. Sur son propre suivi, repère les trophées gagnés
 * depuis la dernière visite et les met en file pour la célébration.
 */
@Injectable({ providedIn: 'root' })
export class AchievementsStore {
  private readonly api = inject(TrackingApi);
  private readonly view = inject(ViewContext);
  private readonly auth = inject(AuthService);
  private readonly rings = inject(RingsStore);

  readonly data = signal<Achievements | null>(null);
  /** Trophées à célébrer, un par un. */
  readonly celebrations = signal<Celebrated[]>([]);

  constructor() {
    // Titres et descriptions viennent de l'API dans la langue demandée : on recharge au changement de langue.
    effect(() => {
      lang();
      untracked(() => {
        if (this.data()) this.load();
      });
    });
  }

  load(): void {
    const ownerId = this.view.viewed()?.ownerId ?? null;
    this.api.getAchievements(todayIso()).subscribe({
      next: a => {
        // Réponse arrivée après un changement de suivi : on l'ignore.
        if ((this.view.viewed()?.ownerId ?? null) !== ownerId) return;
        this.data.set(a);
        if (!ownerId) this.queueNewlyEarned(a);
      },
      error: () => undefined,
    });
  }

  /** Rejoue la célébration d'un trophée gagné : animation rare des défis, mise en scène de sa famille sinon. */
  replay(badge: Achievement): void {
    if (!this.rings.celebrate(badge, true)) this.celebrations.update(q => [...q, { ...badge, replay: true }]);
  }

  dismissCelebration(): void {
    this.celebrations.update(q => q.slice(1));
  }

  reset(): void {
    this.data.set(null);
    this.celebrations.set([]);
  }

  /** Compare aux trophées déjà vus. Un trophée regagné (count qui augmente) est célébré aussi. */
  private queueNewlyEarned(a: Achievements): void {
    const userId = this.auth.user()?.id;
    if (!userId) return;

    const key = SEEN_KEY + userId;
    const earned = a.badges.filter(b => b.earned);
    const signature = (b: Achievement) => `${b.id}:${b.count}`;
    const stored = localStorage.getItem(key);
    localStorage.setItem(key, JSON.stringify(earned.map(signature)));

    // Première visite : on mémorise l'existant sans tout célébrer d'un coup.
    if (stored === null) return;
    let seen: Set<string>;
    try {
      seen = new Set(JSON.parse(stored) as string[]);
    } catch {
      return;
    }
    let news = earned.filter(b => !seen.has(signature(b)));
    // Une Semaine étoilée compte aussi comme Semaine en marche : seule la plus rare est fêtée.
    if (news.some(b => b.id === 'week-steps-10k')) news = news.filter(b => b.id !== 'week-steps');
    // Plusieurs paliers de poids d'un coup (première pesée après une pause) : seul le plus haut est fêté.
    const weights = news.filter(b => WEIGHT_TIERS.includes(b.id));
    if (weights.length > 1) {
      const top = weights.reduce((a, b) => (WEIGHT_TIERS.indexOf(b.id) > WEIGHT_TIERS.indexOf(a.id) ? b : a));
      news = news.filter(b => !WEIGHT_TIERS.includes(b.id) || b === top);
    }
    // Les défis ont leur animation d'anneaux rare ; les autres trophées, la médaille.
    const fresh = news.filter(b => !this.rings.celebrate(b));
    if (fresh.length) this.celebrations.update(q => [...q, ...fresh.filter(f => !q.some(x => x.id === f.id))]);
  }
}
