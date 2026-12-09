import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { WeightLog } from '../../core/api/models';
import { TPipe, lang, tr } from '../../core/i18n/i18n';
import { addDays, addMonths, fmt, fromIso, n1 } from '../../core/util/dates';
import { CountUp } from '../../shared/count-up';
import { inViewOnce } from '../../shared/in-view';
import { LineChart, LinePoint } from '../../shared/line-chart';
import { SegmentOption, SegmentedControl } from '../../shared/segmented-control';

const LONG_DATE = { day: 'numeric', month: 'long', year: 'numeric' } as const;
const SHORT_DATE = { day: 'numeric', month: 'short' } as const;

type Range = '1m' | '3m' | '6m' | '1y' | 'all';

const RANGES: { value: Range; fr: string; en: string; months: number | null }[] = [
  { value: '1m', fr: '1M', en: '1M', months: 1 },
  { value: '3m', fr: '3M', en: '3M', months: 3 },
  { value: '6m', fr: '6M', en: '6M', months: 6 },
  { value: '1y', fr: '1A', en: '1Y', months: 12 },
  { value: 'all', fr: 'Tout', en: 'All', months: null },
];

/**
 * Parcours depuis la première pesée : poids actuel, évolution totale, progression vers l'objectif,
 * estimation d'arrivée et courbe de toutes les pesées. Un point de la courbe choisi ouvre son scan corporel.
 */
