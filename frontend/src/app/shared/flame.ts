import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { tr } from '../core/i18n/i18n';

export interface BurnLevel {
  key: 'out' | 'ember' | 'warm' | 'fire' | 'blaze' | 'inferno';
  label: string;
}

/** Palier de la flamme selon calories actives / objectif actif. */
export function burnLevel(ratio: number): BurnLevel {
  if (ratio <= 0) return { key: 'out', label: 'Éteint' };
  if (ratio < 0.5) return { key: 'ember', label: 'Braises' };
  if (ratio < 1) return { key: 'warm', label: 'Ça chauffe' };
  if (ratio < 2) return { key: 'fire', label: 'En feu' };
  if (ratio < 3) return { key: 'blaze', label: 'Brasier' };
  return { key: 'inferno', label: 'Incandescent' };
}

const OUTER = 'M30 4 C38 20 52 30 52 50 C52 66 42 76 30 76 C18 76 8 66 8 50 C8 38 16 32 20 22 C22 32 26 36 28 36 C26 24 26 14 30 4 Z';

interface Spark {
  x: number;
  dx: number;
  r: number;
  dur: number;
  delay: number;
}

/**
 * Flamme vivante : plus on brûle de calories par rapport à l'objectif, plus elle est haute,
 * rapide et lumineuse ; au-delà de 100 % elle lâche des étincelles, au-delà de 300 % son cœur blanchit.
 * Avec « Réduire les animations », elle reste immobile : la taille et le libellé portent l'information.
 */
@Component({
  selector: 'app-flame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': "'lvl-' + level().key",
    '[style.--flicker]': "duration() + 's'",
  },
  template: `
    <svg viewBox="0 0 60 80" [attr.width]="size()" [attr.height]="size() * 1.33" role="img" [attr.aria-label]="ariaLabel()">
      <defs>
        <radialGradient [attr.id]="uid + 'glow'" cx="0.5" cy="0.6" r="0.5">
          <stop offset="0" stop-color="#ff9f0a" stop-opacity="0.9" />
          <stop offset="1" stop-color="#ff453a" stop-opacity="0" />
        </radialGradient>
        <linearGradient [attr.id]="uid + 'outer'" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#ff2d1a" />
          <stop offset="0.6" stop-color="#ff6a00" />
          <stop offset="1" stop-color="#ffb020" />
        </linearGradient>
        <linearGradient [attr.id]="uid + 'mid'" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#ff8a00" />
          <stop offset="1" stop-color="#ffd60a" />
        </linearGradient>
        <linearGradient [attr.id]="uid + 'core'" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" [attr.stop-color]="coreColor()" />
          <stop offset="1" stop-color="#ffffff" stop-opacity="0.9" />
        </linearGradient>
      </defs>

      <ellipse class="glow" cx="30" cy="58" rx="30" ry="26" [attr.fill]="'url(#' + uid + 'glow)'" [attr.opacity]="glow()" />

      <g [attr.transform]="scale()">
        <path class="layer outer" [attr.d]="path" [attr.fill]="'url(#' + uid + 'outer)'" />
        <path class="layer mid" [attr.d]="path" [attr.fill]="'url(#' + uid + 'mid)'" />
        <path class="layer core" [attr.d]="path" [attr.fill]="'url(#' + uid + 'core)'" />
      </g>

      @for (s of sparks(); track $index) {
        <circle
          class="spark"
          [attr.cx]="s.x"
          cy="60"
          [attr.r]="s.r"
          [style.--dx.px]="s.dx"
          [style.animation-duration.s]="s.dur"
          [style.animation-delay.s]="s.delay"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    svg {
      overflow: visible;
    }
    .layer {
      transform-box: view-box;
      transform-origin: 30px 76px;
      animation: flicker var(--flicker, 1.6s) ease-in-out infinite;
    }
    .mid {
      transform: scale(0.72);
      animation-name: flicker-mid;
      animation-delay: -0.3s;
    }
    .core {
      transform: scale(0.44, 0.5);
      animation-name: flicker-core;
      animation-delay: -0.6s;
    }
    .glow {
      transform-box: view-box;
      transform-origin: 30px 58px;
      animation: glow calc(var(--flicker, 1.6s) * 1.7) ease-in-out infinite alternate;
    }
    .spark {
      fill: #ffd60a;
      opacity: 0;
      animation: rise 1.4s linear infinite;
    }
    :host(.lvl-out) svg {
      filter: grayscale(1);
      opacity: 0.35;
    }
    :host(.lvl-out) .layer,
    :host(.lvl-out) .glow {
      animation: none;
    }
    @keyframes flicker {
      0%,
      100% {
        transform: scale(1, 1) skewX(0deg);
      }
      25% {
        transform: scale(0.97, 1.06) skewX(-2deg);
      }
      50% {
        transform: scale(1.02, 0.95) skewX(1.5deg);
      }
      75% {
        transform: scale(0.98, 1.04) skewX(-1deg);
      }
    }
    @keyframes flicker-mid {
      0%,
      100% {
        transform: scale(0.72);
      }
      50% {
        transform: scale(0.68, 0.8);
      }
    }
    @keyframes flicker-core {
      0%,
      100% {
        transform: scale(0.44, 0.5);
      }
      50% {
        transform: scale(0.4, 0.58);
      }
    }
    @keyframes glow {
      from {
        transform: scale(0.92);
      }
      to {
        transform: scale(1.08);
      }
    }
    @keyframes rise {
      0% {
        opacity: 0;
        transform: translate(0, 0);
      }
      15% {
        opacity: 1;
      }
      100% {
        opacity: 0;
        transform: translate(var(--dx, 0px), -58px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .layer,
      .glow {
        animation-name: none !important;
      }
      .spark {
        display: none;
      }
    }
  `,
})
export class Flame {
  /** Calories actives / objectif actif (1 = objectif atteint). */
  readonly intensity = input(0);
  readonly size = input(56);
  readonly label = input('');

