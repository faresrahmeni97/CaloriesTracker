import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Achievement, AchievementCategory } from '../../core/api/models';
import { AchievementsStore } from '../../core/achievements-store';
import { RingsStore } from '../../core/rings-store';
import { TrackingStore } from '../../core/tracking-store';
import { TPipe, tr } from '../../core/i18n/i18n';
import { CATEGORY_LABEL, badgeArt } from '../../shared/badge-art';
import { Medal } from '../../shared/medal';
import { CHALLENGE_FX, CLASSIC, ChallengeFx, GOAL_LABEL, GOAL_ORDER, GoalKey } from '../../shared/ring-variants';
import { VfxStyle } from '../../shared/vfx';

/** Nom de chaque effet, tel qu'affiché dans la vitrine. */
const STYLE_LABEL: Record<VfxStyle, string> = {
  silk: 'Soie',
  ribbon: 'Ruban',
  smoke: 'Fumée',
  plasma: 'Plasma',
  bubbles: 'Bulles de glace',
  eclipse: 'Éclipse',
  fire: 'Feu',
  star: 'Étoile',
  sparkler: 'Cierge magique',
  fireworks: 'Feu d’artifice',
  love: 'Cœurs',
};

/** Familles de trophées fêtés par leur médaille (les défis ont leur section). */
const FAMILIES: AchievementCategory[] = ['activity', 'steps', 'consistency', 'nutrition', 'weight'];

/**
 * Vitrine des animations : toutes les célébrations à portée de doigt, pour vérifier leur rendu. Chaque ligne
 * passe par les vrais écrans (RingBurst, StepsAward, Celebration), exactement comme quand le trophée est gagné.
 */
@Component({
  selector: 'app-showcase',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal, RouterLink, TPipe],
  template: `
    <main class="page">
      <a class="back pressable" routerLink="/profile"><span aria-hidden="true">‹</span> {{ 'Profil' | t }}</a>
      <h1 class="large-title">{{ 'Vitrine des animations' | t }}</h1>
      <p class="muted intro">{{ 'Touchez une animation pour la jouer, telle qu’elle apparaît quand vous la gagnez.' | t }}</p>

      <h2 class="group-title">{{ 'Objectifs du jour' | t }}</h2>
      <div class="list">
        @for (k of goals; track k) {
          <button type="button" class="list-row" (click)="playGoals([k])">
            <span class="dots"><i [style.background]="colors[k]"></i></span>
            <span class="grow">{{ label[k] | t }}</span>
            <span class="value">{{ style.silk | t }}</span>
            <span class="play" aria-hidden="true">▶</span>
          </button>
        }
        <button type="button" class="list-row" (click)="playGoals(['kcal', 'prot', 'fib'])">
          <span class="dots">
            @for (k of trio; track k) {
              <i [style.background]="colors[k]"></i>
            }
          </span>
          <span class="grow">{{ 'Trois objectifs d’un coup' | t }}</span>
          <span class="value">{{ style.silk | t }}</span>
          <span class="play" aria-hidden="true">▶</span>
        </button>
        <button type="button" class="list-row" (click)="playSteps()">
          <span class="dots"><i [style.background]="colors.steps"></i></span>
          <span class="grow">{{ 'Objectif de pas' | t }}</span>
          <span class="value">{{ style.sparkler | t }}</span>
          <span class="play" aria-hidden="true">▶</span>
        </button>
      </div>

      <h2 class="group-title">{{ 'Défis' | t }} <span class="sub-title">· {{ 'Animations rares' | t }}</span></h2>
      <div class="list">
        @for (c of challenges(); track c.badge.id) {
          <button type="button" class="list-row tall" (click)="play(c.badge)">
            <app-medal [art]="c.art" [size]="42" />
            <span class="grow">
              <span class="title">{{ c.badge.title }}</span>
              <span class="sub">{{ c.fx.rarity | t }} · {{ c.fx.name | t }}</span>
            </span>
            <span class="value">{{ style[c.fx.style] | t }}</span>
            <span class="play" aria-hidden="true">▶</span>
          </button>
        }
      </div>

      @for (f of families(); track f.category) {
        <h2 class="group-title">{{ f.label | t }}</h2>
        <div class="list">
          @for (b of f.badges; track b.id) {
            <button type="button" class="list-row tall" (click)="play(b)">
              <app-medal [art]="art(b)" [size]="42" />
              <span class="grow">
                <span class="title">{{ b.title }}</span>
                <span class="sub">{{ b.description }}</span>
              </span>
              <span class="play" aria-hidden="true">▶</span>
            </button>
          }
        </div>
      } @empty {
        <p class="muted intro">{{ 'Chargement des trophées…' | t }}</p>
      }
    </main>
  `,
  styles: `
    .back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--accent);
      font-size: 17px;
      text-decoration: none;
      margin: 4px 0 6px -2px;
    }
    .back span {
      font-size: 26px;
      line-height: 1;
      margin-top: -3px;
    }
    .intro {
      margin: 4px 4px 0;
      font-size: 15px;
    }
    .group-title {
      font-size: 20px;
      font-weight: 700;
      margin: 26px 4px 10px;
    }
    .sub-title {
      font-weight: 400;
      color: var(--text-2);
      font-size: 15px;
    }
    .list-row {
      color: var(--text);
      font-size: 17px;
    }
    .list-row.tall {
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .grow {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .title {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sub {
      font-size: 13px;
      color: var(--text-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .value {
      font-size: 15px;
      color: var(--text-2);
      white-space: nowrap;
    }
    .play {
      font-size: 11px;
      color: var(--accent);
    }
    .dots {
      display: flex;
      width: 42px;
      justify-content: center;
    }
    .dots i {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      box-shadow: 0 0 10px currentColor;
    }
    .dots i + i {
      margin-left: -4px;
    }
  `,
})
export class Showcase {
  private readonly rings = inject(RingsStore);
  private readonly tracking = inject(TrackingStore);
  protected readonly achievements = inject(AchievementsStore);

