import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DailyEntry, Stats } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { AchievementsStore } from '../../core/achievements-store';
import { RingsStore } from '../../core/rings-store';
import { closedGoals } from '../../shared/ring-variants';
import { TrackingStore } from '../../core/tracking-store';
import { TPipe, tr } from '../../core/i18n/i18n';
import { ViewContext } from '../../core/view-context';
import {
  addDays,
  formatLongDay,
  formatWeekdayLetter,
  n0,
  n1,
  startOfWeek,
  todayIso,
} from '../../core/util/dates';
import { ActivityRings, Ring } from '../../shared/activity-rings';
import { STEPS_SKY } from '../../shared/steps-award-fx';
import { badgeArt, progressOf, remainingText } from '../../shared/badge-art';
import { Flame, burnLevel } from '../../shared/flame';
import { Medal } from '../../shared/medal';
import { CountUp } from '../../shared/count-up';
import { dayRings } from '../../shared/day-rings';
import { MealTable } from '../../shared/meal-table';
import { AccountSwitcher } from '../../shared/account-switcher';

interface MacroBar {
  key: string;
  label: string;
  color: string;
  value: number;
  goal: number | null;
  kind: 'min' | 'max';
}

@Component({
  selector: 'app-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActivityRings, AccountSwitcher, CountUp, MealTable, RouterLink, Flame, Medal, TPipe],
  template: `
    <main class="page">
      <header class="top">
        <div>
          <div class="eyebrow">{{ longDate() }}</div>
          <h1 class="large-title">{{ 'Résumé' | t }}</h1>
        </div>
        <app-account-switcher />
      </header>

      <!-- Bande de la semaine avec mini-anneaux -->
      <section class="week">
        <button class="icon-btn" type="button" (click)="shiftWeek(-7)" [attr.aria-label]="'Semaine précédente' | t">‹</button>
        <div class="days">
          @for (d of weekDays(); track d.date) {
            <button
              type="button"
              class="day pressable"
              [class.selected]="d.date === store.selectedDate()"
              [class.future]="d.future"
              [disabled]="d.future"
              (click)="store.selectedDate.set(d.date)"
              [attr.aria-label]="d.label"
            >
              <span class="letter" [class.today]="d.date === today">{{ d.letter }}</span>
              <app-activity-rings [data]="d.rings" [size]="34" [thickness]="0.15" />
            </button>
          }
        </div>
        <button class="icon-btn" type="button" (click)="shiftWeek(7)" [disabled]="isCurrentWeek()" [attr.aria-label]="'Semaine suivante' | t">›</button>
      </section>

      @if (loading() && !entry()) {
        <div class="card skeleton"></div>
      } @else {
        <div class="stagger">
          <!-- Anneaux du jour -->
          <section class="card rings-card" [class.pressable]="canWrite()" (click)="edit()">
            @if (!entry()) {
              <div class="empty">
                <app-activity-rings [data]="rings()" [size]="150" />
                <div>
                  <div class="value-lg">{{ 'Aucune saisie' | t }}</div>
                  @if (canWrite()) {
                    <p class="muted">{{ 'Collez le résumé de Claude ou saisissez vos totaux.' | t }}</p>
                    <button class="btn" type="button">{{ 'Saisir la journée' | t }}</button>
                  } @else {
                    <p class="muted">{{ "Rien n'a été saisi ce jour-là." | t }}</p>
                  }
                </div>
              </div>
            } @else {
              <app-activity-rings [data]="rings()" [size]="168" />
              <ul class="legend">
                @for (r of ringRows(); track r.key) {
                  <li>
                    <div class="eyebrow"><i class="swatch" [style.background]="r.color"></i>{{ r.label | t }}</div>
                    <div class="value-lg">
                      <app-count-up [value]="r.value" />/{{ r.goalText }}<span class="unit">{{ r.unit }}</span>
                    </div>
                    <div class="status" [class.bad]="r.bad" [class.ok]="r.ok">{{ r.status }}</div>
                  </li>
                }
              </ul>
            }
            @if (closedCount() > 0) {
              <div class="replay-row">
                <button
                  type="button"
                  class="replay"
                  (click)="replay($event)"
                  [attr.aria-label]="'Revoir l’animation des objectifs atteints' | t"
                >
                  <span aria-hidden="true">✦</span> {{ 'Revoir l’animation' | t }}
                </button>
              </div>
            }
          </section>

          @if (motivation(); as m) {
            <section class="card coach" [class]="'tone-' + m.tone" role="status">
              <span class="coach-icon" aria-hidden="true">
                @if (m.tone === 'fire') {
                  <app-flame [intensity]="2" [size]="26" />
                } @else if (m.tone === 'ok') {
                  <svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                } @else {
                  <svg viewBox="0 0 24 24"><path d="M12 3.5 14.3 9l5.7.5-4.3 3.8 1.3 5.7L12 16l-5 3 1.3-5.7L4 9.5 9.7 9z" /></svg>
                }
              </span>
              <div>
                <div class="coach-title">{{ m.title }}</div>
                <div class="muted small">{{ m.text }}</div>
              </div>
            </section>
          }

          @if (entry(); as e) {
            <div class="grid-2 kpis">
              <section class="card burn" [style.--heat]="heat()">
                <app-flame class="burn-flame" [intensity]="burnRatio()" [size]="68" />
                <div class="eyebrow"><i class="swatch" style="background: var(--c-burned)"></i>{{ 'Actives brûlées' | t }}</div>
                <div class="value-lg"><app-count-up [value]="e.caloriesBurned" /><span class="unit">kcal</span></div>
                <div class="meter"><span [style.width.%]="pct(e.caloriesBurned, goals()?.activeCaloriesGoal)" style="background: var(--c-burned)"></span></div>
                <div class="muted small">
                  <b class="burn-level">{{ burn().label | t }}</b> · {{ '{pct} % de {goal} kcal' | t: { pct: fmt0(burnRatio() * 100), goal: fmt0(goals()?.activeCaloriesGoal) } }}
                </div>
              </section>
              <section class="card steps" [class.pressable]="canWrite()" (click)="edit()">
                <!-- Anneau du jour, comme l'anneau Bouger : il se ferme à l'objectif et fait un second tour au-delà. -->
                <div class="steps-ring" [class.closed]="(e.steps ?? 0) >= stepsGoal()">
                  <app-activity-rings [data]="stepsRing()" [size]="76" [thickness]="0.16" />
                  <svg class="steps-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <ellipse cx="8" cy="7.5" rx="2.8" ry="4" /><ellipse cx="8" cy="14.6" rx="2.2" ry="1.8" />
                    <ellipse cx="16" cy="10.5" rx="2.8" ry="4" /><ellipse cx="16" cy="17.6" rx="2.2" ry="1.8" />
                  </svg>
                </div>
                <div class="eyebrow"><i class="swatch" style="background: var(--c-steps)"></i>{{ 'Pas' | t }}</div>
                @if (e.steps != null) {
                  <div class="value-lg"><app-count-up [value]="e.steps" /><span class="unit">/ {{ fmt0(stepsGoal()) }}</span></div>
                  <div class="status small" [class.ok]="e.steps >= stepsGoal()">
                    {{ e.steps >= stepsGoal() ? ('Objectif atteint' | t) : ('Encore {n} pas' | t: { n: fmt0(stepsGoal() - e.steps) }) }}
                  </div>
                } @else {
                  <div class="value-lg dim">–</div>
                  <div class="muted small">{{ (canWrite() ? 'Touchez pour saisir vos pas' : 'Pas non saisis') | t }}</div>
                }
                <!-- Moyenne des jours de la semaine affichée où les pas ont été saisis. -->
                @if (stats()?.summary; as w) {
                  @if (w.daysWithSteps > 0) {
                    <div class="week-avg muted" [attr.title]="'Sur {n} jour(s) où les pas ont été saisis' | t: { n: w.daysWithSteps }">
                      {{ 'Moyenne semaine :' | t }} <b [class.ok]="w.avgSteps >= stepsGoal()">{{ fmt0(w.avgSteps) }} {{ 'pas/j' | t }}</b>
                    </div>
                  }
                }
              </section>
              <section class="card">
                <div class="eyebrow">{{ 'Bilan net' | t }}</div>
                <div class="value-lg"><app-count-up [value]="e.caloriesEaten - e.caloriesBurned" /><span class="unit">kcal</span></div>
                <div class="muted small">{{ 'Mangées − actives' | t }}</div>
              </section>
              @if (deficit() != null) {
                <section class="card">
                  <div class="eyebrow">{{ 'Déficit estimé' | t }}</div>
                  <div class="value-lg"><app-count-up [value]="deficit()" [signed]="true" /><span class="unit">kcal</span></div>
                  <div class="muted small">{{ '≈ {n} g de graisse' | t: { n: fmt1((deficit() ?? 0) / 7.7) } }}</div>
                </section>
              }
              <section class="card">
                <div class="eyebrow">{{ 'Série' | t }}</div>
                <div class="value-lg"><app-count-up [value]="stats()?.currentStreakDays ?? 0" /><span class="unit">{{ 'jours' | t }}</span></div>
                <div class="muted small">{{ "Jours saisis d'affilée" | t }}</div>
              </section>
              @if (stats()?.weight; as w) {
                <section class="card pressable" routerLink="/trends">
                  <div class="eyebrow">{{ 'Poids' | t }}</div>
                  <div class="value-lg"><app-count-up [value]="w.currentKg" [decimals]="1" /><span class="unit">kg</span></div>
                  <div class="muted small">{{ '{n} kg depuis le début' | t: { n: fmtSigned(w.changeSinceStartKg) } }}</div>
                </section>
              }
            </div>

            @if (achievements(); as a) {
              <h2 class="section-title">
                {{ 'Trophées' | t }}
                <a routerLink="/awards" class="btn ghost">{{ 'Tout afficher' | t }}</a>
              </h2>
              <a class="card trophies pressable" routerLink="/awards" [attr.aria-label]="'Trophées : {n} sur {total}' | t: { n: a.earnedCount, total: a.totalCount }">
                <div class="medals" aria-hidden="true">
                  @for (b of recentBadges(); track b.id) {
                    <app-medal [art]="art(b)" [size]="58" />
                  } @empty {
                    <app-medal [art]="placeholderArt" [earned]="false" [size]="58" />
                  }
                </div>
                <div class="trophy-text">
                  <div><b>{{ a.earnedCount }}</b> <span class="muted">{{ 'sur {n}' | t: { n: a.totalCount } }}</span></div>
                  @if (nextBadge(); as n) {
                    <div class="muted small">{{ 'Prochain : {title}' | t: { title: n.title } }}</div>
                    <div class="meter"><span [style.width.%]="progressPct(n)" [style.background]="art(n).to"></span></div>
                  }
                </div>
              </a>
            }

            <h2 class="section-title">{{ 'Nutriments' | t }}</h2>
            <section class="card macros">
              @for (m of macros(); track m.key) {
                <div class="macro">
                  <div class="row">
                    <span><i class="swatch" [style.background]="m.color"></i>{{ m.label | t }}</span>
                    <span>
                      <b>{{ fmt1(m.value) }}</b>
                      @if (m.goal) {
                        <span class="muted"> / {{ m.goal }} g {{ m.kind === 'min' ? 'min' : 'max' }}</span>
                      } @else {
                        <span class="muted"> g</span>
                      }
                    </span>
                  </div>
                  <div class="meter">
                    <span [style.width.%]="pct(m.value, m.goal ?? maxMacro())" [style.background]="m.color"></span>
                  </div>
                </div>
              }
            </section>

            <h2 class="section-title">
              {{ 'Repas' | t }}
              @if (canWrite()) {
                <button class="btn ghost" type="button" (click)="edit()">{{ 'Modifier' | t }}</button>
              }
            </h2>
            <section class="card">
              @if (e.description) {
                <app-meal-table [text]="e.description" />
              } @else {
                <p class="muted">{{ 'Pas de détail pour cette journée.' | t }}</p>
              }
            </section>
          }
        </div>
      }
    </main>
  `,
  styles: `
    .burn {
      grid-column: 1 / -1;
      position: relative;
      overflow: hidden;
      padding-right: 104px;
      background:
        radial-gradient(circle at 88% 22%, rgba(255, 106, 0, calc(var(--heat, 0) * 0.32)), transparent 62%),
        var(--surface);
      transition: background 0.6s var(--ease-out);
    }
    .burn-flame {
      position: absolute;
      top: 50%;
      right: 22px;
      transform: translateY(-50%);
    }
    .steps {
      grid-column: 1 / -1;
      position: relative;
      padding-right: 112px;
    }
    .week-avg {
      font-size: 12px;
      margin-top: 6px;
      white-space: nowrap;
    }
    .week-avg b {
      color: var(--text);
      font-weight: 600;
    }
    .week-avg b.ok {
      color: var(--c-steps);
    }
    .steps-ring {
      position: absolute;
      top: 50%;
      right: 18px;
      transform: translateY(-50%);
      border-radius: 50%;
      transition: filter 0.6s var(--ease-out);
    }
    .steps-ring.closed {
      filter: drop-shadow(0 0 10px rgba(100, 210, 255, 0.35));
    }
    .steps-icon {
      position: absolute;
      inset: 0;
      margin: auto;
      width: 26px;
      height: 26px;
      fill: var(--c-steps-end);
    }
    .dim {
      color: var(--text-3);
    }
    .burn-level {
      color: var(--c-burned);
      font-weight: 600;
    }
    .coach {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 12px;
    }
    .coach-icon {
      flex: none;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      background: var(--surface-2);
    }
    .coach-icon svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .tone-ok .coach-icon {
      color: var(--ok);
      background: rgba(48, 209, 88, 0.16);
    }
    .tone-info .coach-icon {
      color: #ffd60a;
      background: rgba(255, 214, 10, 0.14);
    }
    .tone-fire .coach-icon {
      background: rgba(255, 106, 0, 0.16);
    }
    .coach-title {
      font-weight: 600;
    }
    .trophies {
      display: flex;
      align-items: center;
      gap: 14px;
      color: inherit;
      text-decoration: none;
    }
    .medals {
      display: flex;
      flex: none;
    }
    .medals app-medal + app-medal {
      margin-left: -8px;
    }
    .medals app-medal {
      filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.5));
    }
    .trophy-text {
      flex: 1;
      min-width: 0;
    }
    .trophy-text b {
      font-family: var(--font-rounded);
      font-size: 22px;
    }
    .top {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
    }
    .week {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 12px 0 16px;
    }
    .days {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(7, 1fr);
    }
    .day {
      appearance: none;
      background: none;
      border: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 6px 0;
      border-radius: 12px;
      transition: background 0.25s;
    }
    .day.selected {
      background: var(--surface);
    }
    .day.future {
      opacity: 0.3;
    }
    .letter {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-2);
      width: 22px;
      height: 22px;
      line-height: 22px;
      border-radius: 50%;
    }
    .letter.today {
      background: var(--c-calories);
      color: #fff;
    }
    .rings-card {
      display: flex;
      flex-wrap: wrap;
      row-gap: 14px;
      align-items: center;
      gap: 20px;
    }
    .replay-row {
      flex-basis: 100%;
      display: flex;
      margin-bottom: -4px;
    }
    .replay {
      border: 0;
      border-radius: 999px;
      padding: 5px 11px;
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
      background: var(--surface-2);
      cursor: pointer;
    }
    .legend {
      /* Base nulle : la légende partage la ligne avec les anneaux malgré le retour à la ligne de la carte. */
      flex: 1 1 0;
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
      min-width: 0;
    }
    /* « 1 850/2 000 kcal » doit tenir à côté des anneaux, même sur un iPhone étroit. */
    .legend .value-lg {
      font-size: clamp(19px, 5.6vw, 26px);
      white-space: nowrap;
    }
    .status {
      font-size: 13px;
      color: var(--text-2);
    }
    .status.bad::before,
    .status.ok::before {
      display: inline-block;
      width: 14px;
      font-weight: 700;
    }
    .status.bad::before {
      content: '!';
      color: var(--bad);
    }
    .status.ok::before {
      content: '✓';
      color: var(--ok);
    }
    .empty {
      display: flex;
      align-items: center;
      gap: 20px;
      width: 100%;
    }
    .empty .btn {
      width: auto;
      margin-top: 4px;
    }
    .kpis {
      margin-top: 12px;
    }
    .small {
      font-size: 13px;
      margin-top: 4px;
    }
    .meter {
      height: 6px;
      border-radius: 3px;
      background: var(--surface-2);
      overflow: hidden;
      margin-top: 8px;
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: 3px;
      transition: width 1s var(--spring);
    }
    .macros {
      display: grid;
      gap: 14px;
    }
    .macro .row {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
    }
    .skeleton {
      height: 210px;
      animation: pulse 1.2s ease-in-out infinite alternate;
    }
    @keyframes pulse {
      to {
        opacity: 0.5;
      }
    }
    @media (max-width: 380px) {
      .rings-card,
      .empty {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
})
export class Summary {
  private readonly api = inject(TrackingApi);
  protected readonly store = inject(TrackingStore);
  private readonly view = inject(ViewContext);
  protected readonly canWrite = this.view.canWrite;
  private readonly achievementsStore = inject(AchievementsStore);
  protected readonly achievements = this.achievementsStore.data;
  protected readonly placeholderArt = badgeArt({ id: 'first-day', category: 'consistency' });

  protected readonly today = todayIso();
  protected readonly weekStart = signal(startOfWeek(this.store.selectedDate()));
  protected readonly weekEntries = signal<DailyEntry[]>([]);
  protected readonly stats = signal<Stats | null>(null);
  protected readonly loading = signal(true);

  protected readonly goals = this.store.goals;
  protected readonly longDate = computed(() => formatLongDay(this.store.selectedDate()).toUpperCase());
  protected readonly isCurrentWeek = computed(() => this.weekStart() === startOfWeek(this.today));

  protected readonly entry = computed(
    () => this.weekEntries().find(e => e.date === this.store.selectedDate()) ?? null,
  );
  protected readonly rings = computed(() => dayRings(this.entry(), this.goals()));
  private readonly ringsStore = inject(RingsStore);
  protected readonly closedCount = computed(() => closedGoals(this.entry(), this.goals()).length);

  protected readonly weekDays = computed(() => {
    const byDate = new Map(this.weekEntries().map(e => [e.date, e]));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(this.weekStart(), i);
      return {
        date,
        letter: formatWeekdayLetter(date),
        label: formatLongDay(date),
        future: date > this.today,
        rings: dayRings(byDate.get(date), this.goals()),
      };
    });
  });

  protected readonly ringRows = computed(() => {
    const e = this.entry();
    const g = this.goals();
    if (!e || !g) return [];
    const kcalLeft = g.dailyCaloriesMax - e.caloriesEaten;
    const protLeft = g.proteinMinG - e.proteinG;
    const fibLeft = g.fiberMinG - e.fiberG;
    return [
      {
        key: 'kcal', label: 'Calories', color: 'var(--c-calories)', unit: 'kcal',
        value: e.caloriesEaten, goalText: n0(g.dailyCaloriesMax),
        status: kcalLeft >= 0 ? tr('Reste {n} kcal', { n: n0(kcalLeft) }) : tr('Dépassement de {n} kcal', { n: n0(-kcalLeft) }),
        bad: kcalLeft < 0, ok: kcalLeft >= 0,
      },
      {
        key: 'prot', label: 'Protéines', color: 'var(--c-protein)', unit: 'g',
        value: e.proteinG, goalText: n0(g.proteinMinG),
        status: protLeft > 0 ? tr('Manque {n} g', { n: n1(protLeft) }) : tr('Objectif atteint'),
        bad: false, ok: protLeft <= 0,
      },
      {
        key: 'fib', label: 'Fibres', color: 'var(--c-fiber)', unit: 'g',
        value: e.fiberG, goalText: n0(g.fiberMinG),
        status: fibLeft > 0 ? tr('Manque {n} g', { n: n1(fibLeft) }) : tr('Objectif atteint'),
        bad: false, ok: fibLeft <= 0,
      },
    ];
  });

  protected readonly macros = computed<MacroBar[]>(() => {
    const e = this.entry();
    const g = this.goals();
    if (!e) return [];
    return [
      { key: 'p', label: 'Protéines', color: 'var(--c-protein)', value: e.proteinG, goal: g?.proteinMinG ?? null, kind: 'min' },
      { key: 'c', label: 'Glucides', color: 'var(--c-carbs)', value: e.carbsG, goal: g?.carbsMaxG ?? null, kind: 'max' },
      { key: 'l', label: 'Lipides', color: 'var(--c-fat)', value: e.fatG, goal: g?.fatMaxG ?? null, kind: 'max' },
      { key: 'f', label: 'Fibres', color: 'var(--c-fiber)', value: e.fiberG, goal: g?.fiberMinG ?? null, kind: 'min' },
    ];
  });

  protected readonly maxMacro = computed(() => Math.max(1, ...this.macros().map(m => m.value)));

  protected readonly deficit = computed(() => {
    const e = this.entry();
    const m = this.goals()?.maintenanceCalories;
    return e && m ? m + e.caloriesBurned - e.caloriesEaten : null;
  });

  /** Calories actives / objectif actif : pilote la taille et la vivacité de la flamme. */
  protected readonly burnRatio = computed(() => {
    const e = this.entry();
    const goal = this.goals()?.activeCaloriesGoal;
    return e && goal ? e.caloriesBurned / goal : 0;
  });
  protected readonly burn = computed(() => burnLevel(this.burnRatio()));
  protected readonly stepsGoal = computed(() => this.goals()?.stepsGoal ?? 10_000);
  protected readonly stepsRing = computed<Ring[]>(() => [
    { key: 'steps', label: 'Pas', value: this.entry()?.steps ?? 0, goal: this.stepsGoal(), color: STEPS_SKY.color, colorEnd: STEPS_SKY.end },
  ]);
  protected readonly heat = computed(() => Math.min(1, this.burnRatio() / 2).toFixed(2));

  protected readonly recentBadges = computed(() =>
    (this.achievements()?.badges ?? [])
      .filter(b => b.earned && b.earnedOn)
      .sort((x, y) => (y.earnedOn! > x.earnedOn! ? 1 : y.earnedOn! < x.earnedOn! ? -1 : 0))
      .slice(0, 3),
  );
  protected readonly nextBadge = computed(() =>
    (this.achievements()?.badges ?? [])
      .filter(b => !b.earned)
      .sort((x, y) => progressOf(y) - progressOf(x))[0] ?? null,
  );

  /** Une phrase qui pousse à l'action, choisie selon la journée affichée. Rien quand on consulte un autre suivi. */
  protected readonly motivation = computed<{ tone: 'fire' | 'ok' | 'info'; title: string; text: string } | null>(() => {
    if (this.view.isOther()) return null;
    const e = this.entry();
    const g = this.goals();
    const a = this.achievements();
    const isToday = this.store.selectedDate() === this.today;
    if (!e) {
      return isToday
        ? { tone: 'info', title: tr('Nouvelle journée'), text: tr('Saisissez vos repas pour remplir les anneaux et garder votre série.') }
        : null;
    }
    const perfect = !!g && e.caloriesEaten > 0 && e.caloriesEaten <= g.dailyCaloriesMax && e.proteinG >= g.proteinMinG && e.fiberG >= g.fiberMinG;
    const r = this.burnRatio();
    if (perfect && r >= 1) return { tone: 'ok', title: tr('Journée parfaite'), text: tr("Les trois anneaux sont fermés et l'objectif actif est atteint.") };
    if (r >= 2) return { tone: 'fire', title: tr(burnLevel(r).label), text: tr('{n} % de votre objectif actif. Vous êtes en feu !', { n: n0(r * 100) }) };
    if (perfect) return { tone: 'ok', title: tr('Anneaux fermés'), text: tr('Calories, protéines et fibres : les trois objectifs sont tenus.') };
    const near = (a?.badges ?? []).filter(b => !b.earned && progressOf(b) >= 0.6).sort((x, y) => progressOf(y) - progressOf(x))[0];
    if (near) return { tone: 'info', title: tr('Bientôt « {title} »', { title: near.title }), text: tr('{rest} pour décrocher ce trophée.', { rest: remainingText(near) }) };
    if (a && a.currentStreak >= 3 && isToday) return { tone: 'fire', title: tr('Série de {n} jours', { n: a.currentStreak }), text: tr('Revenez demain pour la prolonger.') };
    if (g) {
      const burnLeft = g.activeCaloriesGoal - e.caloriesBurned;
      if (burnLeft > 0) return { tone: 'info', title: tr('Allumez la flamme'), text: tr('Encore {n} kcal actives pour atteindre votre objectif.', { n: n0(burnLeft) }) };
      const stepsLeft = g.stepsGoal - (e.steps ?? 0);
      if (stepsLeft > 0 && isToday) return { tone: 'info', title: tr('En marche'), text: tr('Encore {n} pas pour atteindre vos {goal} pas.', { n: n0(stepsLeft), goal: n0(g.stepsGoal) }) };
      const protLeft = g.proteinMinG - e.proteinG;
      if (protLeft > 0) return { tone: 'info', title: tr('Presque'), text: tr("Encore {n} g de protéines pour fermer l'anneau Protéines.", { n: n1(protLeft) }) };
    }
    return null;
  });

  protected art = badgeArt;
  protected progressPct = (b: Parameters<typeof progressOf>[0]) => Math.round(progressOf(b) * 100);

  protected fmt0 = n0;
  protected fmt1 = n1;
  protected fmtSigned = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${n1(Math.abs(v))}`);
  protected pct = (v: number, goal: number | null | undefined) => (goal ? Math.min(100, (v / goal) * 100) : 0);

  constructor() {
    this.store.loadGoals();

    // Recharge à chaque changement de semaine ou après une saisie.
    effect(onCleanup => {
      const from = this.weekStart();
      this.store.revision();
      this.loading.set(true);
      const sub = forkJoin({
        entries: this.api.getEntries(from, addDays(from, 6)),
        stats: this.api.getStats('week', from, this.today),
      }).subscribe({
        next: ({ entries, stats }) => {
          this.weekEntries.set(entries);
          this.stats.set(stats);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
      onCleanup(() => sub.unsubscribe());
    });

    // Anneaux fermés depuis la dernière visite : place à l'animation.
    effect(() => {
      const entries = this.weekEntries();
      const goals = this.goals();
      if (!this.loading()) untracked(() => this.ringsStore.check(entries, goals));
    });

    // Garde la bande de semaine alignée sur le jour sélectionné.
    effect(() => {
      const ws = startOfWeek(this.store.selectedDate());
      if (ws !== this.weekStart()) this.weekStart.set(ws);
    });
  }

  protected shiftWeek(days: number): void {
    const next = addDays(this.store.selectedDate(), days);
    this.store.selectedDate.set(next > this.today ? this.today : next);
  }

  protected replay(event: Event): void {
    event.stopPropagation();
    const e = this.entry();
    const g = this.goals();
    if (e && g) this.ringsStore.replay(e, g);
  }

  protected edit(): void {
    this.store.openEditor(this.store.selectedDate());
  }
}
