import { ChangeDetectionStrategy, Component, afterNextRender, computed, input, signal } from '@angular/core';
import { tr } from '../core/i18n/i18n';

export interface Ring {
  /** Identifiant stable (sert aux id de dégradés). */
  key: string;
  label: string;
  value: number;
  goal: number;
  color: string;
  colorEnd: string;
}

interface RingGeometry extends Ring {
  r: number;
  circumference: number;
  progress: number;
  /** Longueur visible du premier tour. */
  dash: number;
  /** Longueur du second tour quand l'objectif est dépassé. */
  overDash: number;
}

/**
 * Anneaux concentriques façon Activity (iOS) : piste à 25 %, arc arrondi en dégradé,
 * second tour avec ombre portée quand on dépasse 100 %. Animation de tracé au montage.
 */
@Component({
  selector: 'app-activity-rings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + size() + ' ' + size()"
      [attr.width]="size()"
      [attr.height]="size()"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      <defs>
        @for (g of rings(); track g.key) {
          <linearGradient [attr.id]="uid + g.key" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" [attr.stop-color]="g.color" />
            <stop offset="1" [attr.stop-color]="g.colorEnd" />
          </linearGradient>
        }
        <filter [attr.id]="uid + 'shadow'" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color="#000" flood-opacity="0.75" />
        </filter>
      </defs>
      <g [attr.transform]="'rotate(-90 ' + c() + ' ' + c() + ')'">
        @for (g of rings(); track g.key; let i = $index) {
          <circle
            [attr.cx]="c()"
            [attr.cy]="c()"
            [attr.r]="g.r"
            fill="none"
            [attr.stroke]="g.color"
            stroke-opacity="0.22"
            [attr.stroke-width]="stroke()"
          />
          <circle
            class="arc"
            [style.transition-delay.ms]="i * 120"
            [attr.cx]="c()"
            [attr.cy]="c()"
            [attr.r]="g.r"
            fill="none"
            [attr.stroke]="'url(#' + uid + g.key + ')'"
            [attr.stroke-width]="stroke()"
            stroke-linecap="round"
            [attr.stroke-dasharray]="g.circumference"
            [attr.stroke-dashoffset]="drawn() ? g.circumference - g.dash : g.circumference"
          />
          @if (g.overDash > 0) {
            <circle
              class="arc over"
              [style.transition-delay.ms]="i * 120 + 700"
              [attr.cx]="c()"
              [attr.cy]="c()"
              [attr.r]="g.r"
              fill="none"
              [attr.stroke]="g.colorEnd"
              [attr.stroke-width]="stroke()"
              stroke-linecap="round"
              [attr.filter]="'url(#' + uid + 'shadow)'"
              [attr.stroke-dasharray]="g.circumference"
              [attr.stroke-dashoffset]="drawn() ? g.circumference - g.overDash : g.circumference"
            />
          }
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    .arc {
      transition: stroke-dashoffset 1.3s cubic-bezier(0.32, 0.72, 0, 1);
    }
  `,
})
export class ActivityRings {
  readonly data = input.required<Ring[]>();
  readonly size = input(180);
  /** Épaisseur relative (fraction de la taille). */
  readonly thickness = input(0.12);

  protected readonly uid = `r${Math.random().toString(36).slice(2, 8)}`;
  protected readonly drawn = signal(false);

  protected readonly stroke = computed(() => Math.max(3, this.size() * this.thickness()));
  protected readonly c = computed(() => this.size() / 2);

  protected readonly rings = computed<RingGeometry[]>(() => {
    const s = this.stroke();
    const gap = Math.max(1, s * 0.12);
    return this.data().map((ring, i) => {
      const r = this.c() - s / 2 - i * (s + gap);
      const circumference = 2 * Math.PI * r;
      const progress = ring.goal > 0 ? Math.max(0, ring.value / ring.goal) : 0;
      // Un arc à 0 reste invisible (pas de point fantôme du cap arrondi).
      const first = Math.min(progress, 1);
      const over = progress > 1 ? Math.min(progress - 1, 1) : 0;
      return {
        ...ring,
        r,
        circumference,
        progress,
        dash: first <= 0.001 ? 0 : first * circumference,
        overDash: over * circumference,
      };
    });
  });

  protected readonly ariaLabel = computed(() =>
    this.data()
      .map(r => tr('{label} {value} sur {goal}', { label: tr(r.label), value: Math.round(r.value), goal: r.goal }))
      .join(', '),
  );

  constructor() {
    afterNextRender(() => requestAnimationFrame(() => this.drawn.set(true)));
  }
}
