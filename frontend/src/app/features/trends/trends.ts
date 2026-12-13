import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Goals, PersonalRecord, Stats, StatsBucket, StatsPeriod } from '../../core/api/models';
import { AchievementsStore } from '../../core/achievements-store';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { TPipe, lang, tr } from '../../core/i18n/i18n';
import {
  addMonths,
  addDays,
  formatDayFull,
  formatMonth,
  formatMonthLetter,
  formatMonthShort,
  formatShortDay,
  formatWeekdayLetter,
  fromIso,
  n0,
  n1,
  todayIso,
} from '../../core/util/dates';
import { BarChart, BarPoint } from '../../shared/bar-chart';
import { Kpi, KpiCard } from './kpi-card';
import { MacroCard } from './macro-card';
import { RecordCard } from '../../shared/record-card';
import { SegmentOption, SegmentedControl } from '../../shared/segmented-control';
import { AccountSwitcher } from '../../shared/account-switcher';

type MetricKey = 'eaten' | 'burned' | 'steps' | 'protein' | 'carbs' | 'fat' | 'fiber';

interface Metric {
  key: MetricKey;
  label: string;
  color: string;
  unit: string;
  decimals: number;
  value: (b: StatsBucket) => number;
  avg: (s: Stats) => number;
  goal: (g: Goals | null) => number | null;
  goalLabel: string;
}

const METRICS: Metric[] = [
  {
    key: 'eaten',
    label: 'Calories',
    color: 'var(--c-calories)',
    unit: 'kcal',
    decimals: 0,
    value: (b) => b.caloriesEaten,
    avg: (s) => s.summary.avgCaloriesEaten,
    goal: (g) => g?.dailyCaloriesMax ?? null,
    goalLabel: 'Plafond',
  },
  {
    key: 'burned',
    label: 'Actives',
    color: 'var(--c-burned)',
    unit: 'kcal',
    decimals: 0,
    value: (b) => b.caloriesBurned,
    avg: (s) => s.summary.avgCaloriesBurned,
    goal: (g) => g?.activeCaloriesGoal ?? null,
    goalLabel: 'Objectif',
  },
  {
    key: 'steps',
    label: 'Pas',
    color: 'var(--c-steps)',
    unit: 'pas',
    decimals: 0,
    value: (b) => b.steps,
    avg: (s) => s.summary.avgSteps,
    goal: (g) => g?.stepsGoal ?? null,
    goalLabel: 'Objectif',
  },
  {
    key: 'protein',
    label: 'Protéines',
    color: 'var(--c-protein)',
    unit: 'g',
    decimals: 1,
    value: (b) => b.proteinG,
    avg: (s) => s.summary.avgProteinG,
    goal: (g) => g?.proteinMinG ?? null,
    goalLabel: 'Minimum',
  },
  {
    key: 'carbs',
    label: 'Glucides',
    color: 'var(--c-carbs)',
    unit: 'g',
    decimals: 1,
    value: (b) => b.carbsG,
    avg: (s) => s.summary.avgCarbsG,
    goal: (g) => g?.carbsMaxG ?? null,
    goalLabel: 'Plafond',
  },
  {
    key: 'fat',
    label: 'Lipides',
    color: 'var(--c-fat)',
    unit: 'g',
    decimals: 1,
    value: (b) => b.fatG,
    avg: (s) => s.summary.avgFatG,
    goal: (g) => g?.fatMaxG ?? null,
    goalLabel: 'Plafond',
  },
  {
    key: 'fiber',
    label: 'Fibres',
    color: 'var(--c-fiber)',
    unit: 'g',
    decimals: 1,
    value: (b) => b.fiberG,
    avg: (s) => s.summary.avgFiberG,
    goal: (g) => g?.fiberMinG ?? null,
    goalLabel: 'Minimum',
  },
];

const PERIODS: SegmentOption<StatsPeriod>[] = [
  { value: 'week', label: 'S' },
  { value: 'month', label: 'M' },
  { value: 'sixMonths', label: '6M' },
  { value: 'year', label: 'A' },
];

const PERIODS_EN: SegmentOption<StatsPeriod>[] = [
  { value: 'week', label: 'W' },
  { value: 'month', label: 'M' },
  { value: 'sixMonths', label: '6M' },
  { value: 'year', label: 'Y' },
];