  protected readonly goals = GOAL_ORDER.filter(k => k !== 'steps');
  protected readonly trio: GoalKey[] = ['kcal', 'prot', 'fib'];
  protected readonly label = GOAL_LABEL;
  protected readonly colors = Object.fromEntries(GOAL_ORDER.map(k => [k, CLASSIC[k].color])) as Record<GoalKey, string>;
  protected readonly style = STYLE_LABEL;
  protected readonly art = badgeArt;

  /** Tous les défis rares ; titre de l'API quand le trophée existe, sinon le nom de l'effet. */
  protected readonly challenges = computed(() => {
    const badges = this.achievements.data()?.badges ?? [];
    return Object.entries(CHALLENGE_FX).map(([id, fx]) => {
      const badge = asEarned(badges.find(b => b.id === id) ?? placeholder(id, fx));
      return { badge, fx, art: badgeArt(badge) };
    });
  });

  protected readonly families = computed(() => {
    const badges = this.achievements.data()?.badges;
    if (!badges) return [];
    return FAMILIES.map(category => ({
      category,
      label: CATEGORY_LABEL[category],
      badges: badges.filter(b => b.category === category && !CHALLENGE_FX[b.id]).map(asEarned),
    })).filter(f => f.badges.length);
  });

  constructor() {
    if (!this.achievements.data()) this.achievements.load();
  }

  protected playGoals(keys: GoalKey[]): void {
    this.rings.preview(keys);
  }

  protected playSteps(): void {
    const goal = this.tracking.goals()?.stepsGoal ?? 10_000;
    this.rings.previewSteps(Math.round(goal * 1.0432), goal);
  }

  /** Défi : son animation rare ; autre trophée : la célébration de sa famille. */
  protected play(badge: Achievement): void {
    this.achievements.replay(badge);
  }
}

/** Montré comme gagné : la vitrine joue l'animation telle qu'elle apparaît au moment de la victoire. */
function asEarned(b: Achievement): Achievement {
  return { ...b, earned: true, count: Math.max(1, b.count) };
}

/** Défi que l'API ne renvoie pas (encore) : on le montre avec le nom de son effet. */
function placeholder(id: string, fx: ChallengeFx): Achievement {
  const category: AchievementCategory = id.startsWith('burn-') ? 'activity' : id.startsWith('steps-') ? 'steps' : id.startsWith('weight-') ? 'weight' : 'challenge';
  return { id, category, title: tr(fx.name), description: '', earned: true, earnedOn: null, count: 1, current: 0, target: 1, unit: '' };
}
