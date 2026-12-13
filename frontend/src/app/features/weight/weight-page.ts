import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { WeightLog } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { TPipe, tr } from '../../core/i18n/i18n';
import { TrackingStore } from '../../core/tracking-store';
import { addDays, fmt, formatMonth, fromIso, n1, todayIso } from '../../core/util/dates';
import { ViewContext } from '../../core/view-context';
import { fatMassKg, hasComposition } from '../trends/body-composition';
import { CompositionCard } from '../trends/composition-card';
import { Kpi, KpiCard } from '../trends/kpi-card';
import { BodyScan } from './body-scan';
import { WeightJourney } from './weight-journey';
import { AccountSwitcher } from '../../shared/account-switcher';

const SHORT_DATE = { day: 'numeric', month: 'short' } as const;
const PILL_DAY = { day: 'numeric' } as const;
const PILL_MONTH = { month: 'short' } as const;

/** L'API limite une lecture à 400 jours : l'historique se lit par tranches, du plus récent au plus ancien. */
const CHUNK_DAYS = 399;
const MAX_CHUNKS = 12;

const days = (from: string, to: string) =>
  Math.round((fromIso(to).getTime() - fromIso(from).getTime()) / 86_400_000);

/**
 * Toutes les pesées depuis la première : on remonte tranche par tranche tant qu'on trouve des pesées
 * (ou qu'on n'a pas atteint le début du régime).
 */
function loadAllWeights(
  api: TrackingApi,
  today: string,
  startDate: string | null,
): Observable<WeightLog[]> {
  const chunk = (to: string, n: number) =>
    api.getWeights(addDays(to, -CHUNK_DAYS), to).pipe(map((logs) => ({ to, n, logs })));
  return chunk(today, 0).pipe(
    expand((c) => {
      const from = addDays(c.to, -CHUNK_DAYS);
      const more =
        c.n + 1 < MAX_CHUNKS && (c.logs.length > 0 || (startDate != null && from > startDate));
      return more ? chunk(addDays(from, -1), c.n + 1) : EMPTY;
    }),
    reduce((all, c) => all.concat(c.logs), [] as WeightLog[]),
    map((all) => all.sort((a, b) => a.date.localeCompare(b.date))),
  );
}

/**
 * Suivi du poids : parcours depuis la première pesée, scan corporel de la pesée choisie,
 * statistiques de tout l'historique, mois par mois, puis toutes les mesures de la balance.
 */
