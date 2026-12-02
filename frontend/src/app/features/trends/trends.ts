import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Goals, Stats, StatsBucket, StatsPeriod } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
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
  signed1,
  todayIso,
} from '../../core/util/dates';
import { BarChart, BarPoint } from '../../shared/bar-chart';
import { Kpi, KpiCard } from './kpi-card';
import { CountUp } from '../../shared/count-up';
import { LineChart, LinePoint } from '../../shared/line-chart';
import { SegmentOption, SegmentedControl } from '../../shared/segmented-control';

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
  { key: 'eaten', label: 'Calories', color: 'var(--c-calories)', unit: 'kcal', decimals: 0, value: b => b.caloriesEaten, avg: s => s.summary.avgCaloriesEaten, goal: g => g?.dailyCaloriesMax ?? null, goalLabel: 'Plafond' },
  { key: 'burned', label: 'Actives', color: 'var(--c-burned)', unit: 'kcal', decimals: 0, value: b => b.caloriesBurned, avg: s => s.summary.avgCaloriesBurned, goal: g => g?.activeCaloriesGoal ?? null, goalLabel: 'Objectif' },
  { key: 'steps', label: 'Pas', color: 'var(--c-steps)', unit: 'pas', decimals: 0, value: b => b.steps, avg: s => s.summary.avgSteps, goal: g => g?.stepsGoal ?? null, goalLabel: 'Objectif' },
  { key: 'protein', label: 'Protéines', color: 'var(--c-protein)', unit: 'g', decimals: 1, value: b => b.proteinG, avg: s => s.summary.avgProteinG, goal: g => g?.proteinMinG ?? null, goalLabel: 'Minimum' },
  { key: 'carbs', label: 'Glucides', color: 'var(--c-carbs)', unit: 'g', decimals: 1, value: b => b.carbsG, avg: s => s.summary.avgCarbsG, goal: g => g?.carbsMaxG ?? null, goalLabel: 'Plafond' },
  { key: 'fat', label: 'Lipides', color: 'var(--c-fat)', unit: 'g', decimals: 1, value: b => b.fatG, avg: s => s.summary.avgFatG, goal: g => g?.fatMaxG ?? null, goalLabel: 'Plafond' },
  { key: 'fiber', label: 'Fibres', color: 'var(--c-fiber)', unit: 'g', decimals: 1, value: b => b.fiberG, avg: s => s.summary.avgFiberG, goal: g => g?.fiberMinG ?? null, goalLabel: 'Minimum' },
];

const PERIODS: SegmentOption<StatsPeriod>[] = [
  { value: 'week', label: 'S' },
  { value: 'month', label: 'M' },
  { value: 'sixMonths', label: '6M' },
  { value: 'year', label: 'A' },
];