@Component({
  selector: 'app-weight-journey',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, LineChart, SegmentedControl, TPipe],
  host: { '[class.in-view]': 'inView()', '[class.reached]': 'reached()' },
  template: `
    @let f = first();
    @let l = last();
    <section class="card">
      <div class="head">
        <div>
          <div class="eyebrow">{{ 'Poids actuel' | t }}</div>
          <div class="value-xl">
            <app-count-up [value]="inView() ? l.weightKg : 0" [decimals]="1" /><span class="unit"
              >kg</span
            >
          </div>
          <div class="muted small">{{ 'Pesée du {date}' | t: { date: short(l.date) } }}</div>
        </div>
        @if (logs().length > 1) {
          <div class="change" [class.good]="changeGood()" [class.bad]="!changeGood()">
            <svg viewBox="0 0 24 24" aria-hidden="true" [class.up]="change() > 0">
              <path d="M12 5v14M6 13l6 6 6-6" />
            </svg>
            <div>
              <b>{{ abs(change()) }} kg</b>
              <span>{{ 'depuis le {date}' | t: { date: short(f.date) } }}</span>
            </div>
          </div>
        }
      </div>

      <!-- Départ (première pesée) → actuel → objectif -->
      @if (target() != null) {
        <div class="journey" role="img" [attr.aria-label]="journeyLabel()">
          <div class="track">
            <div class="fill" [style.width.%]="progress()"></div>
            <span class="pin start" aria-hidden="true"></span>
            <span class="pin current" [style.left.%]="pinAt()" aria-hidden="true">
              <span class="bubble">{{ n1(l.weightKg) }}</span>
            </span>
            <span class="pin goal" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path
                  d="M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"
                />
              </svg>
            </span>
          </div>
          <div class="ends">
            <div>
              <span class="muted">{{ 'Première pesée' | t }}</span>
              <b>{{ n1(f.weightKg) }} kg</b>
            </div>
            <div class="middle">
              @if (reached()) {
                <b class="ok">{{ 'Objectif atteint !' | t }}</b>
              } @else {
                <b>{{ '{n} % du chemin' | t: { n: round(progress()) } }}</b>
                @if (remaining() != null) {
                  <span class="muted">{{ 'plus que {n} kg' | t: { n: n1(remaining()) } }}</span>
                }
              }
            </div>
            <div class="right">
              <span class="muted">{{ 'Objectif' | t }}</span>
              <b>{{ n1(target()) }} kg</b>
            </div>
          </div>
        </div>
      }

      @if (eta(); as e) {
        <div class="eta">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          <span
            >{{ 'À ce rythme, objectif atteint vers le' | t }} <b>{{ e }}</b>.</span
          >
        </div>
      }

      <div class="chart-head">
        <app-segmented-control [options]="ranges()" [(value)]="range" />
      </div>
      @if (points().length > 1) {
        <app-line-chart
          [points]="points()"
          [target]="target()"
          [selected]="selected()"
          [pickable]="true"
          [label]="'Évolution du poids' | t"
          (pick)="pick.emit($event)"
        />
        <p class="tap muted">
          {{ 'Touchez un point pour voir le scan corporel de cette pesée.' | t }}
        </p>
      } @else {
        <p class="tap muted">{{ 'Une seule pesée sur cette plage.' | t }}</p>
      }
    </section>
  `,
  styles: `
    :host(:not(.in-view)) *,
    :host(:not(.in-view)) {
      animation-play-state: paused !important;
    }
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .small {
      font-size: 13px;
    }
    .change {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 14px;
      animation: pop 0.6s var(--spring) 0.3s both;
      transform-origin: right center;
    }
    .change.good {
      color: #7ee2a0;
      background: rgba(48, 209, 88, 0.13);
    }
    .change.bad {
      color: #ff8a80;
      background: rgba(255, 69, 58, 0.13);
    }
    .change svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .change svg.up {
      transform: rotate(180deg);
    }
    .change div {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
    }
    .change b {
      font-family: var(--font-rounded);
      font-size: 18px;
    }
    .change span {
      font-size: 11px;
      opacity: 0.85;
    }

    .journey {
      margin: 44px 0 4px;
    }
    .track {
      position: relative;
      height: 10px;
      border-radius: 5px;
      background: var(--surface-2);
    }
    .fill {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: 5px;
      background: linear-gradient(90deg, #1f9d55, #30d158 60%, #7ee2a0);
      box-shadow: 0 0 12px rgba(48, 209, 88, 0.45);
      transition: width 1.4s var(--spring) 0.2s;
    }
    :host(:not(.in-view)) .fill {
      width: 0 !important;
    }
    .pin {
      position: absolute;
      top: 50%;
      transform: translate(-50%, -50%);
    }
    .pin.start {
      left: 0;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #1f9d55;
      border: 3px solid var(--surface);
      transform: translate(-30%, -50%);
    }
    .pin.goal {
      left: 100%;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--surface-2);
      border: 2px solid var(--surface);
      color: var(--text-2);
      transform: translate(-70%, -50%);
    }
    .pin.goal svg {
      width: 17px;
      height: 17px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    :host(.reached) .pin.goal {
      color: #3a2a00;
      background: linear-gradient(135deg, #fff1b8, #e0a526);
      box-shadow: 0 0 14px rgba(255, 210, 63, 0.6);
      animation: trophy 1.6s ease-in-out 1.6s infinite alternate;
    }
    .pin.current {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      border: 4px solid #30d158;
      box-shadow: 0 0 0 4px rgba(48, 209, 88, 0.25);
      transition: left 1.4s var(--spring) 0.2s;
    }
    :host(:not(.in-view)) .pin.current {
      left: 0 !important;
    }
    .bubble {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      padding: 3px 8px;
      border-radius: 8px;
      background: #30d158;
      color: #04290f;
      font-family: var(--font-rounded);
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
      animation: bubble-in 0.5s var(--spring) 1.4s both;
    }
    .bubble::after {
      content: '';
      position: absolute;
      top: 100%;
      left: 50%;
      margin-left: -4px;
      border: 4px solid transparent;
      border-top-color: #30d158;
    }
    .ends {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: start;
      gap: 8px;
      margin-top: 12px;
      font-size: 13px;
    }
    .ends > div {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .ends b {
      font-size: 15px;
    }
    .ends .middle {
      align-items: center;
      text-align: center;
    }
    .ends .right {
      align-items: flex-end;
      text-align: right;
    }
    .ok {
      color: #7ee2a0;
    }
    .eta {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 14px;
      padding: 10px 12px;
      border-radius: 12px;
      font-size: 14px;
      background: linear-gradient(90deg, rgba(48, 209, 88, 0.14), rgba(48, 209, 88, 0.03));
      animation: fade-up 0.5s var(--spring) 0.8s both;
    }
    .eta svg {
      flex: none;
      width: 20px;
      height: 20px;
      fill: none;
      stroke: #7ee2a0;
      stroke-width: 2;
      stroke-linecap: round;
    }
    .chart-head {
      margin: 18px 0 10px;
    }
    .tap {
      margin: 6px 0 0;
      font-size: 12px;
      text-align: center;
    }
    @keyframes pop {
      from {
        opacity: 0;
        transform: scale(0.6);
      }
    }
    @keyframes bubble-in {
      from {
        opacity: 0;
        transform: translateX(-50%) translateY(6px) scale(0.6);
      }
    }
    @keyframes fade-up {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
    @keyframes trophy {
      from {
        box-shadow: 0 0 8px rgba(255, 210, 63, 0.4);
      }
      to {
        box-shadow: 0 0 20px rgba(255, 210, 63, 0.85);
      }
    }
  `,
})
export class WeightJourney {
  /** Toutes les pesées, dans l'ordre chronologique (au moins une). */
  readonly logs = input.required<WeightLog[]>();
  readonly target = input<number | null>(null);
  /** Pesée mise en avant sur la courbe. */
  readonly selected = input<string | null>(null);
  readonly pick = output<string>();

