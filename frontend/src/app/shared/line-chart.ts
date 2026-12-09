import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TPipe, locale } from '../core/i18n/i18n';
import { n1 } from '../core/util/dates';
import { observeWidth } from './chart-width';

export interface LinePoint {
  key: string;
  axisLabel: string;
  title: string;
  value: number | null;
}

const H = 180;
const PAD = { top: 14, right: 44, bottom: 26, left: 8 };

/** Courbe de poids : trait 2 px, marqueurs 8 px avec anneau de fond, réticule + lecture au survol. */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe],
  template: `
    <svg
      [attr.width]="width()"
      [attr.height]="H"
      [attr.viewBox]="'0 0 ' + width() + ' ' + H"
      role="img"
      [attr.aria-label]="label() || ('Évolution du poids' | t)"
      (pointermove)="onMove($event)"
      (pointerdown)="onMove($event)"
      (pointerleave)="hover.set(null)"
      (click)="onPick()"
      [class.pickable]="pickable()"
    >
      @for (t of ticks(); track t.v) {
        <line
          [attr.x1]="PAD.left"
          [attr.x2]="width() - PAD.right"
          [attr.y1]="t.y"
          [attr.y2]="t.y"
          class="grid"
        />
        <text [attr.x]="width() - PAD.right + 6" [attr.y]="t.y + 4" class="tick">
          {{ t.label }}
        </text>
      }
      @if (targetY(); as ty) {
        <line
          [attr.x1]="PAD.left"
          [attr.x2]="width() - PAD.right"
          [attr.y1]="ty"
          [attr.y2]="ty"
          class="target"
        />
      }
      @if (path()) {
        <path [attr.d]="path()" class="line" [attr.stroke]="color()" pathLength="1" />
      }
      @for (p of dots(); track p.key) {
        <circle
          [attr.cx]="p.x"
          [attr.cy]="p.y"
          [attr.r]="dotR()"
          [attr.fill]="color()"
          class="dot"
        />
      }
      @if (selectedDot(); as s) {
        <circle [attr.cx]="s.x" [attr.cy]="s.y" r="9" [attr.stroke]="color()" class="selected" />
      }
      @if (hoverDot(); as h) {
        <line
          [attr.x1]="h.x"
          [attr.x2]="h.x"
          [attr.y1]="PAD.top"
          [attr.y2]="H - PAD.bottom"
          class="rule"
        />
        <circle [attr.cx]="h.x" [attr.cy]="h.y" r="6" [attr.fill]="color()" class="dot active" />
        <g [attr.transform]="'translate(' + tipX(h.x) + ',' + 0 + ')'">
          <rect x="0" y="-2" width="112" height="38" rx="8" class="tip" />
          <text x="10" y="14" class="tip-v">{{ fmt(h.value) }} {{ unit() }}</text>
          <text x="10" y="29" class="tip-d">{{ h.title }}</text>
        </g>
      }
      @for (p of axis(); track p.key) {
        <text [attr.x]="p.x" [attr.y]="H - 6" class="xlabel">{{ p.axisLabel }}</text>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      user-select: none;
    }
    svg {
      display: block;
      overflow: visible;
      touch-action: pan-y;
    }
    .grid {
      stroke: var(--hairline);
    }
    .tick,
    .xlabel {
      font-size: 11px;
      fill: var(--text-2);
    }
    .xlabel {
      text-anchor: middle;
    }
    .target {
      stroke: var(--text);
      stroke-opacity: 0.6;
      stroke-dasharray: 4 4;
      stroke-width: 1.5;
    }
    .line {
      fill: none;
      stroke-width: 2;
      stroke-linejoin: round;
      stroke-linecap: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: draw 1.2s cubic-bezier(0.32, 0.72, 0, 1) forwards;
    }
    @keyframes draw {
      to {
        stroke-dashoffset: 0;
      }
    }
    .dot {
      stroke: var(--surface);
      stroke-width: 2;
    }
    .rule {
      stroke: var(--text-2);
    }
    .pickable {
      cursor: pointer;
    }
    .selected {
      fill: none;
      stroke-width: 2;
      animation: ring-in 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes ring-in {
      from {
        transform: scale(0.3);
        opacity: 0;
      }
    }
    .tip {
      fill: var(--surface-3);
    }
    .tip-v {
      font-size: 13px;
      font-weight: 700;
      fill: var(--text);
    }
    .tip-d {
      font-size: 11px;
      fill: var(--text-2);
    }
  `,
})
export class LineChart {
  readonly points = input.required<LinePoint[]>();
  readonly color = input('var(--c-weight)');
  readonly target = input<number | null>(null);
  readonly label = input('');
  readonly unit = input('kg');
  readonly decimals = input(1);
  /** Point entouré (clé) ; pickable : un clic sur la courbe émet la clé du point le plus proche. */
  readonly selected = input<string | null>(null);
  readonly pickable = input(false);
  readonly pick = output<string>();

