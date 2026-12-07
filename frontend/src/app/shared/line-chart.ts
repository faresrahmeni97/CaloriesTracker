import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';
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
    >
      @for (t of ticks(); track t.v) {
        <line [attr.x1]="PAD.left" [attr.x2]="width() - PAD.right" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" />
        <text [attr.x]="width() - PAD.right + 6" [attr.y]="t.y + 4" class="tick">{{ t.label }}</text>
      }
      @if (targetY(); as ty) {
        <line [attr.x1]="PAD.left" [attr.x2]="width() - PAD.right" [attr.y1]="ty" [attr.y2]="ty" class="target" />
      }
      @if (path()) {
        <path [attr.d]="path()" class="line" [attr.stroke]="color()" pathLength="1" />
      }
      @for (p of dots(); track p.key) {
        <circle [attr.cx]="p.x" [attr.cy]="p.y" r="4" [attr.fill]="color()" class="dot" />
      }
      @if (hoverDot(); as h) {
        <line [attr.x1]="h.x" [attr.x2]="h.x" [attr.y1]="PAD.top" [attr.y2]="H - PAD.bottom" class="rule" />
        <circle [attr.cx]="h.x" [attr.cy]="h.y" r="6" [attr.fill]="color()" class="dot active" />
        <g [attr.transform]="'translate(' + tipX(h.x) + ',' + 0 + ')'">
          <rect x="0" y="-2" width="112" height="38" rx="8" class="tip" />
          <text x="10" y="14" class="tip-v">{{ fmt(h.value) }} kg</text>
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

  protected readonly H = H;
  protected readonly PAD = PAD;
  protected readonly width = observeWidth();
  protected readonly hover = signal<number | null>(null);

  private readonly domain = computed(() => {
    const vals = this.points()
      .map(p => p.value)
      .filter((v): v is number => v != null);
    const t = this.target();
    if (t != null) vals.push(t);
    if (!vals.length) return { min: 0, max: 1 };
    const min = Math.floor(Math.min(...vals) - 1);
    const max = Math.ceil(Math.max(...vals) + 1);
    return { min, max: max === min ? min + 1 : max };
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
    const mid = Math.round((min + max) / 2);
    return [min, mid, max].map(v => ({ v, y: this.y(v), label: `${v}` }));
  });

  protected readonly targetY = computed(() => {
    const t = this.target();
    return t == null ? null : this.y(t);
  });

  protected readonly dots = computed(() =>
    this.points()
      .map((p, i) => (p.value == null ? null : { key: p.key, x: this.x(i), y: this.y(p.value), value: p.value, title: p.title, i }))
      .filter((d): d is NonNullable<typeof d> => d !== null),
  );

  protected readonly path = computed(() =>
    this.dots()
      .map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)},${d.y.toFixed(1)}`)
      .join(' '),
  );

  protected readonly axis = computed(() =>
    this.points()
      .map((p, i) => ({ key: p.key, axisLabel: p.axisLabel, x: this.x(i) }))
      .filter(p => p.axisLabel),
  );

  protected readonly hoverDot = computed(() => {
    const i = this.hover();
    if (i === null) return null;
    const dots = this.dots();
    if (!dots.length) return null;
    // Point saisi le plus proche de la colonne survolée.
    return dots.reduce((best, d) => (Math.abs(d.i - i) < Math.abs(best.i - i) ? d : best));
  });

  protected tipX = (x: number) => Math.min(Math.max(PAD.left, x - 56), this.width() - PAD.right - 112 + 40);
  protected fmt = (v: number) => n1(v);

  protected onMove(ev: PointerEvent): void {
    const svg = ev.currentTarget as SVGSVGElement;
    const n = this.points().length;
    if (!n) return;
    const w = this.width() - PAD.left - PAD.right;
    const i = Math.floor(((ev.clientX - svg.getBoundingClientRect().left - PAD.left) / w) * n);
    this.hover.set(i >= 0 && i < n ? i : null);
  }
}
