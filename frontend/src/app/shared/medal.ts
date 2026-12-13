import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { BadgeArt, MedalShape } from './badge-art';

type Point = [number, number];

/** Polygone régulier aux sommets arrondis (les hexagones Apple n'ont pas d'angle vif). */
function roundedPolygon(sides: number, radius: number, rotation: number, corner: number): string {
  const pts: Point[] = Array.from({ length: sides }, (_, i) => {
    const a = rotation + (i * 2 * Math.PI) / sides;
    return [50 + radius * Math.cos(a), 50 + radius * Math.sin(a)];
  });
  const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const side = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  const t = corner / side;
  const f = (p: Point) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  return (
    pts
      .map((p, i) => {
        const prev = pts[(i + sides - 1) % sides];
        const next = pts[(i + 1) % sides];
        return `${i ? 'L' : 'M'}${f(lerp(p, prev, t))} Q${f(p)} ${f(lerp(p, next, t))}`;
      })
      .join(' ') + ' Z'
  );
}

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
  hexagon: roundedPolygon(6, 48, -Math.PI / 2, 7),
  shield: 'M50 3 L88 13 Q94 15 94 21 L94 56 Q94 80 50 97 Q6 80 6 56 L6 21 Q6 15 12 13 Z',
  octagon: roundedPolygon(8, 48, -Math.PI / 2 + Math.PI / 8, 5),
  burst: sunburst(16, 47, 40.5),
};

/** Face intérieure : la même forme réduite autour du centre, laissant voir le cerclage de métal. */
const INNER = 'translate(7 7) scale(0.86)';

const FLAME = 'M50 26 C57 36 64 42 64 54 A14 14 0 0 1 36 54 C36 47 39 43 43 39 C43 46 46 49 49 49 C47 41 47 33 50 26 Z';
const SPARK = 'M50 27 L55.5 44.5 L73 50 L55.5 55.5 L50 73 L44.5 55.5 L27 50 L44.5 44.5 Z';
const TWINKLE = 'M0 -5 C0.6 -1 1 -0.6 5 0 C1 0.6 0.6 1 0 5 C-0.6 1 -1 0.6 -5 0 C-1 -0.6 -0.6 -1 0 -5 Z';

/** Or poli et argent : reflets francs, comme un métal usiné sous une lumière de studio. */
const METALS = {
  gold: {
    rim: ['#fff6cf', '#eac65c', '#a2711a', '#f8e08f', '#b07f1b', '#f3d681'],
    soft: ['#fff3c2', '#e6b94b', '#9a6a10'],
    engrave: 'rgba(80, 50, 0, 0.55)',
    light: 'rgba(255, 248, 220, 0.6)',
  },
  silver: {
    rim: ['#ffffff', '#dcdce2', '#8c8c95', '#f6f6f9', '#9b9ba4', '#e6e6ea'],
    soft: ['#ffffff', '#cfcfd6', '#7c7c85'],
    engrave: 'rgba(40, 40, 52, 0.5)',
    light: 'rgba(255, 255, 255, 0.65)',
  },
  rose: {
    rim: ['#fff0f3', '#f4b7c4', '#b9677a', '#ffd9e1', '#a85a6c', '#f7c6d1'],
    soft: ['#ffe9ee', '#e8a2b3', '#9c4e60'],
    engrave: 'rgba(90, 20, 40, 0.55)',
    light: 'rgba(255, 235, 240, 0.6)',
  },
};

/**
 * Un seul observateur pour toutes les médailles : les reflets et les étincelles ne tournent que pour
 * celles qui sont à l'écran (une vitrine compte des dizaines de médailles).
 */
const visibility = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | null = null;
function watch(el: Element, onChange: (visible: boolean) => void): () => void {
  observer ??= new IntersectionObserver(entries => entries.forEach(e => visibility.get(e.target)?.(e.isIntersecting)));
  visibility.set(el, onChange);
  observer.observe(el);
  return () => {
    observer?.unobserve(el);
    visibility.delete(el);
  };
}

