import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeArt, MedalShape } from './badge-art';

/** Sceau en étoile : pointes alternées entre deux rayons, pour les défis. */
function sunburst(points: number, outer: number, inner: number): string {
  const d = Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    return `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `${d.join(' ')} Z`;
}

export const MEDAL_SHAPES: Record<MedalShape, string> = {
  circle: 'M50 3 A47 47 0 1 1 49.99 3 Z',
  hexagon: 'M50 3 L90.7 26.5 L90.7 73.5 L50 97 L9.3 73.5 L9.3 26.5 Z',
  shield: 'M50 3 L88 13 Q94 15 94 21 L94 56 Q94 80 50 97 Q6 80 6 56 L6 21 Q6 15 12 13 Z',
  octagon: 'M32 6.6 L68 6.6 L93.4 32 L93.4 68 L68 93.4 L32 93.4 L6.6 68 L6.6 32 Z',
  burst: sunburst(16, 47, 40.5),
};

/** Face intérieure : la même forme réduite autour du centre. */
const INNER = 'translate(8.5 8.5) scale(0.83)';

const FLAME = 'M50 26 C57 36 64 42 64 54 A14 14 0 0 1 36 54 C36 47 39 43 43 39 C43 46 46 49 49 49 C47 41 47 33 50 26 Z';
const SPARK = 'M50 27 L55.5 44.5 L73 50 L55.5 55.5 L50 73 L44.5 55.5 L27 50 L44.5 44.5 Z';

/**
 * Médaille façon Apple Fitness. Gagnée : cerclage métallique, face en dégradé, motif en relief, reflet.
 * À gagner : simple contour gravé, pour que la forme reste reconnaissable sans compter sur la couleur.
 */
@Component({
  selector: 'app-medal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.shine]': 'shine() && earned()' },
  template: `
    <svg
      viewBox="0 0 100 100"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      [attr.aria-hidden]="label() ? null : 'true'"
    >
      @if (earned()) {
        <defs>
          <linearGradient [attr.id]="uid + 'metal'" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.3" stop-color="#b9b9c1" />
            <stop offset="0.52" stop-color="#f4f4f7" />
            <stop offset="0.78" stop-color="#85858e" />
            <stop offset="1" stop-color="#dcdce1" />
          </linearGradient>
          <linearGradient [attr.id]="uid + 'face'" x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0" [attr.stop-color]="art().from" />
            <stop offset="1" [attr.stop-color]="art().to" />
          </linearGradient>
          <radialGradient [attr.id]="uid + 'sheen'" cx="0.3" cy="0.2" r="0.75">
            <stop offset="0" stop-color="#fff" stop-opacity="0.45" />
            <stop offset="0.6" stop-color="#fff" stop-opacity="0" />
          </radialGradient>
          <linearGradient [attr.id]="uid + 'band'" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#fff" stop-opacity="0" />
            <stop offset="0.5" stop-color="#fff" stop-opacity="0.55" />
            <stop offset="1" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
          <clipPath [attr.id]="uid + 'clip'">
            <path [attr.d]="path()" [attr.transform]="inner" />
          </clipPath>
          <filter [attr.id]="uid + 'emboss'" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1.2" stdDeviation="0.8" flood-color="#000" flood-opacity="0.35" />
          </filter>
        </defs>

        <path [attr.d]="path()" [attr.fill]="'url(#' + uid + 'metal)'" />
        <path [attr.d]="path()" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="0.8" />
        <g [attr.transform]="inner">
          <path [attr.d]="path()" [attr.fill]="'url(#' + uid + 'face)'" />
          <path [attr.d]="path()" [attr.fill]="'url(#' + uid + 'sheen)'" />
          <path [attr.d]="path()" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.6" />
        </g>
      } @else {
        <path [attr.d]="path()" fill="#0c0c0d" stroke="#3a3a3c" stroke-width="2.4" />
        <path [attr.d]="path()" [attr.transform]="inner" fill="none" stroke="#3a3a3c" stroke-width="1.6" />
      }

      <g class="glyph" [class.earned]="earned()" [class.locked]="!earned()" [attr.filter]="earned() ? 'url(#' + uid + 'emboss)' : null">
        @switch (art().icon) {
          @case ('flame') {
            <path [attr.d]="flame" class="fillable" />
          }
          @case ('spark') {
            <path [attr.d]="spark" class="fillable" />
          }
          @case ('rings') {
            <circle cx="50" cy="50" r="18" class="line" stroke-width="4.5" />
            <circle cx="50" cy="50" r="11.5" class="line" stroke-width="4.5" />
            <circle cx="50" cy="50" r="5" class="line" stroke-width="4.5" />
          }
          @case ('steps') {
            <g transform="rotate(-12 41 47)">
              <ellipse cx="41" cy="39" rx="7.5" ry="11" class="fillable" />
              <ellipse cx="41" cy="58" rx="6" ry="5" class="fillable" />
            </g>
            <g transform="rotate(12 59 53)">
              <ellipse cx="59" cy="45" rx="7.5" ry="11" class="fillable" />
              <ellipse cx="59" cy="64" rx="6" ry="5" class="fillable" />
            </g>
          }
          @case ('target') {
            <circle cx="50" cy="50" r="19" class="line" stroke-width="4" />
            <circle cx="50" cy="50" r="11" class="line" stroke-width="4" />
            <circle cx="50" cy="50" r="4" class="fillable" />
          }
          @default {
            <text x="50" y="51" text-anchor="middle" dominant-baseline="central" [attr.font-size]="fontSize()">{{ art().text }}</text>
          }
        }
      </g>

      @if (earned()) {
        <g [attr.clip-path]="'url(#' + uid + 'clip)'">
          <rect class="band" x="-60" y="-10" width="40" height="120" [attr.fill]="'url(#' + uid + 'band)'" transform="skewX(-18)" />
        </g>
      }

    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    text {
      font-family: var(--font-rounded);
      font-weight: 800;
      letter-spacing: -0.5px;
    }
    .earned text,
    .earned .fillable {
      fill: #fff;
    }
    .earned .line {
      fill: none;
      stroke: #fff;
    }
    .locked text,
    .locked .fillable,
    .locked .line {
      fill: none;
      stroke: #5a5a5f;
      stroke-width: 1.3;
    }
    .band {
      opacity: 0;
    }
    :host(.shine) .band {
      animation: sweep 4.5s ease-in-out 0.8s infinite;
    }
    @keyframes sweep {
      0% {
        opacity: 1;
        transform: skewX(-18deg) translateX(0);
      }
      35%,
      100% {
        opacity: 1;
        transform: skewX(-18deg) translateX(190px);
      }
    }
  `,
})
export class Medal {
  readonly art = input.required<BadgeArt>();
  readonly earned = input(true);
  readonly size = input(96);
  /** Nom accessible ; vide = décoratif (le texte voisin porte l'information). */
  readonly label = input('');
  /** Reflet qui passe de temps en temps sur la face (pour les médailles mises en avant). */
  readonly shine = input(false);

  protected readonly uid = `m${Math.random().toString(36).slice(2, 8)}`;
  protected readonly inner = INNER;
  protected readonly flame = FLAME;
  protected readonly spark = SPARK;

  protected readonly path = computed(() => MEDAL_SHAPES[this.art().shape]);
  protected readonly fontSize = computed(() => {
    const n = (this.art().text ?? '').length;
    return n <= 2 ? 34 : n === 3 ? 28 : n === 4 ? 22 : 19;
  });
}
