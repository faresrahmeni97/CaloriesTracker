import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Goals, StatsSummary } from '../../core/api/models';
import { n0, n1 } from '../../core/util/dates';
import { TPipe, tr } from '../../core/i18n/i18n';
import { CountUp } from '../../shared/count-up';
import { inViewOnce } from '../../shared/in-view';

/** Circonférence de l'anneau (r = 42), reprise telle quelle dans l'animation CSS. */
const C = 263.9;
/** Espace entre deux segments de l'anneau, en unités de circonférence. */
const GAP = 3;

interface Macro {
  key: string;
  label: string;
  color: string;
  grams: number;
  kcal: number;
  pct: number;
  goal: number | null;
  kind: 'min' | 'max';
}

/**
 * Répartition des calories : un anneau qui se dessine segment par segment (part de chaque macronutriment
 * dans les calories), puis chaque macro face à son objectif : minimum de protéines, maximum de glucides et lipides.
 */
@Component({
  selector: 'app-macro-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, TPipe],
  host: { '[class.in-view]': 'inView()' },
  template: `
    <section class="card">
      <div class="top">
        <svg class="donut" viewBox="0 0 100 100" role="img" [attr.aria-label]="ariaLabel()">
          <circle cx="50" cy="50" r="42" class="track" />
          @for (s of segments(); track s.key; let i = $index) {
            <circle
              cx="50"
              cy="50"
              r="42"
              class="seg"
              [attr.stroke]="s.color"
              [style.stroke-dasharray]="s.length + ' ' + circumference"
              [attr.transform]="'rotate(' + s.rotate + ' 50 50)'"
              [style.animation-delay.ms]="150 + i * 280"
            />
          }
          <text x="50" y="47" class="total" text-anchor="middle">{{ totalText() }}</text>
          <text x="50" y="61" class="caption" text-anchor="middle">{{ 'kcal / jour' | t }}</text>
        </svg>

        <ul class="legend">
          @for (m of macros(); track m.key; let i = $index) {
            <li [style.animation-delay.ms]="250 + i * 120">
              <i class="swatch" [style.background]="m.color"></i>
              <div class="name">
                <span>{{ m.label | t }}</span>
                <span class="muted">{{ fmt1(m.grams) }} g · {{ fmt0(m.kcal) }} kcal</span>
              </div>
              <b class="pct"><app-count-up [value]="inView() ? m.pct : 0" />{{ ' %' | t }}</b>
            </li>
          }
        </ul>
      </div>

      <h3 class="sub">{{ 'Face à vos objectifs' | t }}</h3>
      <div class="goals">
        @for (m of macros(); track m.key; let i = $index) {
          @let st = status(m);
          <div class="goal" [style.animation-delay.ms]="500 + i * 120">
            <div class="goal-head">
              <span><i class="swatch" [style.background]="m.color"></i>{{ m.label | t }}</span>
              <span [class]="'badge ' + st.tone">{{ st.text }}</span>
            </div>
            <div class="bar" [attr.aria-label]="barLabel(m)">
              <span class="fill" [style.width.%]="width(m)" [style.background]="m.color" [class.over]="st.tone === 'bad'" [style.transition-delay.ms]="600 + i * 120"></span>
              @if (m.goal) {
                <span class="marker" [style.left.%]="markerAt(m)"></span>
              }
            </div>
            <div class="scale muted">
              <span>{{ '{n} g/j en moyenne' | t: { n: fmt1(m.grams) } }}</span>
              @if (m.goal) {
                <span>{{ (m.kind === 'min' ? 'min.' : 'max.') | t }} {{ m.goal }} g</span>
              } @else {
                <span>{{ "pas d'objectif" | t }}</span>
              }
            </div>
          </div>
        }
      </div>

      <p class="note muted">{{ "1 g de protéines ou de glucides apporte 4 kcal, 1 g de lipides 9 kcal : c'est ce qui fixe la part de chacun." | t }}</p>
    </section>
  `,
  styles: `
    /* Tout attend que la carte arrive à l'écran. */
    :host(:not(.in-view)) *,
    :host(:not(.in-view)) {
      animation-play-state: paused !important;
    }
    :host {
      display: block;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .donut {
      flex: none;
      width: 132px;
      height: 132px;
    }
    .donut circle {
      fill: none;
      stroke-width: 13;
    }
    .track {
      stroke: var(--surface-2);
    }
    .seg {
      stroke-linecap: butt;
      animation: seg-draw 0.9s var(--spring) both;
    }
    .total {
      font-family: var(--font-rounded);
      font-size: 17px;
      font-weight: 800;
      fill: var(--text);
    }
    .caption {
      font-size: 7.5px;
      fill: var(--text-2);
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 12px;
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 8px;
      animation: fade-up 0.5s var(--spring) both;
    }
    .name {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      font-size: 15px;
      font-weight: 600;
    }
    .name .muted {
      font-size: 12px;
      font-weight: 400;
    }
    .pct {
      font-family: var(--font-rounded);
      font-size: 20px;
      white-space: nowrap;
    }
    .sub {
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-2);
      margin: 20px 0 10px;
    }
    .goals {
      display: grid;
      gap: 14px;
    }
    .goal {
      animation: fade-up 0.5s var(--spring) both;
    }
    .goal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 15px;
      margin-bottom: 6px;
    }
    .badge {
      font-size: 12px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .badge.ok {
      color: #7ee2a0;
      background: rgba(48, 209, 88, 0.15);
    }
    .badge.warn {
      color: #ffd60a;
      background: rgba(255, 214, 10, 0.13);
    }
    .badge.bad {
      color: #ff8a80;
      background: rgba(255, 69, 58, 0.15);
    }
    .badge.none {
      color: var(--text-2);
      background: var(--surface-2);
    }
    .bar {
      position: relative;
      height: 10px;
      border-radius: 5px;
      background: var(--surface-2);
    }
    .fill {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: 5px;
      width: 0;
      transition: width 1.1s var(--spring);
    }
    :host(:not(.in-view)) .fill {
      width: 0 !important;
    }
    /* Au-delà du maximum : la fin de la barre vire au rouge. */
    .fill.over {
      background-image: linear-gradient(90deg, transparent 70%, rgba(255, 69, 58, 0.85)) !important;
    }
    .marker {
      position: absolute;
      top: -4px;
      bottom: -4px;
      width: 2px;
      margin-left: -1px;
      border-radius: 1px;
      background: var(--text);
      box-shadow: 0 0 0 2px var(--surface);
    }
    .scale {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      margin-top: 5px;
    }
    .note {
      font-size: 12px;
      margin: 18px 0 0;
      line-height: 1.4;
    }
    @keyframes seg-draw {
      from {
        stroke-dasharray: 0 263.9;
      }
    }
    @keyframes fade-up {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
    @media (max-width: 360px) {
      .top {
        flex-direction: column;
      }
      .legend {
        width: 100%;
      }
    }
  `,
})
export class MacroCard {
  readonly summary = input.required<StatsSummary>();
  readonly goals = input<Goals | null>(null);