const PRISM = ['#ff5a7a', '#ffcc33', '#6bff6b', '#3de0ff', '#a77bff'];

/** Cercles d'émail cloisonné (style enamel), en coordonnées 0–100. Plusieurs dispositions. */
const LAYOUTS: [number, number, number][][] = [
  [[61, 60, 25], [41, 71, 17]],
  [[58, 41, 20], [62, 66, 21], [37, 62, 15]],
  [[50, 65, 26], [67, 43, 16]],
  [[40, 45, 19], [62, 59, 24]],
];

const STARS: [number, number, number][] = [
  [12, 22, 1.1],
  [90, 30, 0.8],
  [82, 90, 1],
  [16, 80, 0.7],
  [50, 4, 0.9],
  [97, 62, 0.75],
  [4, 52, 0.85],
  [60, 98, 0.7],
];

/**
 * Médaille dans l'esprit des récompenses Apple Fitness : cerclage de métal poli, émail cloisonné,
 * chiffres en fil d'or ou pictogrammes en or massif. Une fois gagnée, un reflet la balaie de temps
 * en temps (plus souvent avec shine), les défis scintillent, et elle s'incline sous le doigt (tilt).
 * À gagner : simple gravure grise des mêmes formes, pour que la médaille reste reconnaissable.
 */
