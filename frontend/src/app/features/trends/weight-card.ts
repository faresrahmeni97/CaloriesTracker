import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Goals, WeightSummary } from '../../core/api/models';
import { TrackingStore } from '../../core/tracking-store';
import { addDays, fmt, fromIso, n1, todayIso } from '../../core/util/dates';
import { ViewContext } from '../../core/view-context';
import { TPipe, locale, tr } from '../../core/i18n/i18n';
import { CountUp } from '../../shared/count-up';
import { inViewOnce } from '../../shared/in-view';
import { LineChart, LinePoint } from '../../shared/line-chart';
import { COMPOSITION_FIELDS, hasComposition } from './body-composition';

const LONG_DATE = { day: 'numeric', month: 'long', year: 'numeric' } as const;
const SHORT_DATE = { day: 'numeric', month: 'short' } as const;

interface Fact {
  key: string;
  label: string;
  value: string;
  unit: string;
  hint: string;
  tone: 'ok' | 'warn' | 'bad' | 'none';
}

/**
 * Poids : le parcours départ → actuel → objectif, avec un curseur qui glisse jusqu'à la position actuelle,
 * puis les repères utiles (évolution sur la période, rythme, IMC), une estimation d'arrivée et la courbe.
 */
@Component({
  selector: 'app-weight-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, LineChart, TPipe],
  host: { '[class.in-view]': 'inView()', '[class.reached]': 'reached()' },
  template: `
    @let w = weight();
    <section class="card">
      <div class="head">
        <div>
          <div class="eyebrow">{{ 'Poids actuel' | t }}</div>
          <div class="value-xl"><app-count-up [value]="inView() ? w.currentKg : 0" [decimals]="1" /><span class="unit">kg</span></div>
          @if (w.currentDate) {
            <div class="muted small">{{ 'Pesée du {date}' | t: { date: shortDate(w.currentDate) } }}</div>
          }
        </div>
        @if (w.changeSinceStartKg != null) {
          <div class="change" [class.good]="changeGood()" [class.bad]="!changeGood()">
            <svg viewBox="0 0 24 24" aria-hidden="true" [class.up]="w.changeSinceStartKg > 0">
              <path d="M12 5v14M6 13l6 6 6-6" />
            </svg>
            <div>
              <b>{{ abs(w.changeSinceStartKg) }} kg</b>
              <span>{{ 'depuis le début' | t }}</span>
            </div>
          </div>
        }
      </div>

      @if (w.targetKg != null) {
        <div class="journey" role="img" [attr.aria-label]="journeyLabel()">
          <div class="track">
            <div class="fill" [style.width.%]="progress()"></div>
            <span class="pin start" aria-hidden="true"></span>
            <span class="pin current" [style.left.%]="pinAt()" aria-hidden="true">
              <span class="bubble">{{ fmt1(w.currentKg) }}</span>
            </span>
            <span class="pin goal" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></svg>
            </span>
          </div>
          <div class="ends">
            <div>
              <span class="muted">{{ 'Départ' | t }}</span>
              <b>{{ fmt1(w.initialKg) }} kg</b>
            </div>
            <div class="middle">
              @if (reached()) {
                <b class="ok">{{ 'Objectif atteint !' | t }}</b>
              } @else {
                <b>{{ '{n} % du chemin' | t: { n: round(progress()) } }}</b>
                @if (remaining() != null) {
                  <span class="muted">{{ 'plus que {n} kg' | t: { n: fmt1(remaining()) } }}</span>
                }
              }
            </div>
            <div class="right">
              <span class="muted">{{ 'Objectif' | t }}</span>
              <b>{{ fmt1(w.targetKg) }} kg</b>
            </div>
          </div>
        </div>
      }

      <div class="facts">
        @for (f of facts(); track f.key; let i = $index) {
          <div class="fact" [style.animation-delay.ms]="450 + i * 110">
            <span class="eyebrow">{{ f.label }}</span>
            <span class="fact-value" [class]="'fact-value ' + f.tone">{{ f.value }}<small>{{ f.unit }}</small></span>
            <span class="muted">{{ f.hint }}</span>
          </div>
        }
      </div>

      @if (composition(); as c) {
        <div class="composition">
          <div class="comp-head">
            <span class="eyebrow">{{ 'Composition corporelle' | t }}</span>
            <span class="muted">
              {{ 'Pesée du {date}' | t: { date: shortDate(c.date) } }}
              @if (c.previousDate) {
                · {{ 'vs {date}' | t: { date: shortDate(c.previousDate) } }}
              }
            </span>
          </div>
          <div class="comp-grid">
            @for (m of c.items; track m.key; let i = $index) {
              <div class="comp" [style.animation-delay.ms]="500 + i * 50">
                <span class="muted">{{ m.label }}</span>
                <b>{{ m.value }}<small>{{ m.unit }}</small></b>
                @if (m.delta) {
                  <span class="delta" [class]="'delta ' + m.delta.tone">{{ m.delta.text }}</span>
                }
              </div>
            }
          </div>
        </div>
      }

      @if (canWrite() && hasPoints()) {
        <button type="button" class="btn secondary add-weigh" (click)="addWeight()">{{ 'Saisir une pesée' | t }}</button>
      }

      @if (eta(); as e) {
        <div class="eta">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
          <span>{{ 'À ce rythme, objectif atteint vers le' | t }} <b>{{ e }}</b>.</span>
        </div>
      }

      @if (hasPoints()) {
        <div class="chart">
          <app-line-chart [points]="points()" [target]="w.targetKg" />
          @if (w.targetKg) {
            <div class="legend muted"><span class="dash"></span>{{ '{label} : {value}' | t: { label: 'Objectif' | t, value: fmt1(w.targetKg) + ' kg' } }}</div>
          }
        </div>
      } @else {
        <div class="empty">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z" /></svg>
          <div>
            <b>{{ 'Aucune pesée sur cette période' | t }}</b>
            <span class="muted">{{ 'La courbe apparaît dès la première pesée.' | t }}</span>
          </div>
          @if (canWrite()) {
            <button type="button" class="btn secondary add" (click)="addWeight()">{{ 'Peser' | t }}</button>
          }
        </div>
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

    /* ── Parcours départ → objectif ── */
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

    /* ── Repères ── */
    .facts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin-top: 18px;
    }
    .fact {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 10px;
      border-radius: 12px;
      background: var(--surface-2);
      min-width: 0;
      animation: fade-up 0.5s var(--spring) both;
    }
    .fact .eyebrow {
      font-size: 11px;
    }
    .fact-value {
      font-family: var(--font-rounded);
      font-size: 20px;
      font-weight: 800;
      white-space: nowrap;
    }
    .fact-value small {
      font-size: 12px;
      font-weight: 600;
      margin-left: 2px;
      color: var(--text-2);
    }
    .fact-value.ok {
      color: #7ee2a0;
    }
    .fact-value.warn {
      color: #ffd60a;
    }
    .fact-value.bad {
      color: #ff8a80;
    }
    .fact .muted {
      font-size: 11px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .composition {
      margin-top: 14px;
      padding: 12px;
      border-radius: 14px;
      background: var(--surface-2);
      animation: fade-up 0.5s var(--spring) 0.5s both;
    }
    .comp-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      margin-bottom: 10px;
      font-size: 12px;
    }
    .comp-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
      gap: 10px 12px;
    }
    .comp {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
      animation: fade-up 0.45s var(--spring) both;
    }
    .comp .muted {
      font-size: 11px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .comp b {
      font-family: var(--font-rounded);
      font-size: 17px;
      white-space: nowrap;
    }
    .comp small {
      font-size: 11px;
      font-weight: 600;
      margin-left: 2px;
      color: var(--text-2);
    }
    .comp .delta {
      font-size: 11px;
      font-weight: 700;
      color: var(--text-2);
    }
    .comp .delta.ok {
      color: #7ee2a0;
    }
    .comp .delta.bad {
      color: #ff8a80;
    }
    .add-weigh {
      margin-top: 12px;
      font-size: 15px;
      padding: 10px 14px;
    }
    .eta {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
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
    .chart {
      margin-top: 16px;
    }
    .legend {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      margin-top: 6px;
    }
    .dash {
      width: 16px;
      border-top: 1.5px dashed var(--text);
      opacity: 0.6;
    }
    .empty {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
      padding: 14px;
      border-radius: 14px;
      border: 1.5px dashed var(--surface-3, #3a3a3c);
    }
    .empty svg {
      flex: none;
      width: 28px;
      height: 28px;
      fill: none;
      stroke: var(--text-2);
      stroke-width: 1.8;
      stroke-linejoin: round;
    }
    .empty div {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      font-size: 14px;
    }
    .empty .muted {
      font-size: 12px;
    }
    .add {
      width: auto;
      padding: 9px 16px;
      font-size: 15px;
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
export class WeightCard {
  readonly weight = input.required<WeightSummary>();
  readonly goals = input<Goals | null>(null);
  readonly points = input<LinePoint[]>([]);

  private readonly store = inject(TrackingStore);
  protected readonly canWrite = inject(ViewContext).canWrite;
  protected readonly inView = inViewOnce(0.2);

  protected readonly hasPoints = computed(() => this.points().some(p => p.value != null));

  /** Objectif de perte (cible sous le départ) ou de prise de poids. */
  private readonly losing = computed(() => {
    const w = this.weight();
    return w.targetKg == null || w.targetKg <= w.initialKg;
  });
  protected readonly changeGood = computed(() => {
    const c = this.weight().changeSinceStartKg ?? 0;
    return this.losing() ? c <= 0 : c >= 0;
  });

  protected readonly progress = computed(() => Math.max(0, Math.min(100, this.weight().progressToTargetPct ?? 0)));
  protected readonly reached = computed(() => this.weight().targetKg != null && this.progress() >= 100);
  /** Le curseur reste lisible même tout au bout de la piste. */
  protected readonly pinAt = computed(() => Math.max(3, Math.min(94, this.progress())));
  protected readonly remaining = computed(() => {
    const w = this.weight();
    if (w.currentKg == null || w.targetKg == null) return null;
    const left = this.losing() ? w.currentKg - w.targetKg : w.targetKg - w.currentKg;
    return left > 0 ? left : null;
  });

  /** Variation moyenne par semaine depuis le début du régime. */
  private readonly ratePerWeek = computed(() => {
    const w = this.weight();
    const start = this.goals()?.startDate;
    if (!start || !w.currentDate || w.changeSinceStartKg == null) return null;
    const days = (fromIso(w.currentDate).getTime() - fromIso(start).getTime()) / 86_400_000;
    return days >= 7 ? (w.changeSinceStartKg / days) * 7 : null;
  });

  protected readonly eta = computed(() => {
    const rate = this.ratePerWeek();
    const left = this.remaining();
    const w = this.weight();
    if (rate == null || left == null || !w.currentDate || this.reached()) return null;
    const towards = this.losing() ? -rate : rate;
    if (towards < 0.05) return null;
    const days = Math.round((left / towards) * 7);
    if (days > 3 * 365) return null;
    return fmt(LONG_DATE).format(fromIso(addDays(w.currentDate, days)));
  });

  protected readonly facts = computed<Fact[]>(() => {
    const w = this.weight();
    const facts: Fact[] = [];

    const period = w.periodChangeKg;
    facts.push(
      period == null
        ? { key: 'period', label: tr('Sur la période'), value: '—', unit: '', hint: tr('pas de pesée'), tone: 'none' }
        : { key: 'period', label: tr('Sur la période'), value: signedKg(period), unit: 'kg', hint: tr('pesées de la période'), tone: this.tone(period) },
    );

    const rate = this.ratePerWeek();
    facts.push(
      rate == null
        ? { key: 'rate', label: tr('Rythme'), value: '—', unit: '', hint: tr('moins d’une semaine'), tone: 'none' }
        : { key: 'rate', label: tr('Rythme'), value: signedKg(rate), unit: tr('kg/sem'), hint: tr('depuis le début'), tone: this.tone(rate) },
    );

    const h = this.goals()?.heightCm;
    if (h && w.currentKg != null) {
      const bmi = w.currentKg / (h / 100) ** 2;
      const [hint, tone]: [string, Fact['tone']] =
        bmi < 18.5 ? [tr('maigreur'), 'warn'] : bmi < 25 ? [tr('poids normal'), 'ok'] : bmi < 30 ? [tr('surpoids'), 'warn'] : [tr('obésité'), 'bad'];
      facts.push({ key: 'bmi', label: tr('IMC'), value: n1(bmi), unit: '', hint, tone });
    } else if (w.latest?.bmi != null) {
      facts.push({ key: 'bmi', label: tr('IMC'), value: n1(w.latest.bmi), unit: '', hint: tr('mesuré par la balance'), tone: bmiTone(w.latest.bmi) });
    } else {
      facts.push({ key: 'bmi', label: tr('IMC'), value: '—', unit: '', hint: tr('taille à renseigner'), tone: 'none' });
    }
    return facts;
  });

  /**
   * Mesures de la balance à la dernière pesée (les absentes sont omises), avec l'évolution depuis
   * le relevé précédent : vert si elle va dans le bon sens, rouge sinon.
   */
  protected readonly composition = computed(() => {
    const { latest, previous } = this.weight();
    if (!latest || !hasComposition(latest)) return null;
    const losing = this.losing();
    const delta = (now: number, before: number | null | undefined, decimals: number, unit: string, better: 'up' | 'down' | 'goal') => {
      if (before == null) return null;
      const d = Math.round((now - before) * 10 ** decimals) / 10 ** decimals;
      if (d === 0) return { text: '=', tone: 'none' };
      const up = better === 'up' || (better === 'goal' && !losing);
      const sign = d > 0 ? '+' : '−';
      return { text: `${sign}${formatNumber(Math.abs(d), decimals)}${unit}`, tone: d > 0 === up ? 'ok' : 'bad' };
    };
    const unitOf = (unit: string) => (unit ? (unit === '%' ? '%' : ' ' + tr(unit)) : '');

    const items = COMPOSITION_FIELDS.filter(f => latest[f.key] != null).map(f => ({
      key: f.key as string,
      label: tr(f.label),
      value: formatNumber(latest[f.key]!, f.decimals),
      unit: unitOf(f.unit),
      // Écart en points pour les pourcentages.
      delta: delta(latest[f.key]!, previous?.[f.key], f.decimals, f.unit === '%' ? ' pt' : unitOf(f.unit), f.better),
    }));
    if (previous) {
      items.unshift({
        key: 'weightKg',
        label: tr('Poids'),
        value: formatNumber(latest.weightKg, 1),
        unit: ' kg',
        delta: delta(latest.weightKg, previous.weightKg, 1, ' kg', 'goal'),
      });
    }
    return { date: latest.date, previousDate: previous?.date ?? null, items };
  });

  protected readonly journeyLabel = computed(() => {
    const w = this.weight();
    return tr('Départ {start} kg, actuel {current} kg, objectif {target} kg : {pct} % du chemin.', {
      start: n1(w.initialKg),
      current: n1(w.currentKg),
      target: n1(w.targetKg),
      pct: Math.round(this.progress()),
    });
  });

  private tone(change: number): Fact['tone'] {
    if (Math.abs(change) < 0.05) return 'none';
    return (this.losing() ? change < 0 : change > 0) ? 'ok' : 'bad';
  }

  protected addWeight(): void {
    this.store.openWeighIn(todayIso());
  }

  protected abs = (v: number) => n1(Math.abs(v));
  protected round = Math.round;
  protected shortDate = (iso: string) => fmt(SHORT_DATE).format(fromIso(iso));
  protected fmt1 = n1;
}

function bmiTone(bmi: number): 'ok' | 'warn' | 'bad' {
  return bmi < 18.5 ? 'warn' : bmi < 25 ? 'ok' : bmi < 30 ? 'warn' : 'bad';
}

function formatNumber(v: number, decimals: number): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
}

function signedKg(v: number): string {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${n1(Math.abs(r))}`;
}