  protected readonly inView = inViewOnce(0.25);
  protected readonly circumference = C;

  protected readonly macros = computed<Macro[]>(() => {
    const s = this.summary();
    const g = this.goals();
    const list = [
      { key: 'p', label: 'Protéines', color: 'var(--c-protein)', grams: s.avgProteinG, kcal: s.avgProteinG * 4, goal: g?.proteinMinG || null, kind: 'min' as const },
      { key: 'c', label: 'Glucides', color: 'var(--c-carbs)', grams: s.avgCarbsG, kcal: s.avgCarbsG * 4, goal: g?.carbsMaxG ?? null, kind: 'max' as const },
      { key: 'l', label: 'Lipides', color: 'var(--c-fat)', grams: s.avgFatG, kcal: s.avgFatG * 9, goal: g?.fatMaxG ?? null, kind: 'max' as const },
    ];
    const total = list.reduce((a, m) => a + m.kcal, 0) || 1;
    return list.map(m => ({ ...m, pct: Math.round((m.kcal / total) * 100) }));
  });

  protected readonly totalKcal = computed(() => this.macros().reduce((a, m) => a + m.kcal, 0));
  protected readonly totalText = computed(() => n0(this.totalKcal()));

  /** Segments de l'anneau, chacun tourné pour commencer là où le précédent finit (départ à midi). */
  protected readonly segments = computed(() => {
    let start = 0;
    return this.macros().map(m => {
      const share = m.kcal / (this.totalKcal() || 1);
      const seg = { key: m.key, color: m.color, length: Math.max(0, share * C - GAP), rotate: -90 + (start / C) * 360 };
      start += share * C;
      return seg;
    });
  });

  protected readonly ariaLabel = computed(
    () => `${tr('Répartition des calories')} : ${this.macros().map(m => `${tr(m.label)} ${m.pct} %`).join(', ')}`,
  );

  /** Statut face à l'objectif : un minimum se dépasse, un maximum se respecte. */
  protected status(m: Macro): { text: string; tone: 'ok' | 'warn' | 'bad' | 'none' } {
    if (!m.goal) return { text: '—', tone: 'none' };
    const r = m.grams / m.goal;
    if (m.kind === 'min') {
      if (r >= 1) return { text: `✓ ${tr('Atteint')}`, tone: 'ok' };
      return { text: tr('Manque {n} g', { n: n0(m.goal - m.grams) }), tone: r >= 0.85 ? 'warn' : 'bad' };
    }
    if (r <= 1) return { text: `✓ ${tr('Sous le max')}`, tone: 'ok' };
    return { text: `+${n0(m.grams - m.goal)} g`, tone: r <= 1.1 ? 'warn' : 'bad' };
  }

  /** Échelle commune à la barre et au repère : l'objectif aux deux tiers, sauf si la valeur va plus loin. */
  private scale(m: Macro): number {
    return Math.max(m.goal ? m.goal * 1.5 : 0, m.grams * 1.1, 1);
  }
  protected width = (m: Macro) => Math.min(100, (m.grams / this.scale(m)) * 100);
  protected markerAt = (m: Macro) => ((m.goal ?? 0) / this.scale(m)) * 100;

  protected barLabel(m: Macro): string {
    const base = tr('{label} : {n} g par jour', { label: tr(m.label), n: n1(m.grams) });
    if (!m.goal) return base;
    return base + tr(m.kind === 'min' ? ', objectif minimum {n} g' : ', objectif maximum {n} g', { n: m.goal });
  }

  protected fmt0 = n0;
  protected fmt1 = n1;
}