const PREVIOUS: Record<StatsPeriod, string> = {
  week: 'vs sem. préc.',
  month: 'vs mois préc.',
  sixMonths: 'vs 6 mois préc.',
  year: 'vs an préc.',
};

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
  imports: [SegmentedControl, BarChart, LineChart, CountUp, KpiCard],
  template: `
    <main class="page">
      <h1 class="large-title">Tendances</h1>

      <app-segmented-control [options]="periods" [(value)]="period" />

      <div class="nav">
        <button class="icon-btn" type="button" (click)="move(-1)" aria-label="Période précédente">‹</button>
        <span class="range">{{ rangeLabel() }}</span>
        <button class="icon-btn" type="button" (click)="move(1)" [disabled]="isCurrent()" aria-label="Période suivante">›</button>
      </div>

      <div class="chips" role="tablist" aria-label="Mesure affichée">
        @for (m of metrics; track m.key) {
          <button
            type="button"
            role="tab"
            class="chip"
            [class.on]="m.key === metricKey()"
            [attr.aria-selected]="m.key === metricKey()"
            (click)="metricKey.set(m.key)"
          >
            <i class="swatch" [style.background]="m.color"></i>{{ m.label }}
          </button>
        }
      </div>

      @if (stats(); as s) {
        <section class="card chart-card" [class.loading]="loading()">
          <app-bar-chart
            [points]="barPoints()"
            [color]="metric().color"
            [unit]="metric().unit"
            [decimals]="metric().decimals"
            [goal]="metric().goal(goals())"
            [goalLabel]="metric().goalLabel"
            [valueLabel]="metric().label + (s.granularity === 'day' ? '' : ' · moyenne/jour')"
            summaryLabel="Moyenne par jour saisi"
            [summaryValue]="s.summary.daysLogged ? metric().avg(s) : null"
            [rangeLabel]="rangeLabel()"
          />
        </section>

        <h2 class="section-title">Points clés <small>{{ s.summary.daysLogged }} / {{ s.summary.daysInPeriod }} jours saisis</small></h2>
        <!-- Recréées à chaque période : les animations d'entrée se rejouent quand on change de semaine ou de mois. -->
        @for (round of [s.from + s.period]; track round) {
          <div class="grid-2 grid-3-md">
            @for (k of kpis(); track k.key; let i = $index) {
              <app-kpi-card [kpi]="k" [style.--i]="i" />
            }
          </div>
        }

        @if (macroSplit(); as split) {
          <h2 class="section-title">Répartition des calories</h2>
          <section class="card">
            <div class="split" role="img" [attr.aria-label]="splitLabel()">
              @for (m of split; track m.key) {
                <span [style.flex-grow]="m.pct" [style.background]="m.color"></span>
              }
            </div>
            <ul class="split-legend">
              @for (m of split; track m.key) {
                <li>
                  <i class="swatch" [style.background]="m.color"></i>{{ m.label }}
                  <b>{{ m.pct }} %</b>
                  <span class="muted">{{ fmt1(m.grams) }} g/j</span>
                </li>
              }
            </ul>
          </section>
        }

        @if (s.weight; as w) {
          <h2 class="section-title">Poids</h2>
          <section class="card">
            <div class="weight-head">
              <div>
                <div class="eyebrow">Actuel</div>
                <div class="value-xl"><app-count-up [value]="w.currentKg" [decimals]="1" /><span class="unit">kg</span></div>
              </div>
              <div>
                <div class="eyebrow">Depuis le début</div>
                <div class="value-lg">{{ signed(w.changeSinceStartKg) }}<span class="unit">kg</span></div>
              </div>
              <div>
                <div class="eyebrow">Sur la période</div>
                <div class="value-lg">{{ signed(w.periodChangeKg) }}<span class="unit">kg</span></div>
              </div>
            </div>
            @if (w.progressToTargetPct != null) {
              <div class="target-row muted small">
                <span>{{ fmt1(w.initialKg) }} kg</span>
                <span>{{ fmt0(w.progressToTargetPct) }} % vers l'objectif</span>
                <span>{{ fmt1(w.targetKg) }} kg</span>
              </div>
              <div class="meter big"><span [style.width.%]="w.progressToTargetPct" style="background: var(--ok)"></span></div>
            }
            @if (hasWeightPoints()) {
              <app-line-chart [points]="weightPoints()" [target]="w.targetKg" />
              @if (w.targetKg) {
                <div class="legend muted"><span class="dash"></span>Objectif : {{ fmt1(w.targetKg) }} kg</div>
              }
            } @else {
              <p class="muted small">Aucune pesée sur cette période. Ajoutez votre poids depuis l'écran de saisie d'une journée.</p>
            }
          </section>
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
    .meter {
      height: 6px;
      border-radius: 3px;
      background: var(--surface-2);
      overflow: hidden;
      margin-top: 8px;
    }
    .meter.big {
      height: 8px;
      margin-bottom: 14px;
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: 3px;
      transition: width 1s var(--spring);
    }
    .split {
      display: flex;
      gap: 2px;
      height: 14px;
      border-radius: 7px;
      overflow: hidden;
    }
    .split span {
      flex-basis: 0;
      transition: flex-grow 0.8s var(--spring);
    }
    .split-legend {
      list-style: none;
      padding: 0;
      margin: 14px 0 0;
      display: grid;
      gap: 8px;
      font-size: 15px;
    }
    .split-legend li {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .split-legend b {
      margin-left: auto;
    }
    .split-legend .muted {
      width: 84px;
      text-align: right;
      font-size: 13px;
    }
    .weight-head {
      display: grid;
      grid-template-columns: 1.3fr 1fr 1fr;
      gap: 8px;
      align-items: end;
      margin-bottom: 14px;
    }
    .target-row {
      display: flex;
      justify-content: space-between;
    }
    .legend {
      font-size: 13px;
      margin-top: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .dash {
      width: 16px;
      border-top: 1.5px dashed var(--text);
      opacity: 0.6;
    }
    .skeleton {
      height: 320px;
    }
  `,
})
export class Trends {
  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);

  protected readonly metrics = METRICS;
  protected readonly periods = PERIODS;
  protected readonly today = todayIso();

  protected readonly period = signal<StatsPeriod>('week');
  protected readonly anchor = signal(this.today);
  protected readonly metricKey = signal<MetricKey>('eaten');
  protected readonly stats = signal<Stats | null>(null);
  /** Période précédente, pour l'évolution des moyennes. */
  protected readonly previous = signal<Stats | null>(null);
  protected readonly loading = signal(false);

  protected readonly goals = this.store.goals;
  protected readonly metric = computed(() => METRICS.find(m => m.key === this.metricKey())!);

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
      title: this.bucketTitle(b, s) + (s.granularity !== 'day' && b.daysLogged ? ` · ${b.daysLogged} j saisis` : ''),
      value: m.value(b),
      hasData: b.daysLogged > 0,
    }));
  });

  protected readonly weightPoints = computed<LinePoint[]>(() => {
    const s = this.stats();
    if (!s) return [];
    return s.buckets.map((b, i) => ({
      key: b.start,
      axisLabel: this.axisLabel(b, i, s),
      title: this.bucketTitle(b, s),
      value: b.weightKg,
    }));
  });

  protected readonly hasWeightPoints = computed(() => this.weightPoints().some(p => p.value != null));

  protected readonly kpis = computed<Kpi[]>(() => {
    const s = this.stats();
    const g = this.goals();
    if (!s) return [];
    const sum = s.summary;
    const prev = this.previous()?.summary;
    const logged = sum.daysLogged;
    const ratio = (v: number) => (logged ? v / logged : 0);
    const series = (f: (b: StatsBucket) => number) => s.buckets.map(b => (b.daysLogged ? f(b) : null));
    const vs = PREVIOUS[s.period];

    /** Évolution par rapport à la période précédente, verte si elle va dans le bon sens. */
    const delta = (cur: number, before: number | undefined, better: 'low' | 'high'): Kpi['delta'] => {
      if (!prev?.daysLogged || !before) return null;
      const pct = ((cur - before) / Math.abs(before)) * 100;
      if (Math.abs(pct) < 0.5) return { pct: 0, good: true, label: vs };
      return { pct, good: better === 'high' ? pct > 0 : pct < 0, label: vs };
    };

    const items: Kpi[] = [
      { key: 'cap', icon: 'cap', label: 'Sous le plafond', value: sum.daysUnderCalorieMax, unit: `/ ${logged} j`, hint: `≤ ${n0(g?.dailyCaloriesMax)} kcal`, ratio: ratio(sum.daysUnderCalorieMax), color: 'var(--c-calories)' },
      { key: 'protein', icon: 'protein', label: 'Protéines atteintes', value: sum.daysProteinGoalMet, unit: `/ ${logged} j`, hint: `≥ ${n0(g?.proteinMinG)} g`, ratio: ratio(sum.daysProteinGoalMet), color: 'var(--c-protein)' },
      { key: 'fiber', icon: 'fiber', label: 'Fibres atteintes', value: sum.daysFiberGoalMet, unit: `/ ${logged} j`, hint: `≥ ${n0(g?.fiberMinG)} g`, ratio: ratio(sum.daysFiberGoalMet), color: 'var(--c-fiber)' },
      { key: 'burn-goal', icon: 'flame', label: 'Objectif actif', value: sum.daysBurnGoalMet, unit: `/ ${logged} j`, hint: `≥ ${n0(g?.activeCaloriesGoal)} kcal`, ratio: ratio(sum.daysBurnGoalMet), color: 'var(--c-burned)' },
      { key: 'steps-goal', icon: 'steps', label: 'Objectif de pas', value: sum.daysStepsGoalMet, unit: `/ ${sum.daysWithSteps} j`, hint: `≥ ${n0(g?.stepsGoal)} pas`, ratio: sum.daysWithSteps ? sum.daysStepsGoalMet / sum.daysWithSteps : 0, color: 'var(--c-steps)' },
      // Moyennes par jour saisi (pas : par jour où ils ont été saisis) ; le total de la période passe en légende.
      {
        key: 'avg-eaten', icon: 'fork', label: 'Moyenne mangée', value: sum.avgCaloriesEaten, unit: 'kcal/j', hint: `${n0(sum.totalCaloriesEaten)} kcal au total`, color: 'var(--c-calories)',
        spark: { values: series(b => b.caloriesEaten), goal: g?.dailyCaloriesMax ?? null, better: 'low' },
        delta: delta(sum.avgCaloriesEaten, prev?.avgCaloriesEaten, 'low'),
      },
      {
        key: 'avg-burned', icon: 'flame', label: 'Moyenne brûlée', value: sum.avgCaloriesBurned, unit: 'kcal/j', hint: `${n0(sum.totalCaloriesBurned)} kcal au total`, color: 'var(--c-burned)',
        spark: { values: series(b => b.caloriesBurned), goal: g?.activeCaloriesGoal ?? null, better: 'high' },
        delta: delta(sum.avgCaloriesBurned, prev?.avgCaloriesBurned, 'high'),
      },
      {
        key: 'avg-steps', icon: 'steps', label: 'Moyenne de pas', value: sum.avgSteps, unit: 'pas/j', hint: `${n0(sum.totalSteps)} pas au total`, color: 'var(--c-steps)',
        spark: { values: s.buckets.map(b => b.steps || null), goal: g?.stepsGoal ?? null, better: 'high' },
        delta: delta(sum.avgSteps, prev?.avgSteps, 'high'),
      },
      {
        key: 'net', icon: 'balance', label: 'Bilan net moyen', value: sum.avgNetCalories, unit: 'kcal', hint: 'Mangées − actives, par jour', color: 'var(--c-carbs)',
        spark: { values: series(b => Math.max(0, b.netCalories)), goal: null, better: 'low' },
        delta: delta(sum.avgNetCalories, prev?.avgNetCalories, 'low'),
      },
    ];
    if (sum.estimatedDeficitKcal != null) {
      items.push({ key: 'deficit', icon: 'down', label: 'Déficit estimé', value: sum.estimatedDeficitKcal, unit: 'kcal', signed: true, hint: `≈ ${n1(sum.estimatedFatLossKg)} kg de graisse`, color: 'var(--ok)' });
    }
    items.push({ key: 'streak', icon: 'streak', label: 'Série en cours', value: s.currentStreakDays, unit: 'jours', hint: "Jours saisis d'affilée", color: '#ff9f0a' });
    return items;
  });

  protected readonly macroSplit = computed(() => {
    const s = this.stats()?.summary;
    if (!s || !s.daysLogged) return null;
    const kcal = [
      { key: 'p', label: 'Protéines', color: 'var(--c-protein)', grams: s.avgProteinG, k: s.avgProteinG * 4 },
      { key: 'c', label: 'Glucides', color: 'var(--c-carbs)', grams: s.avgCarbsG, k: s.avgCarbsG * 4 },
      { key: 'l', label: 'Lipides', color: 'var(--c-fat)', grams: s.avgFatG, k: s.avgFatG * 9 },
    ];
    const total = kcal.reduce((a, m) => a + m.k, 0);
    if (!total) return null;
    return kcal.map(m => ({ ...m, pct: Math.round((m.k / total) * 100) }));
  });

  protected readonly splitLabel = computed(
    () => (this.macroSplit() ?? []).map(m => `${m.label} ${m.pct} %`).join(', '),
  );

  protected fmt0 = n0;
  protected fmt1 = n1;
  protected signed = signed1;

  constructor() {
    this.store.loadGoals();
    effect(onCleanup => {
      const period = this.period();
      const anchor = this.anchor();
      this.store.revision();
      this.loading.set(true);
      const sub = forkJoin({
        current: this.api.getStats(period, anchor, this.today),
        previous: this.api.getStats(period, shift(anchor, period, -1), this.today).pipe(catchError(() => of(null))),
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