  protected readonly inView = inViewOnce(0.2);
  protected readonly range = signal<Range>('all');
  protected readonly ranges = computed<SegmentOption<Range>[]>(() =>
    RANGES.map((r) => ({ value: r.value, label: lang() === 'en' ? r.en : r.fr })),
  );

  protected readonly first = computed(() => this.logs()[0]);
  protected readonly last = computed(() => this.logs().at(-1)!);
  protected readonly change = computed(() => this.last().weightKg - this.first().weightKg);

  /** Objectif de perte (cible sous la première pesée) ou de prise de poids. */
  private readonly losing = computed(() => {
    const t = this.target();
    return t == null || t <= this.first().weightKg;
  });
  protected readonly changeGood = computed(() =>
    this.losing() ? this.change() <= 0 : this.change() >= 0,
  );

  protected readonly progress = computed(() => {
    const t = this.target();
    const start = this.first().weightKg;
    if (t == null || t === start) return t == null ? 0 : 100;
    return Math.max(0, Math.min(100, ((start - this.last().weightKg) / (start - t)) * 100));
  });
  protected readonly reached = computed(() => this.target() != null && this.progress() >= 100);
  protected readonly pinAt = computed(() => Math.max(3, Math.min(94, this.progress())));
  protected readonly remaining = computed(() => {
    const t = this.target();
    if (t == null) return null;
    const left = this.losing() ? this.last().weightKg - t : t - this.last().weightKg;
    return left > 0 ? left : null;
  });

  /** Rythme moyen sur les 8 dernières semaines (ou depuis le début s'il est plus récent), en kg/semaine. */
  private readonly recentRate = computed(() => {
    const logs = this.logs();
    const last = this.last();
    const since = addDays(last.date, -56);
    const ref = logs.find((l) => l.date >= since) ?? logs[0];
    const days = (fromIso(last.date).getTime() - fromIso(ref.date).getTime()) / 86_400_000;
    return days >= 7 ? ((last.weightKg - ref.weightKg) / days) * 7 : null;
  });

  protected readonly eta = computed(() => {
    const rate = this.recentRate();
    const left = this.remaining();
    if (rate == null || left == null || this.reached()) return null;
    const towards = this.losing() ? -rate : rate;
    if (towards < 0.05) return null;
    const days = Math.round((left / towards) * 7);
    if (days > 3 * 365) return null;
    return fmt(LONG_DATE).format(fromIso(addDays(this.last().date, days)));
  });

  protected readonly points = computed<LinePoint[]>(() => {
    const months = RANGES.find((r) => r.value === this.range())!.months;
    const logs =
      months == null
        ? this.logs()
        : this.logs().filter((l) => l.date >= addMonths(this.last().date, -months));
    // Une étiquette d'axe sur ~5 pour rester lisible.
    const every = Math.max(1, Math.ceil(logs.length / 5));
    return logs.map((l, i) => ({
      key: l.date,
      axisLabel: i % every === 0 ? this.short(l.date) : '',
      title: fmt(LONG_DATE).format(fromIso(l.date)),
      value: l.weightKg,
    }));
  });

  protected readonly journeyLabel = computed(() =>
    tr('Départ {start} kg, actuel {current} kg, objectif {target} kg : {pct} % du chemin.', {
      start: n1(this.first().weightKg),
      current: n1(this.last().weightKg),
      target: n1(this.target()),
      pct: Math.round(this.progress()),
    }),
  );

  protected short = (iso: string) => fmt(SHORT_DATE).format(fromIso(iso));
  protected abs = (v: number) => n1(Math.abs(v));
  protected round = Math.round;
  protected n1 = n1;
}