  protected readonly uid = `f${Math.random().toString(36).slice(2, 8)}`;
  protected readonly path = OUTER;

  private readonly i = computed(() => Math.max(0, this.intensity() || 0));
  protected readonly level = computed(() => burnLevel(this.i()));

  protected readonly ariaLabel = computed(
    () => this.label() || tr("Flamme : {level}, {pct} % de l'objectif actif", { level: tr(this.level().label).toLowerCase(), pct: Math.round(this.i() * 100) }),
  );

  /** Plus petite tant que l'objectif n'est pas atteint, puis plus haute au-delà. */
  protected readonly scale = computed(() => {
    const i = this.i();
    const s = i <= 0 ? 0.55 : 0.55 + 0.45 * Math.min(i, 1);
    const tall = 1 + Math.min(Math.max(i - 1, 0), 2) * 0.09;
    return `translate(30 76) scale(${s} ${s * tall}) translate(-30 -76)`;
  });

  protected readonly duration = computed(() => +(1.8 / (1 + Math.min(this.i(), 3) * 0.45)).toFixed(2));
  protected readonly glow = computed(() => Math.min(0.95, 0.12 + this.i() * 0.3));
  protected readonly coreColor = computed(() => (this.i() >= 3 ? '#cfe9ff' : '#fff1b8'));

  protected readonly sparks = computed<Spark[]>(() => {
    const i = this.i();
    const n = i < 1 ? 0 : Math.min(16, Math.round(i * 5));
    return Array.from({ length: n }, (_, k) => ({
      x: 20 + ((k * 37) % 21),
      dx: ((k * 53) % 21) - 10,
      r: 0.8 + (k % 3) * 0.45,
      dur: 0.9 + ((k * 13) % 9) / 10,
      delay: ((k * 27) % 17) / 10,
    }));
  });
}