@Component({
  selector: 'app-weight-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WeightJourney, BodyScan, KpiCard, CompositionCard, AccountSwitcher, TPipe],
  template: `
    <main class="page">
      <div class="title-row">
        <h1 class="large-title">{{ 'Poids' | t }}</h1>
        <div class="title-actions">
          @if (canWrite()) {
            <button
              type="button"
              class="plus"
              (click)="add()"
              [attr.aria-label]="'Saisir une pesée' | t"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          }
          <app-account-switcher />
        </div>
      </div>

      @if (logs(); as logs) {
        @if (logs.length) {
          <app-weight-journey
            [logs]="logs"
            [target]="target()"
            [selected]="selected()"
            (pick)="pickFromChart($event)"
          />

          <!-- ── Scan corporel de la pesée choisie ── -->
          <h2 class="section-title" id="scan">
            {{ 'Scan corporel' | t }}
            <small>{{ 'Pesée {i} sur {n}' | t: { i: index() + 1, n: logs.length } }}</small>
          </h2>
          <div class="picker">
            <button
              type="button"
              class="icon-btn"
              (click)="step(-1)"
              [disabled]="index() === 0"
              [attr.aria-label]="'Pesée précédente' | t"
            >
              ‹
            </button>
            <div class="strip" #strip role="listbox" [attr.aria-label]="'Pesées' | t">
              @for (l of logs; track l.date) {
                <button
                  type="button"
                  role="option"
                  class="pill"
                  [class.on]="l.date === selected()"
                  [attr.aria-selected]="l.date === selected()"
                  [attr.data-date]="l.date"
                  (click)="picked.set(l.date)"
                >
                  <span class="pill-day">{{ day(l.date) }}</span>
                  <span class="pill-month">{{ month(l.date) }}</span>
                  <b>{{ n1(l.weightKg) }}</b>
                  <i class="pill-dot" [class.full]="full(l)" aria-hidden="true"></i>
                </button>
              }
            </div>
            <button
              type="button"
              class="icon-btn"
              (click)="step(1)"
              [disabled]="index() === logs.length - 1"
              [attr.aria-label]="'Pesée suivante' | t"
            >
              ›
            </button>
          </div>
          <app-body-scan [logs]="logs" [date]="selected()!" [losing]="losing()" />

          <!-- ── Statistiques de tout l'historique ── -->
          <h2 class="section-title">
            {{ 'Statistiques' | t }} <small>{{ 'depuis le {date}' | t: { date: since() } }}</small>
          </h2>
          <div class="grid-2 grid-3-md">
            @for (k of kpis(); track k.key; let i = $index) {
              <app-kpi-card [kpi]="k" [style.--i]="i" />
            }
          </div>

          @if (months().length > 1) {
            <h2 class="section-title">{{ 'Mois par mois' | t }}</h2>
            <section class="card months">
              @for (m of shownMonths(); track m.key; let i = $index) {
                <div class="month" [style.animation-delay.ms]="i * 50">
                  <div class="m-name">
                    <b>{{ m.label }}</b>
                    <span class="muted">{{
                      (m.count > 1 ? '{n} pesées' : '{n} pesée') | t: { n: m.count }
                    }}</span>
                  </div>
                  <div
                    class="m-range"
                    [attr.aria-label]="
                      'De {min} à {max} kg' | t: { min: n1(m.min), max: n1(m.max) }
                    "
                    role="img"
                  >
                    <span class="m-span" [style.left.%]="m.lo" [style.width.%]="m.w"></span>
                    <span class="m-avg" [style.left.%]="m.at"></span>
                  </div>
                  <div class="m-value">
                    <b>{{ n1(m.avg) }}<small> kg</small></b>
                    @if (m.change != null) {
                      <em [class]="m.tone">{{ m.change }}</em>
                    } @else {
                      <em>{{ 'moyenne' | t }}</em>
                    }
                  </div>
                </div>
              }
              @if (months().length > 6) {
                <button type="button" class="btn ghost more" (click)="allMonths.set(!allMonths())">
                  {{ (allMonths() ? 'Afficher moins' : 'Afficher tous les mois') | t }}
                </button>
              }
            </section>
          }

          <!-- ── Toutes les mesures de la balance, à la date choisie ── -->
          <h2 class="section-title">
            {{ 'Composition corporelle' | t }}
            <small>{{ 'au {date}' | t: { date: short(selected()!) } }}</small>
          </h2>
          <app-composition-card
            [logs]="upToSelected()"
            [from]="logs[0].date"
            [losing]="losing()"
            [canWrite]="canWrite()"
            periodLabel="depuis le début"
            (add)="add()"
          />
        } @else {
          <app-composition-card [logs]="[]" [from]="today" [canWrite]="canWrite()" (add)="add()" />
        }
      } @else if (failed()) {
        <p class="error-banner">{{ 'Impossible de charger les pesées.' | t }}</p>
      } @else {
        <section class="card skeleton"></section>
        <section class="card skeleton tall"></section>
      }
    </main>
  `,
  styles: `
    .title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .title-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .title-actions app-account-switcher {
      margin-bottom: 0;
    }
    .plus {
      appearance: none;
      border: 0;
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: var(--surface-2);
      color: var(--c-calories);
      cursor: pointer;
      transition: transform 0.3s var(--spring);
    }
    .plus:active {
      transform: scale(0.9);
    }
    .plus svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.4;
      stroke-linecap: round;
    }
    #scan {
      scroll-margin-top: calc(env(safe-area-inset-top) + 12px);
    }

    /* ── Choix de la pesée ── */
    .picker {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 10px;
    }
    .strip {
      position: relative;
      flex: 1;
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 6px 2px;
      scroll-snap-type: x proximity;
      scrollbar-width: none;
      -webkit-mask-image: linear-gradient(
        90deg,
        transparent,
        #000 14px,
        #000 calc(100% - 14px),
        transparent
      );
      mask-image: linear-gradient(
        90deg,
        transparent,
        #000 14px,
        #000 calc(100% - 14px),
        transparent
      );
    }
    .strip::-webkit-scrollbar {
      display: none;
    }
    .pill {
      position: relative;
      flex: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 58px;
      padding: 7px 0 9px;
      border: 0;
      border-radius: 16px;
      background: var(--surface);
      color: var(--text);
      cursor: pointer;
      scroll-snap-align: center;
      line-height: 1.15;
      transition:
        background 0.25s,
        box-shadow 0.3s,
        transform 0.3s var(--spring);
    }
    .pill:active {
      transform: scale(0.94);
    }
    .pill-day {
      font-family: var(--font-rounded);
      font-size: 17px;
      font-weight: 800;
    }
    .pill-month {
      font-size: 11px;
      color: var(--text-2);
      text-transform: uppercase;
    }
    .pill b {
      margin-top: 4px;
      font-family: var(--font-rounded);
      font-size: 13px;
      color: var(--text-2);
    }
    .pill-dot {
      position: absolute;
      bottom: 4px;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--surface-3);
    }
    .pill-dot.full {
      background: #ff8a3d;
      box-shadow: 0 0 6px #ff8a3d;
    }
    .pill.on {
      background: linear-gradient(180deg, rgba(255, 138, 61, 0.28), rgba(255, 138, 61, 0.1));
      box-shadow:
        inset 0 0 0 1.5px #ff8a3d,
        0 4px 18px rgba(255, 138, 61, 0.3);
    }
    .pill.on b {
      color: #ffc48a;
    }

    /* ── Mois par mois ── */
    .months {
      display: flex;
      flex-direction: column;
      padding: 6px 16px;
    }
    .month {
      display: grid;
      grid-template-columns: max-content minmax(48px, 1fr) auto;
      align-items: center;
      gap: 14px;
      padding: 12px 0;
      animation: fade-up 0.45s var(--spring) both;
    }
    .month + .month {
      border-top: 0.5px solid var(--hairline);
    }
    .m-name {
      display: flex;
      flex-direction: column;
      min-width: 0;
      font-size: 15px;
    }
    .m-name b {
      white-space: nowrap;
    }
    .m-name .muted {
      font-size: 12px;
    }
    .m-range {
      position: relative;
      height: 8px;
      border-radius: 4px;
      background: var(--surface-2);
    }
    .m-span {
      position: absolute;
      top: 0;
      bottom: 0;
      min-width: 8px;
      border-radius: 4px;
      background: linear-gradient(90deg, rgba(229, 229, 234, 0.35), rgba(229, 229, 234, 0.6));
    }
    .m-avg {
      position: absolute;
      top: 50%;
      width: 12px;
      height: 12px;
      margin: -6px 0 0 -6px;
      border-radius: 50%;
      background: var(--c-weight);
      border: 2.5px solid var(--surface);
    }
    .m-value {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      min-width: 76px;
    }
    .m-value b {
      font-family: var(--font-rounded);
      font-size: 17px;
      white-space: nowrap;
    }
    .m-value small {
      font-size: 12px;
      color: var(--text-2);
    }
    .m-value em {
      font-style: normal;
      font-size: 12px;
      font-weight: 700;
      color: var(--text-2);
    }
    .m-value em.ok {
      color: #7ee2a0;
    }
    .m-value em.bad {
      color: #ff8a80;
    }
    .more {
      margin: 4px auto 8px;
      font-size: 15px;
    }
    .skeleton {
      height: 320px;
      margin-bottom: 16px;
    }
    .skeleton.tall {
      height: 520px;
    }
    @keyframes fade-up {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
  `,
})
export class WeightPage {
  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);
  private readonly view = inject(ViewContext);

  protected readonly canWrite = this.view.canWrite;
  protected readonly today = todayIso();

  protected readonly logs = signal<WeightLog[] | null>(null);
  protected readonly failed = signal(false);
  /** Pesée choisie (puce ou point de la courbe) ; par défaut la dernière avec composition corporelle. */
  protected readonly picked = signal<string | null>(null);
  protected readonly allMonths = signal(false);

  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');

  protected readonly target = computed(() => this.store.goals()?.targetWeightKg ?? null);

  protected readonly index = computed(() => {
    const logs = this.logs() ?? [];
    const i = logs.findIndex((l) => l.date === this.picked());
    if (i >= 0) return i;
    for (let j = logs.length - 1; j >= 0; j--) if (hasComposition(logs[j])) return j;
    return logs.length - 1;
  });
  protected readonly selected = computed(() => this.logs()?.[this.index()]?.date ?? null);
  protected readonly upToSelected = computed(() => (this.logs() ?? []).slice(0, this.index() + 1));

  /** Objectif de perte (cible sous la première pesée) ou de prise de poids. */
  protected readonly losing = computed(() => {
    const t = this.target();
    const first = this.logs()?.[0];
    return t == null || !first || t <= first.weightKg;
  });

  protected readonly since = computed(() => {
    const first = this.logs()?.[0];
    return first ? this.short(first.date) : '';
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const logs = this.logs();
    if (!logs?.length) return [];
    const first = logs[0];
    const last = logs.at(-1)!;
    const span = days(first.date, last.date);
    const losing = this.losing();
    const color = (d: number) =>
      Math.abs(d) < 0.05
        ? 'var(--c-weight)'
        : (losing ? d < 0 : d > 0)
          ? 'var(--ok)'
          : 'var(--bad)';
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const since = (iso: string) => tr('depuis le {date}', { date: this.short(iso) });

    const change = last.weightKg - first.weightKg;
    const items: Kpi[] = [
      {
        key: 'total',
        icon: change > 0 ? 'up' : 'down',
        label: tr('Évolution totale'),
        value: r1(change),
        decimals: 1,
        signed: true,
        unit: 'kg',
        hint: since(first.date),
        color: color(change),
      },
    ];

    if (span >= 7) {
      const rate = (change / span) * 7;
      items.push({
        key: 'rate',
        icon: 'cap',
        label: tr('Rythme moyen'),
        value: Math.round(rate * 100) / 100,
        decimals: 2,
        signed: true,
        unit: tr('kg/sem'),
        hint: tr('sur {n} semaines', { n: Math.round(span / 7) }),
        color: color(rate),
      });
    }

    items.push({
      key: 'count',
      icon: 'scale',
      label: tr('Pesées'),
      value: logs.length,
      unit: '',
      hint: tr('sur {n} jours de suivi', { n: span + 1 }),
      color: 'var(--c-weight)',
    });

    const t = this.target();
    if (t != null) {
      const start = first.weightKg;
      const left = losing ? last.weightKg - t : t - last.weightKg;
      const ratio =
        start === t ? 1 : Math.max(0, Math.min(1, (start - last.weightKg) / (start - t)));
      items.push({
        key: 'goal',
        icon: 'target',
        label: tr('Objectif'),
        value: r1(Math.max(0, left)),
        decimals: 1,
        unit: 'kg',
        hint: tr('restants, cible {n} kg', { n: n1(t) }),
        ratio,
        ratioLabel: tr('{n} % du chemin', { n: Math.round(ratio * 100) }),
        color: 'var(--ok)',
      });
    }

    const low = logs.reduce((a, b) => (b.weightKg < a.weightKg ? b : a));
    const high = logs.reduce((a, b) => (b.weightKg > a.weightKg ? b : a));
    items.push(
      {
        key: 'low',
        icon: 'down',
        label: tr('Plus bas'),
        value: low.weightKg,
        decimals: 1,
        unit: 'kg',
        hint: tr('le {date}', { date: this.short(low.date) }),
        color: '#64d2ff',
      },
      {
        key: 'high',
        icon: 'up',
        label: tr('Plus haut'),
        value: high.weightKg,
        decimals: 1,
        unit: 'kg',
        hint: tr('le {date}', { date: this.short(high.date) }),
        color: '#ff9f0a',
      },
    );

    // 30 derniers jours : depuis la dernière pesée d'il y a un mois (ou la plus ancienne du mois).
    const monthAgo = addDays(last.date, -30);
    const ref =
      [...logs].reverse().find((l) => l.date <= monthAgo) ?? logs.find((l) => l.date >= monthAgo)!;
    if (ref !== last) {
      const d = last.weightKg - ref.weightKg;
      const n = logs.filter((l) => l.date > monthAgo).length;
      items.push({
        key: 'month',
        icon: d > 0 ? 'up' : 'down',
        label: tr('30 derniers jours'),
        value: r1(d),
        decimals: 1,
        signed: true,
        unit: 'kg',
        hint: tr(n > 1 ? '{n} pesées' : '{n} pesée', { n }),
        color: color(d),
      });
    }

    // Composition : entre le premier et le dernier relevé de balance.
    const fat = logs.filter((l) => l.bodyFatPct != null);
    if (fat.length > 1) {
      const d = fatMassKg(fat.at(-1)!)! - fatMassKg(fat[0])!;
      items.push({
        key: 'fat',
        icon: 'drop',
        label: tr('Masse grasse'),
        value: r1(d),
        decimals: 1,
        signed: true,
        unit: 'kg',
        hint: since(fat[0].date),
        color: '#ff6482',
      });
    }
    const muscle = logs.filter((l) => l.skeletalMuscleKg != null);
    if (muscle.length > 1) {
      const d = muscle.at(-1)!.skeletalMuscleKg! - muscle[0].skeletalMuscleKg!;
      items.push({
        key: 'muscle',
        icon: 'protein',
        label: tr('Muscle squelettique'),
        value: r1(d),
        decimals: 1,
        signed: true,
        unit: 'kg',
        hint: since(muscle[0].date),
        color: '#30d158',
      });
    }
    return items;
  });

  /** Mois du plus récent au plus ancien : moyenne, plage min–max sur l'échelle de tout l'historique. */
  protected readonly months = computed(() => {
    const logs = this.logs() ?? [];
    if (!logs.length) return [];
    const lo = Math.min(...logs.map((l) => l.weightKg));
    const hi = Math.max(...logs.map((l) => l.weightKg));
    const scale = (v: number) => (hi === lo ? 50 : ((v - lo) / (hi - lo)) * 100);
    const groups = new Map<string, WeightLog[]>();
    for (const l of logs)
      groups.set(l.date.slice(0, 7), [...(groups.get(l.date.slice(0, 7)) ?? []), l]);
    const losing = this.losing();
    let prevAvg: number | null = null;
    const rows = [...groups.entries()].map(([key, ls]) => {
      const values = ls.map((l) => l.weightKg);
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      const min = Math.min(...values);
      const max = Math.max(...values);
      const d = prevAvg == null ? null : Math.round((avg - prevAvg) * 10) / 10;
      prevAvg = avg;
      return {
        key,
        label: formatMonth(`${key}-01`),
        count: ls.length,
        avg,
        min,
        max,
        lo: scale(min),
        w: scale(max) - scale(min),
        at: scale(avg),
        change: d == null ? null : d === 0 ? '=' : `${d > 0 ? '+' : '−'}${n1(Math.abs(d))} kg`,
        tone: d == null || d === 0 ? '' : (losing ? d < 0 : d > 0) ? 'ok' : 'bad',
      };
    });
    return rows.reverse();
  });
  protected readonly shownMonths = computed(() =>
    this.allMonths() ? this.months() : this.months().slice(0, 6),
  );

  constructor() {
    this.store.loadGoals();

    effect((onCleanup) => {
      this.store.revision();
      this.view.viewed();
      const start = untracked(() => this.store.goals()?.startDate ?? null);
      this.failed.set(false);
      const sub = loadAllWeights(this.api, this.today, start).subscribe({
        next: (logs) => this.logs.set(logs),
        error: () => this.failed.set(true),
      });
      onCleanup(() => sub.unsubscribe());
    });

    // Autre suivi consulté : on repart de la dernière pesée.
    effect(() => {
      this.view.viewed();
      untracked(() => {
        this.picked.set(null);
        this.logs.set(null);
      });
    });

    // La puce choisie reste visible dans le ruban.
    effect(() => {
      const date = this.selected();
      const strip = this.strip()?.nativeElement;
      if (!date || !strip) return;
      requestAnimationFrame(() => {
        const pill = strip.querySelector<HTMLElement>(`[data-date="${date}"]`);
        if (pill)
          strip.scrollTo({
            left: pill.offsetLeft - strip.clientWidth / 2 + pill.clientWidth / 2,
            behavior: 'smooth',
          });
      });
    });
  }

  protected step(dir: -1 | 1): void {
    const logs = this.logs();
    const next = logs?.[this.index() + dir];
    if (next) this.picked.set(next.date);
  }

  protected pickFromChart(date: string): void {
    this.picked.set(date);
    document.getElementById('scan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected add(): void {
    this.store.openWeighIn(this.today);
  }

  protected full = hasComposition;
  protected n1 = n1;
  protected short = (iso: string) => fmt(SHORT_DATE).format(fromIso(iso));
  protected day = (iso: string) => fmt(PILL_DAY).format(fromIso(iso));
  protected month = (iso: string) => fmt(PILL_MONTH).format(fromIso(iso)).replace('.', '');
}