@Component({
  selector: 'app-medal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.earned]': 'earned()',
    '[class.tilting]': 'tilting()',
    '[class.in-view]': 'inView()',
    '(pointermove)': 'move($event)',
    '(pointerleave)': 'leave()',
    '(pointercancel)': 'leave()',
  },
  template: `
    <div
      class="coin"
      [style.width.px]="size()"
      [style.height.px]="size()"
      [style.transform]="transform()"
      [style.--period.s]="period()"
      [style.--delay.s]="delay()"
    >
    <svg
      class="body"
      viewBox="0 0 100 100"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      [attr.aria-hidden]="label() ? null : 'true'"
    >
      <defs>
        <linearGradient [attr.id]="uid + 'rim'" x1="0" y1="0" x2="1" y2="1">
          @for (c of metal().rim; track $index) {
            <stop [attr.offset]="$index / (metal().rim.length - 1)" [attr.stop-color]="c" />
          }
        </linearGradient>
        <linearGradient [attr.id]="uid + 'soft'" x1="0" y1="0" x2="0.3" y2="1">
          @for (c of metal().soft; track $index) {
            <stop [attr.offset]="$index / (metal().soft.length - 1)" [attr.stop-color]="c" />
          }
        </linearGradient>
        <linearGradient [attr.id]="uid + 'enamel'" x1="0.15" y1="0" x2="0.85" y2="1">
          @for (c of enamelStops(); track $index) {
            <stop [attr.offset]="$index / (enamelStops().length - 1)" [attr.stop-color]="c" />
          }
        </linearGradient>
        <linearGradient [attr.id]="uid + 'white'" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#dedee6" />
        </linearGradient>
        <radialGradient [attr.id]="uid + 'dark'" cx="0.35" cy="0.28" r="0.9">
          <stop offset="0" stop-color="#3b362f" />
          <stop offset="0.55" stop-color="#1d1a16" />
          <stop offset="1" stop-color="#0c0b09" />
        </radialGradient>
        <radialGradient [attr.id]="uid + 'love'" cx="0.5" cy="0.42" r="0.6">
          <stop offset="0" stop-color="#ff7fb8" />
          <stop offset="0.6" stop-color="#d81b60" />
          <stop offset="1" stop-color="#5c0a2e" />
        </radialGradient>
        <filter [attr.id]="uid + 'gray'">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.35" />
          </feComponentTransfer>
        </filter>
        <radialGradient [attr.id]="uid + 'gloss'" [attr.cx]="gloss()[0]" [attr.cy]="gloss()[1]" r="0.7">
          <stop offset="0" stop-color="#fff" stop-opacity="0.5" />
          <stop offset="0.55" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <clipPath [attr.id]="uid + 'clip'">
          <path [attr.d]="path()" [attr.transform]="inner" />
        </clipPath>
        <filter [attr.id]="uid + 'emboss'" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0.9" stdDeviation="0.5" flood-color="#000" flood-opacity="0.6" />
        </filter>
      </defs>

      <!-- Cerclage -->
      <path [attr.d]="path()" [attr.fill]="earned() ? url('rim') : '#0c0c0d'" [attr.stroke]="earned() ? 'rgba(0,0,0,0.4)' : '#3a3a3c'" [attr.stroke-width]="earned() ? 0.6 : 2.2" />

      <!-- Face -->
      <g [attr.clip-path]="url('clip')">
        @switch (art().style) {
          @case ('enamel') {
            <rect width="100" height="100" [attr.fill]="earned() ? url('white') : '#0c0c0d'" />
            @for (c of circles(); track $index) {
              <circle [attr.cx]="c[0]" [attr.cy]="c[1]" [attr.r]="c[2]" [attr.fill]="earned() ? url('enamel') : 'none'" />
            }
            @for (c of circles(); track $index) {
              <circle [attr.cx]="c[0]" [attr.cy]="c[1]" [attr.r]="c[2]" fill="none" [attr.stroke]="wire()" stroke-width="1.3" [attr.filter]="emboss()" />
            }
          }
          @case ('split') {
            <rect width="100" height="100" [attr.fill]="earned() ? url('enamel') : '#0c0c0d'" />
            <path d="M0 71 L100 51 L100 100 L0 100 Z" [attr.fill]="earned() ? url('rim') : '#0c0c0d'" />
            @if (earned()) {
              <path d="M0 71 L100 51" stroke="rgba(0,0,0,0.35)" stroke-width="2" />
            }
            <path d="M0 71 L100 51" [attr.stroke]="wire()" stroke-width="1.2" />
            <!-- Bandeau gravé : deux filets parallèles au biseau, et le thème du défi -->
            <g fill="none" stroke-width="0.7">
              @for (o of [3.5, 15.5]; track o) {
                @if (earned()) {
                  <path [attr.d]="'M0 ' + (71 + o + 0.5) + ' L100 ' + (51 + o + 0.5)" [attr.stroke]="metal().light" />
                }
                <path [attr.d]="'M0 ' + (71 + o) + ' L100 ' + (51 + o)" [attr.stroke]="earned() ? metal().engrave : '#3a3a3c'" />
              }
            </g>
            @if (art().band; as band) {
              <g class="band-text" transform="rotate(-11.3 50 70.5)">
                @if (earned()) {
                  <text x="50" y="71" text-anchor="middle" dominant-baseline="central" [attr.fill]="metal().light">{{ band }}</text>
                }
                <text x="50" y="70.5" text-anchor="middle" dominant-baseline="central" [attr.fill]="earned() ? metal().engrave : '#4a4a4e'">
                  {{ band }}
                </text>
              </g>
            }
          }
          @case ('dark') {
            <rect width="100" height="100" [attr.fill]="earned() ? url(art().image ? 'love' : 'dark') : '#0c0c0d'" />
            @if (earned()) {
              <g fill="none" stroke="#ffd98a" stroke-opacity="0.05" stroke-width="0.6">
                @for (r of guilloche; track r) {
                  <circle cx="50" cy="50" [attr.r]="r" />
                }
              </g>
            }
          }
          @case ('half') {
            <rect width="100" height="100" [attr.fill]="earned() ? url('dark') : '#0c0c0d'" />
            <rect width="100" height="50" [attr.fill]="earned() ? url('rim') : '#0c0c0d'" />
            @for (c of chevrons(); track $index) {
              <polyline [attr.points]="c" fill="none" [attr.stroke]="wire()" stroke-width="1.6" stroke-linejoin="miter" [attr.filter]="emboss()" />
            }
            @if (earned()) {
              <line x1="0" y1="50.8" x2="100" y2="50.8" stroke="rgba(0,0,0,0.45)" stroke-width="1.6" />
            }
            <line x1="0" y1="50" x2="100" y2="50" [attr.stroke]="wire()" stroke-width="1.1" />
          }
        }

        <!-- Chiffre ou pictogramme -->
        <g [attr.transform]="glyphTransform()" [attr.filter]="glyphFilter()" [attr.display]="art().image ? 'none' : null">
          @switch (art().icon) {
            @case ('flame') {
              <path [attr.d]="flame" [attr.fill]="glyph().fill" [attr.stroke]="glyph().stroke" [attr.stroke-width]="glyph().width" />
            }
            @case ('spark') {
              <path [attr.d]="spark" [attr.fill]="glyph().fill" [attr.stroke]="glyph().stroke" [attr.stroke-width]="glyph().width" />
            }
            @case ('steps') {
              <g [attr.fill]="glyph().fill" [attr.stroke]="glyph().stroke" [attr.stroke-width]="glyph().width">
                <g transform="rotate(-12 41 47)">
                  <ellipse cx="41" cy="39" rx="7.5" ry="11" />
                  <ellipse cx="41" cy="58" rx="6" ry="5" />
                </g>
                <g transform="rotate(12 59 53)">
                  <ellipse cx="59" cy="45" rx="7.5" ry="11" />
                  <ellipse cx="59" cy="64" rx="6" ry="5" />
                </g>
              </g>
            }
            @case ('rings') {
              <g fill="none" [attr.stroke]="glyph().line" [attr.stroke-width]="glyph().lineWidth">
                <circle cx="50" cy="50" r="21" />
                <circle cx="50" cy="50" r="14" />
                <circle cx="50" cy="50" r="7" />
              </g>
            }
            @case ('target') {
              <g fill="none" [attr.stroke]="glyph().line" [attr.stroke-width]="glyph().lineWidth">
                <circle cx="50" cy="50" r="20" />
                <circle cx="50" cy="50" r="12" />
              </g>
              <circle cx="50" cy="50" r="4.5" [attr.fill]="glyph().fill" [attr.stroke]="glyph().stroke" [attr.stroke-width]="glyph().width" />
            }
            @default {
              <text
                x="50"
                y="51"
                text-anchor="middle"
                dominant-baseline="central"
                [class]="'num ' + glyphMode() + ' ' + art().style"
                [attr.font-size]="fontSize()"
                [attr.fill]="glyph().fill"
                [attr.stroke]="glyph().stroke"
                [attr.stroke-width]="glyph().width"
              >
                {{ art().text }}
              </text>
            }
          }
        </g>
      </g>

      <!-- Biseau et fil intérieur -->
      @if (earned()) {
        <path [attr.d]="path()" [attr.transform]="inner" fill="none" stroke="rgba(0,0,0,0.38)" stroke-width="2.4" />
      }
      <path [attr.d]="path()" [attr.transform]="inner" fill="none" [attr.stroke]="earned() ? url('soft') : '#3a3a3c'" [attr.stroke-width]="earned() ? 1.3 : 1.6" />

      @if (earned()) {
        <!-- Vernis : un reflet doux qui suit l'inclinaison, et un éclat qui balaie la médaille -->
        <path [attr.d]="path()" [attr.transform]="inner" [attr.fill]="url('gloss')" />
      }

      @if (art().image; as image) {
        <!-- Autocollant : il déborde de la médaille ; grisé tant qu'il reste à gagner. -->
        <image [attr.href]="image" x="-7" y="-9" width="114" height="114" [attr.filter]="earned() ? null : url('gray')" />
      }
    </svg>
    @if (earned()) {
      <!-- Couche animée à part : le corps (filtres, dégradés) n'est jamais re-rastérisé pendant le reflet. -->
      <svg class="fx" viewBox="0 0 100 100" [attr.width]="size()" [attr.height]="size()" aria-hidden="true">
        <defs>
          <linearGradient [attr.id]="uid + 'sweep'" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#fff" stop-opacity="0" />
            <stop offset="0.5" stop-color="#fff" stop-opacity="0.6" />
            <stop offset="1" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
          <clipPath [attr.id]="uid + 'fxclip'">
            <path [attr.d]="path()" [attr.transform]="inner" />
          </clipPath>
        </defs>
        <g [attr.clip-path]="'url(#' + uid + 'fxclip)'">
          <rect class="sweep" x="-60" y="-10" width="38" height="120" [attr.fill]="url('sweep')" />
        </g>
        @if (art().sparkle || shine()) {
          @for (s of stars(); track $index) {
            <path class="twinkle" [attr.d]="twinkle" [style.--x.px]="s[0]" [style.--y.px]="s[1]" [style.--s]="s[2]" [style.animation-delay.s]="$index * 0.9 + delay() / 3" fill="#fff" />
          }
        }
      </svg>
    }
    </div>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
      perspective: 600px;
    }
    .coin {
      position: relative;
      transition: transform 0.5s var(--spring);
    }
    :host(.tilting) .coin {
      transition: transform 0.08s linear;
    }
    svg {
      display: block;
      overflow: visible;
    }
    .fx {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    :host(.earned) .body {
      filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.45));
    }
    .num {
      font-family: -apple-system, 'SF Pro Display', 'Helvetica Neue', 'Segoe UI', Roboto, sans-serif;
      letter-spacing: -1.5px;
    }
    /* Chiffres en fil d'or : une graisse très fine, comme les médailles Move Goals. */
    .num.wire {
      font-weight: 300;
    }
    /* Chiffre réduit au-dessus du bandeau : un peu plus de corps pour rester lisible sur l'émail. */
    .num.wire.split {
      font-weight: 400;
    }
    .num.solid {
      font-family: var(--font-rounded);
      font-weight: 800;
      letter-spacing: -0.5px;
    }
    .band-text text {
      font-family: var(--font-rounded);
      font-size: 6px;
      font-weight: 800;
      letter-spacing: 0.8px;
    }
    .sweep {
      will-change: transform;
      transform: skewX(-18deg) translateX(0);
      animation: sweep var(--period, 9s) ease-in-out var(--delay, 0s) infinite paused;
    }
    .twinkle {
      transform: translate(var(--x), var(--y)) scale(0);
      animation: twinkle 3.6s ease-in-out infinite paused;
    }
    :host(.in-view) .sweep,
    :host(.in-view) .twinkle {
      animation-play-state: running;
    }
    @keyframes sweep {
      0% {
        transform: skewX(-18deg) translateX(0);
      }
      28%,
      100% {
        transform: skewX(-18deg) translateX(200px);
      }
    }
    @keyframes twinkle {
      0%,
      60%,
      100% {
        transform: translate(var(--x), var(--y)) scale(0) rotate(0deg);
        opacity: 0;
      }
      75% {
        transform: translate(var(--x), var(--y)) scale(var(--s)) rotate(45deg);
        opacity: 1;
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
  /** Médaille mise en avant : le reflet passe plus souvent et elle scintille. */
  readonly shine = input(false);
  /** S'incline sous le doigt ou la souris, le reflet suit. */
  readonly tilt = input(false);

  protected readonly uid = `m${Math.random().toString(36).slice(2, 8)}`;
  protected readonly inner = INNER;
  protected readonly flame = FLAME;
  protected readonly spark = SPARK;
  protected readonly twinkle = TWINKLE;
  protected readonly stars = computed(() => STARS.slice(0, this.art().stars ?? 4));
  protected readonly guilloche = [8, 13, 18, 23, 28, 33, 38];

  protected readonly path = computed(() => MEDAL_SHAPES[this.art().shape]);
  protected readonly metal = computed(() => METALS[this.art().metal]);
  protected readonly enamelStops = computed(() => (this.art().prism ? PRISM : (this.art().stops ?? [this.art().from, this.art().to])));
  protected readonly circles = computed(() => LAYOUTS[this.art().seed % LAYOUTS.length]);

  /** Chevrons imbriqués du style half : la « montagne » des plus longues séances. */
  protected readonly chevrons = computed(() =>
    Array.from({ length: this.art().chevrons ?? 0 }, (_, k) => {
      const apex = 60 + k * 7;
      return `0,${apex + 50} 50,${apex} 100,${apex + 50}`;
    }),
  );

  /** Reflets décalés d'une médaille à l'autre : la vitrine scintille sans clignoter en chœur. */
  protected readonly period = computed(() => (this.shine() ? 4.5 : 8 + (this.art().seed % 5)));
  protected readonly delay = computed(() => (this.shine() ? 0.8 : (this.art().seed % 70) / 10));

  protected readonly glyphMode = computed(() => {
    const style = this.art().style;
    return style === 'dark' ? 'solid' : style === 'half' ? 'engraved' : 'wire';
  });

  protected readonly glyphTransform = computed(() => {
    switch (this.art().style) {
      case 'split':
        return 'translate(50 50) translate(-5 -11) scale(0.8) translate(-50 -50)';
      case 'half':
        return 'translate(50 27) scale(0.42) translate(-50 -50)';
      default:
        return null;
    }
  });

  protected readonly fontSize = computed(() => {
    const n = (this.art().text ?? '').length;
    if (this.glyphMode() === 'solid') return n <= 2 ? 40 : n === 3 ? 32 : n === 4 ? 26 : 22;
    return n <= 1 ? 68 : n === 2 ? 54 : n === 3 ? 40 : 32;
  });

  /** Peinture du chiffre ou du pictogramme selon le style, ou gravure grise s'il reste à gagner. */
  protected readonly glyph = computed(() => {
    if (!this.earned()) return { fill: 'none', stroke: '#5a5a5f', width: 1, line: '#5a5a5f', lineWidth: 1.4 };
    if (this.glyphMode() === 'engraved') {
      const engrave = this.metal().engrave;
      return { fill: engrave, stroke: 'none', width: 0, line: engrave, lineWidth: 4.5 };
    }
    const gold = this.url('soft');
    return {
      fill: gold,
      // Un liseré sombre détache le fil d'or de l'émail clair.
      stroke: this.glyphMode() === 'wire' ? 'rgba(110,70,0,0.6)' : 'none',
      width: 0.5,
      line: gold,
      lineWidth: this.glyphMode() === 'wire' ? 2.2 : 4.5,
    };
  });

  protected readonly glyphFilter = computed(() => (this.earned() && this.glyphMode() !== 'engraved' ? this.url('emboss') : null));
  protected readonly wire = computed(() => (this.earned() ? this.url('soft') : '#3a3a3c'));
  protected readonly emboss = computed(() => (this.earned() ? this.url('emboss') : null));

  // ── Inclinaison ──────────────────────────────────────────────────────────

  private readonly angle = signal<[number, number]>([0, 0]);
  protected readonly tilting = signal(false);
  protected readonly transform = computed(() => {
    const [x, y] = this.angle();
    return x || y ? `rotateX(${(-y * 18).toFixed(1)}deg) rotateY(${(x * 18).toFixed(1)}deg)` : null;
  });
  /** Le reflet glisse à l'opposé de l'inclinaison, comme une lumière fixe sur une pièce qu'on tourne. */
  protected readonly gloss = computed(() => {
    const [x, y] = this.angle();
    return [0.32 - x * 0.35, 0.22 - y * 0.35];
  });

  protected move(e: PointerEvent): void {
    if (!this.tilt() || !this.earned()) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.tilting.set(true);
    this.angle.set([(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5]);
  }

  protected leave(): void {
    this.tilting.set(false);
    this.angle.set([0, 0]);
  }

  protected readonly inView = signal(false);

  constructor() {
    const host = inject(ElementRef).nativeElement as HTMLElement;
    let stop: (() => void) | null = null;
    afterNextRender(() => (stop = watch(host, visible => this.inView.set(visible))));
    inject(DestroyRef).onDestroy(() => stop?.());
  }

  protected url(id: string): string {
    return `url(#${this.uid}${id})`;
  }
}