  protected readonly H = H;
  protected readonly PAD = PAD;
  protected readonly width = observeWidth();
  protected readonly hover = signal<number | null>(null);

  private readonly domain = computed(() => {
    const vals = this.points()
      .map((p) => p.value)
      .filter((v): v is number => v != null);
    const t = this.target();
    if (t != null) vals.push(t);
    if (!vals.length) return { min: 0, max: 1 };
    // Marge d'une unité pour le poids (1 décimale) ; 0,1 pour 2 décimales (masse osseuse) ;
    // proportionnelle à l'écart pour les grandes valeurs entières (métabolisme en kcal).
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const d = this.decimals();
    const step = d >= 2 ? 0.1 : d === 1 ? 1 : Math.max(1, Math.ceil((hi - lo) * 0.2));
    const snap = (v: number) => Math.round(v / step) * step;
    const min = snap(Math.floor((lo - step) / step) * step);
    const max = snap(Math.ceil((hi + step) / step) * step);
    return { min, max: max <= min ? min + step : max };
  });

  private x(i: number): number {
    const n = Math.max(1, this.points().length);
    const w = this.width() - PAD.left - PAD.right;
    return PAD.left + (w / n) * (i + 0.5);
  }

  private y(v: number): number {
    const { min, max } = this.domain();
    return PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);
  }

  protected readonly ticks = computed(() => {
    const { min, max } = this.domain();
    // Graduations entières, sauf pour les petites valeurs à 2 décimales.
    const d = this.decimals() >= 2 ? 1 : 0;
    const mid = Math.round(((min + max) / 2) * 10 ** d) / 10 ** d;
    return [min, mid, max].map((v) => ({ v, y: this.y(v), label: `${+v.toFixed(d)}` }));
  });

  protected readonly targetY = computed(() => {
    const t = this.target();
    return t == null ? null : this.y(t);
  });

  protected readonly dots = computed(() =>
    this.points()
      .map((p, i) =>
        p.value == null
          ? null
          : { key: p.key, x: this.x(i), y: this.y(p.value), value: p.value, title: p.title, i },
      )
      .filter((d): d is NonNullable<typeof d> => d !== null),
  );

  /** Marqueurs plus fins quand la courbe est dense (historique complet). */
  protected readonly dotR = computed(() => (this.dots().length > 40 ? 2.5 : 4));

  protected readonly path = computed(() =>
    this.dots()
      .map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)},${d.y.toFixed(1)}`)
      .join(' '),
  );

  protected readonly axis = computed(() =>
    this.points()
      .map((p, i) => ({ key: p.key, axisLabel: p.axisLabel, x: this.x(i) }))
      .filter((p) => p.axisLabel),
  );

  protected readonly hoverDot = computed(() => {
    const i = this.hover();
    if (i === null) return null;
    const dots = this.dots();
    if (!dots.length) return null;
    // Point saisi le plus proche de la colonne survolée.
    return dots.reduce((best, d) => (Math.abs(d.i - i) < Math.abs(best.i - i) ? d : best));
  });

  protected readonly selectedDot = computed(() => {
    const key = this.selected();
    return key == null ? null : (this.dots().find((d) => d.key === key) ?? null);
  });

  protected onPick(): void {
    const h = this.hoverDot();
    if (h && this.pickable()) this.pick.emit(h.key);
  }

  protected tipX = (x: number) =>
    Math.min(Math.max(PAD.left, x - 56), this.width() - PAD.right - 112 + 40);
  protected fmt = (v: number) =>
    this.decimals() === 1
      ? n1(v)
      : new Intl.NumberFormat(locale(), {
          minimumFractionDigits: this.decimals(),
          maximumFractionDigits: this.decimals(),
        }).format(v);

  protected onMove(ev: PointerEvent): void {
    const svg = ev.currentTarget as SVGSVGElement;
    const n = this.points().length;
    if (!n) return;
    const w = this.width() - PAD.left - PAD.right;
    const i = Math.floor(((ev.clientX - svg.getBoundingClientRect().left - PAD.left) / w) * n);
    this.hover.set(i >= 0 && i < n ? i : null);
  }
}