const PREVIOUS: Record<StatsPeriod, string> = {
  week: 'vs sem. préc.',
  month: 'vs mois préc.',
  sixMonths: 'vs 6 mois préc.',
  year: 'vs an préc.',
};

/** Ordre des records sur la page : pas, calories actives et régularité d'abord. */
const RECORD_ORDER = [
  'max-steps',
  'max-burn',
  'longest-streak',
  'best-week-steps',
  'best-week-burn',
  'longest-steps-streak',
  'longest-perfect',
  'best-deficit',
  'lowest-weight',
];

/** Même date, une période plus tôt ou plus tard. */
function shift(anchor: string, period: StatsPeriod, dir: -1 | 1): string {
  switch (period) {
    case 'week':
      return addDays(anchor, 7 * dir);
    case 'month':
      return addMonths(anchor, dir);
    case 'sixMonths':
      return addMonths(anchor, 6 * dir);
    case 'year':
      return addMonths(anchor, 12 * dir);
  }
}

@Component({
  selector: 'app-trends',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SegmentedControl, BarChart, KpiCard, MacroCard, RecordCard, RouterLink, TPipe, AccountSwitcher],
  template: `
    <main class="page">
      <header class="page-head">
        <h1 class="large-title">{{ 'Tendances' | t }}</h1>
        <app-account-switcher />
      </header>

      <app-segmented-control [options]="periods()" [(value)]="period" />

      <div class="nav">
        <button
          class="icon-btn"
          type="button"
          (click)="move(-1)"
          [attr.aria-label]="'Période précédente' | t"
        >
          ‹
        </button>
        <span class="range">{{ rangeLabel() }}</span>
        <button
          class="icon-btn"
          type="button"
          (click)="move(1)"
          [disabled]="isCurrent()"
          [attr.aria-label]="'Période suivante' | t"
        >
          ›
        </button>
      </div>

      <div class="chips" role="tablist" [attr.aria-label]="'Mesure affichée' | t">
        @for (m of metrics; track m.key) {
          <button
            type="button"
            role="tab"
            class="chip"
            [class.on]="m.key === metricKey()"
            [attr.aria-selected]="m.key === metricKey()"
            (click)="metricKey.set(m.key)"
          >
            <i class="swatch" [style.background]="m.color"></i>{{ m.label | t }}
          </button>
        }
      </div>

      @if (stats(); as s) {
        <section class="card chart-card" [class.loading]="loading()">
          <app-bar-chart
            [points]="barPoints()"
            [color]="metric().color"
            [unit]="metric().unit | t"
            [decimals]="metric().decimals"
            [goal]="metric().goal(goals())"
            [goalLabel]="metric().goalLabel | t"
            [valueLabel]="
              (metric().label | t) + (s.granularity === 'day' ? '' : ' · ' + ('moyenne/jour' | t))
            "
            [summaryLabel]="'Moyenne par jour saisi' | t"
            [summaryValue]="s.summary.daysLogged ? metric().avg(s) : null"
            [rangeLabel]="rangeLabel()"
          />
        </section>

        @if (records().length) {
          <h2 class="section-title">{{ 'Records personnels' | t }}</h2>
          <div class="grid-2 grid-3-md" role="list">
            @for (r of records(); track r.id) {
              <app-record-card [record]="r" [fresh]="inPeriod(r, s)" />
            }
          </div>
        }

        @if (s.summary.daysLogged) {
          <h2 class="section-title">{{ 'Répartition des calories' | t }}</h2>
          <app-macro-card [summary]="s.summary" [goals]="goals()" />
        }

        <h2 class="section-title">
          {{ 'Points clés' | t }}
          <small>{{
            '{n} / {total} jours saisis'
              | t: { n: s.summary.daysLogged, total: s.summary.daysInPeriod }
          }}</small>
        </h2>
        <!-- Recréées à chaque période : les animations d'entrée se rejouent quand on change de semaine ou de mois. -->
        @for (round of [s.from + s.period]; track round) {
          <div class="grid-2 grid-3-md">
            @for (k of kpis(); track k.key; let i = $index) {
              <app-kpi-card [kpi]="k" [style.--i]="i" />
            }
          </div>
        }

        @if (s.weight; as w) {
          <h2 class="section-title">{{ 'Poids' | t }}</h2>
          <!-- Le suivi complet (historique, scan corporel, composition) a sa propre page. -->
          <a class="card weight-link" routerLink="/weight">
            <span class="w-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                <path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z" />
              </svg>
            </span>
            <span class="w-text">
              <b>{{ w.currentKg != null ? fmt1(w.currentKg) + ' kg' : ('Aucune pesée' | t) }}</b>
              @if (w.periodChangeKg != null) {
                <span class="muted">{{
                  '{n} kg sur la période' | t: { n: signed(w.periodChangeKg) }
                }}</span>
              } @else {
                <span class="muted">{{ 'Historique, scan corporel et composition' | t }}</span>
              }
            </span>
            <span class="chev" aria-hidden="true">›</span>
          </a>
        }
      } @else {
        <section class="card skeleton"></section>
      }
    </main>
  `,
  styles: `
    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 14px 0 10px;
    }
    .range {
      font-weight: 600;
    }
    .chips {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 2px 0 12px;
      scrollbar-width: none;
    }
    .chip {
      appearance: none;
      border: 0;
      background: var(--surface);
      color: var(--text-2);
      border-radius: 999px;
      padding: 7px 12px;
      font-size: 14px;
      white-space: nowrap;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      transition:
        background 0.2s,
        color 0.2s,
        transform 0.25s var(--spring);
    }
    .chip:active {
      transform: scale(0.95);
    }
    .chip.on {
      background: var(--surface-3);
      color: var(--text);
      font-weight: 600;
    }
    .chart-card {
      transition: opacity 0.2s;
    }
    .chart-card.loading {
      opacity: 0.6;
    }
    .small {
      font-size: 13px;
      margin-top: 4px;
    }
    .skeleton {
      height: 320px;
    }
    .weight-link {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--text);
      transition: transform 0.3s var(--spring);
    }
    .weight-link:active {
      transform: scale(0.98);
    }
    .w-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: rgba(255, 138, 61, 0.16);
      color: #ff8a3d;
    }
    .w-icon svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linejoin: round;
    }
    .w-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .w-text b {
      font-family: var(--font-rounded);
      font-size: 19px;
    }
    .w-text .muted {
      font-size: 13px;
    }
    .chev {
      font-size: 24px;
      color: var(--text-3);
    }
  `,
})
export class Trends {
  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);
  private readonly achievements = inject(AchievementsStore);

  protected readonly metrics = METRICS;
  protected readonly periods = computed(() => (lang() === 'en' ? PERIODS_EN : PERIODS));
  protected readonly today = todayIso();

  protected readonly period = signal<StatsPeriod>('week');
  protected readonly anchor = signal(this.today);
  protected readonly metricKey = signal<MetricKey>('eaten');
  protected readonly stats = signal<Stats | null>(null);
  /** Période précédente, pour l'évolution des moyennes. */
  protected readonly previous = signal<Stats | null>(null);
  protected readonly loading = signal(false);

  protected readonly goals = this.store.goals;
  /** Records de tout l'historique, calculés avec les trophées. */
  protected readonly records = computed(() => {
    const list = this.achievements.data()?.records ?? [];
    const rank = (r: PersonalRecord) => {
      const i = RECORD_ORDER.indexOf(r.id);
      return i < 0 ? RECORD_ORDER.length : i;
    };
    return [...list].sort((a, b) => rank(a) - rank(b));
  });
  protected readonly metric = computed(() => METRICS.find((m) => m.key === this.metricKey())!);

  protected readonly isCurrent = computed(() => {
    const s = this.stats();
    return !s || s.to >= this.today;
  });

  protected readonly rangeLabel = computed(() => {
    const s = this.stats();
    if (!s) return '';
    switch (s.period) {
      case 'week':
        return `${formatShortDay(s.from)} – ${formatDayFull(s.to)}`;
      case 'month':
        return formatMonth(s.from);
      case 'sixMonths':
        return `${formatMonthShort(s.from)} – ${formatMonth(s.to).toLowerCase()}`;
      case 'year':
        return `${fromIso(s.from).getFullYear()}`;
    }
  });

  private bucketTitle(b: StatsBucket, s: Stats): string {
    switch (s.granularity) {
      case 'day':
        return formatDayFull(b.start);
      case 'week':
        return `${formatShortDay(b.start)} – ${formatShortDay(b.end)}`;
      case 'month':
        return formatMonth(b.start);
    }
  }

  private axisLabel(b: StatsBucket, i: number, s: Stats): string {
    if (s.period === 'week') return formatWeekdayLetter(b.start);
    if (s.period === 'month') {
      const day = fromIso(b.start).getDate();
      return [1, 8, 15, 22, 29].includes(day) ? `${day}` : '';
    }
    if (s.period === 'sixMonths') {
      const prev = s.buckets[i - 1];
      const m = fromIso(b.start).getMonth();
      return !prev || fromIso(prev.start).getMonth() !== m ? formatMonthShort(b.start) : '';
    }
    return formatMonthLetter(b.start);
  }

  protected readonly barPoints = computed<BarPoint[]>(() => {
    const s = this.stats();
    if (!s) return [];
    const m = this.metric();
    return s.buckets.map((b, i) => ({
      key: b.start,
      axisLabel: this.axisLabel(b, i, s),
      title:
        this.bucketTitle(b, s) +
        (s.granularity !== 'day' && b.daysLogged
          ? ` · ${tr('{n} j saisis', { n: b.daysLogged })}`
          : ''),
      value: m.value(b),
      hasData: b.daysLogged > 0,
    }));
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const s = this.stats();
    const g = this.goals();
    if (!s) return [];
    const sum = s.summary;
    const prev = this.previous()?.summary;
    const logged = sum.daysLogged;
    const ratio = (v: number) => (logged ? v / logged : 0);
    const series = (f: (b: StatsBucket) => number) =>
      s.buckets.map((b) => (b.daysLogged ? f(b) : null));
    const vs = tr(PREVIOUS[s.period]);
    const d = tr('j');

    /** Évolution par rapport à la période précédente, verte si elle va dans le bon sens. */
    const delta = (
      cur: number,
      before: number | undefined,
      better: 'low' | 'high',
    ): Kpi['delta'] => {
      if (!prev?.daysLogged || !before) return null;
      const pct = ((cur - before) / Math.abs(before)) * 100;
      if (Math.abs(pct) < 0.5) return { pct: 0, good: true, label: vs };
      return { pct, good: better === 'high' ? pct > 0 : pct < 0, label: vs };
    };

    const items: Kpi[] = [
      {
        key: 'cap',
        icon: 'cap',
        label: tr('Sous le plafond'),
        value: sum.daysUnderCalorieMax,
        unit: `/ ${logged} ${d}`,
        hint: `≤ ${n0(g?.dailyCaloriesMax)} kcal`,
        ratio: ratio(sum.daysUnderCalorieMax),
        color: 'var(--c-calories)',
      },
      {
        key: 'protein',
        icon: 'protein',
        label: tr('Protéines atteintes'),
        value: sum.daysProteinGoalMet,
        unit: `/ ${logged} ${d}`,
        hint: `≥ ${n0(g?.proteinMinG)} g`,
        ratio: ratio(sum.daysProteinGoalMet),
        color: 'var(--c-protein)',
      },
      {
        key: 'fiber',
        icon: 'fiber',
        label: tr('Fibres atteintes'),
        value: sum.daysFiberGoalMet,
        unit: `/ ${logged} ${d}`,
        hint: `≥ ${n0(g?.fiberMinG)} g`,
        ratio: ratio(sum.daysFiberGoalMet),
        color: 'var(--c-fiber)',
      },
      {
        key: 'burn-goal',
        icon: 'flame',
        label: tr('Objectif actif'),
        value: sum.daysBurnGoalMet,
        unit: `/ ${logged} ${d}`,
        hint: `≥ ${n0(g?.activeCaloriesGoal)} kcal`,
        ratio: ratio(sum.daysBurnGoalMet),
        color: 'var(--c-burned)',
      },
      {
        key: 'steps-goal',
        icon: 'steps',
        label: tr('Objectif de pas'),
        value: sum.daysStepsGoalMet,
        unit: `/ ${sum.daysWithSteps} ${d}`,
        hint: `≥ ${n0(g?.stepsGoal)} ${tr('pas')}`,
        ratio: sum.daysWithSteps ? sum.daysStepsGoalMet / sum.daysWithSteps : 0,
        color: 'var(--c-steps)',
      },
      // Moyennes par jour saisi (pas : par jour où ils ont été saisis) ; le total de la période passe en légende.
      {
        key: 'avg-eaten',
        icon: 'fork',
        label: tr('Moyenne mangée'),
        value: sum.avgCaloriesEaten,
        unit: tr('kcal/j'),
        hint: tr('{n} kcal au total', { n: n0(sum.totalCaloriesEaten) }),
        color: 'var(--c-calories)',
        spark: {
          values: series((b) => b.caloriesEaten),
          goal: g?.dailyCaloriesMax ?? null,
          better: 'low',
        },
        delta: delta(sum.avgCaloriesEaten, prev?.avgCaloriesEaten, 'low'),
      },
      {
        key: 'avg-burned',
        icon: 'flame',
        label: tr('Moyenne brûlée'),
        value: sum.avgCaloriesBurned,
        unit: tr('kcal/j'),
        hint: tr('{n} kcal au total', { n: n0(sum.totalCaloriesBurned) }),
        color: 'var(--c-burned)',
        spark: {
          values: series((b) => b.caloriesBurned),
          goal: g?.activeCaloriesGoal ?? null,
          better: 'high',
        },
        delta: delta(sum.avgCaloriesBurned, prev?.avgCaloriesBurned, 'high'),
      },
      {
        key: 'avg-steps',
        icon: 'steps',
        label: tr('Moyenne de pas'),
        value: sum.avgSteps,
        unit: tr('pas/j'),
        hint: tr('{n} pas au total', { n: n0(sum.totalSteps) }),
        color: 'var(--c-steps)',
        spark: {
          values: s.buckets.map((b) => b.steps || null),
          goal: g?.stepsGoal ?? null,
          better: 'high',
        },
        delta: delta(sum.avgSteps, prev?.avgSteps, 'high'),
      },
      {
        key: 'net',
        icon: 'balance',
        label: tr('Bilan net moyen'),
        value: sum.avgNetCalories,
        unit: 'kcal',
        hint: tr('Mangées − actives, par jour'),
        color: 'var(--c-carbs)',
        spark: { values: series((b) => Math.max(0, b.netCalories)), goal: null, better: 'low' },
        delta: delta(sum.avgNetCalories, prev?.avgNetCalories, 'low'),
      },
    ];
    if (sum.estimatedDeficitKcal != null) {
      items.push({
        key: 'deficit',
        icon: 'down',
        label: tr('Déficit estimé'),
        value: sum.estimatedDeficitKcal,
        unit: 'kcal',
        signed: true,
        hint: tr('≈ {n} kg de graisse', { n: n1(sum.estimatedFatLossKg) }),
        color: 'var(--ok)',
      });
    }
    items.push({
      key: 'streak',
      icon: 'streak',
      label: tr('Série en cours'),
      value: s.currentStreakDays,
      unit: tr('jours'),
      hint: tr("Jours saisis d'affilée"),
      color: '#ff9f0a',
    });
    return items;
  });

  /** Record établi sur la période affichée (semaine du record : son lundi). */
  protected inPeriod = (r: PersonalRecord, s: Stats) => !!r.date && r.date >= s.from && r.date <= s.to;

  protected fmt1 = n1;
  protected signed = (v: number) => {
    const r = Math.round(v * 10) / 10;
    return `${r > 0 ? '+' : r < 0 ? '−' : ''}${n1(Math.abs(r))}`;
  };

  constructor() {
    this.store.loadGoals();
    effect((onCleanup) => {
      const period = this.period();
      const anchor = this.anchor();
      this.store.revision();
      this.loading.set(true);
      const sub = forkJoin({
        current: this.api.getStats(period, anchor, this.today),
        previous: this.api
          .getStats(period, shift(anchor, period, -1), this.today)
          .pipe(catchError(() => of(null))),
      }).subscribe({
        next: ({ current, previous }) => {
          this.previous.set(previous);
          this.stats.set(current);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected move(dir: -1 | 1): void {
    const next = shift(this.anchor(), this.period(), dir);
    this.anchor.set(next > this.today ? this.today : next);
  }
}
