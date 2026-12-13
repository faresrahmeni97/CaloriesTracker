import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AchievementsStore } from '../../core/achievements-store';
import { TPipe, tr } from '../../core/i18n/i18n';
import { Achievement, AchievementCategory } from '../../core/api/models';
import { formatShortDay } from '../../core/util/dates';
import { BadgeArt, CATEGORY_LABEL, badgeArt, progressOf, progressText, remainingText } from '../../shared/badge-art';
import { Medal } from '../../shared/medal';
import { RecordCard } from '../../shared/record-card';
import { BadgeDetail } from './badge-detail';
import { AccountSwitcher } from '../../shared/account-switcher';

type ArtBadge = Achievement & { art: BadgeArt };

const ORDER: AchievementCategory[] = ['challenge', 'activity', 'steps', 'consistency', 'nutrition', 'weight'];

/** Trophées : vitrine des médailles par famille, records personnels et objectifs à portée de main. */
@Component({
  selector: 'app-awards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal, BadgeDetail, RecordCard, TPipe, AccountSwitcher],
  template: `
    <main class="page">
      <header class="page-head">
        <h1 class="large-title">{{ 'Trophées' | t }}</h1>
        <app-account-switcher />
      </header>

      @if (data(); as a) {
        <!-- Vitrine : les trois derniers trophées gagnés -->
        <section class="card hero rise">
          <div class="showcase" aria-hidden="true">
            @for (b of recent(); track b.id; let i = $index) {
              <app-medal class="stacked" [style.--i]="i" [art]="b.art" [size]="i === 0 ? 92 : 70" [shine]="i === 0" [tilt]="true" />
            } @empty {
              <app-medal [art]="placeholder" [earned]="false" [size]="80" />
            }
          </div>
          <div class="hero-text">
            <div class="value-lg">{{ a.earnedCount }}<span class="unit">/ {{ a.totalCount }}</span></div>
            <div class="muted">{{ 'trophées gagnés' | t }}</div>
            <div class="meter" aria-hidden="true"><span class="gold" [style.width.%]="(a.earnedCount / a.totalCount) * 100"></span></div>
            <div class="chips">
              <span class="chip"><b>{{ a.currentStreak }}</b> {{ 'j de série' | t }}</span>
              <span class="chip"><b>{{ a.perfectDays }}</b> {{ 'j parfaits' | t }}</span>
            </div>
          </div>
        </section>

        @if (next().length) {
          <h2 class="section-title">{{ 'À portée de main' | t }}</h2>
          <div class="list">
            @for (b of next(); track b.id) {
              <button type="button" class="list-row next" (click)="selected.set(b)">
                <app-medal [art]="b.art" [earned]="false" [size]="46" />
                <div class="next-text">
                  <div class="next-title">{{ b.title }}</div>
                  <div class="meter thin" aria-hidden="true"><span [style.width.%]="pct(b)" [style.background]="b.art.to"></span></div>
                  <div class="muted small">{{ remaining(b) }} · {{ '{n} %' | t: { n: pct(b) } }}</div>
                </div>
                <span class="chev" aria-hidden="true">›</span>
              </button>
            }
          </div>
        }

        <h2 class="section-title">{{ 'Records personnels' | t }}</h2>
        <div class="records" role="list">
          @for (r of a.records; track r.id) {
            <app-record-card [record]="r" />
          }
        </div>

        @for (g of groups(); track g.key) {
          <h2 class="section-title">
            {{ g.label | t }}
            <small>{{ '{n} sur {total}' | t: { n: g.earned, total: g.badges.length } }}</small>
          </h2>
          @defer (on viewport) {
          <div class="grid stagger">
            @for (b of g.badges; track b.id) {
              <button type="button" class="badge pressable" (click)="selected.set(b)" [attr.aria-label]="badgeLabel(b)">
                <span class="medal-wrap">
                  <app-medal [art]="b.art" [earned]="b.earned" [size]="96" [tilt]="true" />
                  @if (b.count > 1) {
                    <span class="count" aria-hidden="true">{{ b.count }}</span>
                  }
                </span>
                <span class="title" aria-hidden="true">{{ b.title }}</span>
                <span class="sub" aria-hidden="true">{{ b.earned ? shortDate(b.earnedOn) : progressText(b) }}</span>
                @if (!b.earned && pct(b) > 0) {
                  <span class="meter thin" aria-hidden="true"><span [style.width.%]="pct(b)" [style.background]="b.art.to"></span></span>
                }
              </button>
            }
          </div>
          } @placeholder {
            <div class="grid-placeholder" [style.height.px]="placeholderHeight(g.badges.length)"></div>
          }
        }
      } @else {
        <div class="card skeleton"></div>
      }
    </main>

    @if (selected(); as b) {
      <app-badge-detail [badge]="b" (closed)="selected.set(null)" />
    }
  `,
  styles: `
    .hero {
      display: flex;
      align-items: center;
      gap: 18px;
      margin-top: 8px;
      overflow: hidden;
    }
    .showcase {
      position: relative;
      display: flex;
      align-items: center;
      flex: none;
      min-width: 120px;
    }
    .stacked {
      position: relative;
      z-index: calc(3 - var(--i));
      filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55));
      animation: pop 0.8s var(--spring) both;
      animation-delay: calc(var(--i) * 120ms + 150ms);
    }
    .stacked + .stacked {
      margin-left: -26px;
    }
    .hero-text {
      flex: 1;
      min-width: 0;
    }
    .value-lg {
      font-size: 34px;
    }
    .meter {
      display: block;
      height: 6px;
      border-radius: 3px;
      background: var(--surface-2);
      overflow: hidden;
      margin: 10px 0;
    }
    .meter > span {
      display: block;
      height: 100%;
      border-radius: inherit;
      animation: grow 1.1s var(--spring) 0.3s both;
      transform-origin: left;
    }
    .meter.thin {
      height: 4px;
      margin: 6px 0 4px;
    }
    .gold {
      background: linear-gradient(90deg, #ffd60a, #ff9f0a);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      background: var(--surface-2);
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 13px;
      color: var(--text-2);
    }
    .chip b {
      color: var(--text);
      font-family: var(--font-rounded);
    }
    .next {
      align-items: center;
    }
    .next-text {
      flex: 1;
      min-width: 0;
    }
    .next-title {
      font-weight: 600;
    }
    .small {
      font-size: 13px;
    }
    .chev {
      color: var(--text-3);
      font-size: 22px;
    }
    .records {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(150px, 46%);
      gap: 12px;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding-inline: 16px;
      padding-bottom: 6px;
      margin: 0 -16px;
      padding-inline: 16px;
      scrollbar-width: none;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 22px 10px;
    }
    .grid-placeholder {
      width: 100%;
    }
    .badge {
      appearance: none;
      background: none;
      border: 0;
      color: inherit;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 4px;
      padding: 4px 0;
      border-radius: 16px;
    }
    .badge:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .medal-wrap {
      position: relative;
      margin-bottom: 4px;
    }
    .count {
      position: absolute;
      left: 50%;
      bottom: -6px;
      transform: translateX(-50%);
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 11px;
      background: #636366;
      color: #fff;
      font-family: var(--font-rounded);
      font-size: 13px;
      font-weight: 700;
      line-height: 22px;
      border: 2px solid var(--bg);
    }
    .title {
      font-size: 14px;
      font-weight: 600;
      line-height: 1.25;
    }
    .sub {
      font-size: 12px;
      color: var(--text-2);
    }
    .badge .meter.thin {
      width: 72%;
    }
    .skeleton {
      height: 160px;
      margin-top: 8px;
      animation: pulse 1.2s ease-in-out infinite alternate;
    }
    @keyframes pulse {
      to {
        opacity: 0.5;
      }
    }
    @keyframes pop {
      from {
        opacity: 0;
        transform: scale(0.6) rotate(-12deg);
      }
    }
    @keyframes grow {
      from {
        transform: scaleX(0);
      }
    }
    @media (max-width: 360px) {
      .grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .hero {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
})
export class Awards {
  private readonly store = inject(AchievementsStore);

  protected readonly data = this.store.data;
  protected readonly selected = signal<Achievement | null>(null);
  protected readonly placeholder = badgeArt({ id: 'first-day', category: 'consistency' });

  /** Trophées avec leur apparence, calculée une seule fois par chargement des données. */
  private readonly badges = computed<ArtBadge[]>(() => (this.data()?.badges ?? []).map(b => ({ ...b, art: badgeArt(b) })));

  protected readonly recent = computed(() =>
    this.badges()
      .filter(b => b.earned && b.earnedOn)
      .sort((x, y) => (y.earnedOn! > x.earnedOn! ? 1 : y.earnedOn! < x.earnedOn! ? -1 : 0))
      .slice(0, 3),
  );

  /** Les trois trophées non gagnés les plus avancés. */
  protected readonly next = computed(() =>
    this.badges()
      .filter(b => !b.earned && progressOf(b) > 0)
      .sort((x, y) => progressOf(y) - progressOf(x))
      .slice(0, 3),
  );

  protected readonly groups = computed(() => {
    const badges = this.badges();
    return ORDER.map(key => {
      const list = badges.filter(b => b.category === key);
      return { key, label: CATEGORY_LABEL[key], badges: list, earned: list.filter(b => b.earned).length };
    }).filter(g => g.badges.length);
  });

  /** Hauteur réservée à une grille pas encore construite (rangées de 3 médailles). */
  protected placeholderHeight = (n: number) => {
    const rows = Math.ceil(n / 3);
    return rows * 176 + (rows - 1) * 22;
  };
  protected pct = (b: Achievement) => Math.round(progressOf(b) * 100);
  protected progressText = progressText;
  protected remaining = remainingText;
  protected shortDate = (iso: string | null) => (iso ? formatShortDay(iso) : '');

  protected badgeLabel(b: Achievement): string {
    if (b.earned)
      return tr('{title}, obtenu le {date}', { title: b.title, date: formatShortDay(b.earnedOn!) }) + (b.count > 1 ? tr(', {n} fois', { n: b.count }) : '');
    return tr('{title}, à gagner, {progress}', { title: b.title, progress: progressText(b) });
  }
}
