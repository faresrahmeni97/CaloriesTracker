import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { n0, n1 } from '../core/util/dates';
import { niceMax, observeWidth } from './chart-width';
import { TPipe, tr } from '../core/i18n/i18n';

export interface BarPoint {
  key: string;
  /** Libellé d'axe (peut être vide pour alléger l'axe). */
  axisLabel: string;
  /** Libellé complet (lecture au survol, tableau). */
  title: string;
  value: number;
  /** false = pas de saisie : aucune barre, "Aucune saisie" au survol. */
  hasData: boolean;
}

const H = 210;
const PAD = { top: 16, right: 44, bottom: 26, left: 4 };

/**
 * Histogramme façon Apple Santé : en-tête "MOYENNE" remplacé par la valeur de la barre survolée,
 * barres fines arrondies posées sur la ligne de base, ligne d'objectif pointillée,
 * graduations à droite, vue tableau accessible.
 */
@Component({
  selector: 'app-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe],
  template: `
    <div class="readout" aria-live="polite">
      @if (active(); as a) {
        <div class="eyebrow">{{ a.hasData ? valueText() : ('Aucune saisie' | t) }}</div>
        <div class="value-xl">
          @if (a.hasData) {
            {{ fmt(a.value) }}<span class="unit">{{ unit() }}</span>
          } @else {
            –
          }
        </div>
        <div class="muted range">{{ a.title }}</div>
      } @else {
        <div class="eyebrow">{{ summaryText() }}</div>
        <div class="value-xl">
          @if (summaryValue() != null) {
            {{ fmt(summaryValue()!) }}<span class="unit">{{ unit() }}</span>
          } @else {
            –
          }
        </div>
        <div class="muted range">{{ rangeLabel() }}</div>
      }
    </div>

    <svg
      [attr.width]="width()"
      [attr.height]="H"
      [attr.viewBox]="'0 0 ' + width() + ' ' + H"
      role="img"
      [attr.aria-label]="ariaLabel()"
      (pointermove)="onMove($event)"
      (pointerdown)="onMove($event)"
      (pointerleave)="hover.set(null)"
    >
      <!-- grille récessive + graduations à droite -->
      @for (t of ticks(); track t.v) {
        <line [attr.x1]="PAD.left" [attr.x2]="width() - PAD.right" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" />
        <text [attr.x]="width() - PAD.right + 6" [attr.y]="t.y + 4" class="tick">{{ t.label }}</text>
      }

      <!-- repère de survol -->
      @if (hover() !== null) {
        <line [attr.x1]="bars()[hover()!].cx" [attr.x2]="bars()[hover()!].cx" [attr.y1]="PAD.top" [attr.y2]="baseline()" class="rule" />
      }

      @for (b of bars(); track b.key; let i = $index) {
        @if (b.h > 0) {
          <path
            class="bar"
            [class.dim]="hover() !== null && hover() !== i"
            [attr.d]="b.path"
            [attr.fill]="color()"
            [style.animation-delay.ms]="i * 12"
          />
        }
      }

      @if (goalY(); as gy) {
        <line [attr.x1]="PAD.left" [attr.x2]="width() - PAD.right" [attr.y1]="gy" [attr.y2]="gy" class="goal" />
        <text [attr.x]="width() - PAD.right + 6" [attr.y]="gy + 4" class="goal-label">{{ goalShort() }}</text>
      }

      <line [attr.x1]="PAD.left" [attr.x2]="width() - PAD.right" [attr.y1]="baseline()" [attr.y2]="baseline()" class="axis" />
      @for (b of bars(); track b.key) {
        @if (b.axisLabel) {
          <text [attr.x]="b.cx" [attr.y]="H - 6" class="xlabel">{{ b.axisLabel }}</text>
        }
      }
    </svg>

    @if (goal() != null) {
      <div class="legend muted">
        <span class="dash"></span>{{ '{label} : {value}' | t: { label: goalText(), value: fmt(goal()!) + ' ' + unit() } }}
      </div>
    }

    <button type="button" class="btn ghost toggle" (click)="showTable.set(!showTable())" [attr.aria-expanded]="showTable()">
      {{ (showTable() ? 'Masquer les données' : 'Afficher les données') | t }}
    </button>
    @if (showTable()) {
      <table class="data-table">
        <thead>
          <tr><th>{{ 'Période' | t }}</th><th>{{ valueText() }} ({{ unit() }})</th></tr>
        </thead>
        <tbody>
          @for (p of points(); track p.key) {
            <tr><td>{{ p.title }}</td><td>{{ p.hasData ? fmt(p.value) : '–' }}</td></tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host {
      display: block;
      user-select: none;
    }
    .readout {
      min-height: 76px;
      margin-bottom: 6px;
    }
    .range {
      font-size: 15px;
      margin-top: 2px;
    }
    svg {
      display: block;
      overflow: visible;
      touch-action: pan-y;
      cursor: crosshair;
    }
    .grid {
      stroke: var(--hairline);
      stroke-width: 1;
    }
    .axis {
      stroke: var(--separator);
      stroke-width: 1;
    }
    .tick,
    .goal-label {
      font-size: 11px;
      fill: var(--text-2);
    }
    .goal-label {
      font-weight: 600;
      fill: var(--text);
    }
    .xlabel {
      font-size: 11px;
      fill: var(--text-2);
      text-anchor: middle;
    }
    .goal {
      stroke: var(--text);
      stroke-opacity: 0.7;
      stroke-width: 1.5;
      stroke-dasharray: 4 4;
    }
    .rule {
      stroke: var(--text-2);
      stroke-width: 1;
    }
    .bar {
      transform-box: fill-box;
      transform-origin: bottom;
      animation: grow 0.7s cubic-bezier(0.32, 0.72, 0, 1) both;
      transition: opacity 0.2s;
    }
    .bar.dim {
      opacity: 0.35;
    }
    @keyframes grow {
      from {
        transform: scaleY(0);
      }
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
      opacity: 0.7;
    }
    .toggle {
      font-size: 13px;
      margin-top: 4px;
    }
  `,
})
export class BarChart {
  readonly points = input.required<BarPoint[]>();
  readonly color = input.required<string>();
  readonly unit = input('');
  readonly decimals = input(0);
  readonly goal = input<number | null>(null);
  /** Libellés déjà traduits ; à défaut, « Objectif », « Valeur », « Moyenne » dans la langue courante. */
  readonly goalLabel = input('');
  readonly valueLabel = input('');
  readonly summaryLabel = input('');
  protected readonly goalText = computed(() => this.goalLabel() || tr('Objectif'));
  protected readonly valueText = computed(() => this.valueLabel() || tr('Valeur'));
  protected readonly summaryText = computed(() => this.summaryLabel() || tr('Moyenne'));
  readonly summaryValue = input<number | null>(null);
  readonly rangeLabel = input('');

  protected readonly H = H;
  protected readonly PAD = PAD;
  protected readonly width = observeWidth();
  protected readonly hover = signal<number | null>(null);
  protected readonly showTable = signal(false);

  protected readonly baseline = computed(() => H - PAD.bottom);
  private readonly plotW = computed(() => Math.max(40, this.width() - PAD.left - PAD.right));

  private readonly yMax = computed(() => {
    const max = Math.max(0, ...this.points().map(p => p.value), this.goal() ?? 0);
    return niceMax(max * 1.08);
  });

  private y(v: number): number {
    const inner = this.baseline() - PAD.top;
    return this.baseline() - (v / this.yMax()) * inner;
  }

  protected readonly ticks = computed(() => {
    const max = this.yMax();
    return [0, max / 2, max].map(v => ({ v, y: this.y(v), label: n0(v) }));
  });

  protected readonly goalY = computed(() => {
    const g = this.goal();
    return g != null && g > 0 ? this.y(g) : null;
  });

  protected readonly goalShort = computed(() => n0(this.goal()));

  protected readonly bars = computed(() => {
    const pts = this.points();
    const band = this.plotW() / Math.max(1, pts.length);
    // Barres fines : au plus 60 % de la bande, au moins 2 px de fond entre deux barres.
    const w = Math.max(2, Math.min(band * 0.6, band - 2, 26));
    const r = Math.min(4, w / 2);
    const base = this.baseline();
    return pts.map((p, i) => {
      const cx = PAD.left + band * i + band / 2;
      const top = p.hasData ? this.y(p.value) : base;
      const h = Math.max(0, base - top);
      const x = cx - w / 2;
      const rr = Math.min(r, h);
      // Coins arrondis uniquement en haut ; base carrée posée sur l'axe.
      const path =
        h <= 0
          ? ''
          : `M${x},${base} V${top + rr} Q${x},${top} ${x + rr},${top} H${x + w - rr} Q${x + w},${top} ${x + w},${top + rr} V${base} Z`;
      return { key: p.key, axisLabel: p.axisLabel, cx, h, path };
    });
  });

  protected readonly active = computed(() => {
    const i = this.hover();
    return i === null ? null : (this.points()[i] ?? null);
  });

  protected readonly ariaLabel = computed(
    () => `${this.valueText()}, ${this.rangeLabel()}. ${this.summaryText()} ${this.fmt(this.summaryValue() ?? 0)} ${this.unit()}.`,
  );

  protected fmt = (v: number) => (this.decimals() > 0 ? n1(v) : n0(v));

  protected onMove(ev: PointerEvent): void {
    const svg = ev.currentTarget as SVGSVGElement;
    const x = ev.clientX - svg.getBoundingClientRect().left - PAD.left;
    const n = this.points().length;
    if (!n) return;
    const band = this.plotW() / n;
    const i = Math.floor(x / band);
    this.hover.set(i >= 0 && i < n ? i : null);
  }
}
