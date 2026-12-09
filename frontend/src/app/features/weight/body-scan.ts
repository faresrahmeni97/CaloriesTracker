import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { WeightLog } from '../../core/api/models';
import { TPipe, tr } from '../../core/i18n/i18n';
import { fmt, fromIso } from '../../core/util/dates';
import { CountUp } from '../../shared/count-up';
import {
  COMPOSITION_FIELDS,
  CompositionKey,
  formatMeasure,
  hasComposition,
  measureDelta,
  unitSuffix,
} from '../trends/body-composition';

const LONG_DATE = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;

/** Repère de la scène (viewBox 360 × 460) : la silhouette (200 × 440) est centrée, décalée de OX / OY. */
const OX = 80;
const OY = 10;

/**
 * Moitié droite de la silhouette, du haut du crâne à l'entrejambe (repère 200 × 440, axe x = 100).
 * La moitié gauche est son miroir ; le contour est lissé en spline de Catmull-Rom.
 */
const HALF: [number, number][] = [
  [100, 12],
  [111, 15],
  [117, 25],
  [118.5, 37],
  [116, 49],
  [111, 58],
  [108, 64],
  [109, 72],
  [121, 78],
  [137, 82],
  [147, 91],
  [151, 106],
  [153, 130],
  [156, 158],
  [160, 188],
  [164, 216],
  [168, 232],
  [168, 247],
  [163, 256],
  [157, 250],
  [154, 232],
  [150, 210],
  [145, 182],
  [141, 154],
  [138, 130],
  [135, 117],
  [132, 140],
  [128, 166],
  [127, 190],
  [132, 214],
  [136, 240],
  [135, 276],
  [129, 316],
  [130, 346],
  [125, 386],
  [121, 408],
  [128, 419],
  [125, 428],
  [109, 428],
  [106, 414],
  [108, 386],
  [110, 346],
  [107, 316],
  [105, 282],
  [102, 256],
  [100, 248],
];

function silhouette(): string {
  const left = HALF.slice(1, -1)
    .reverse()
    .map(([x, y]): [number, number] => [200 - x, y]);
  const pts = [...HALF, ...left].map(([x, y]): [number, number] => [x + OX, y + OY]);
  const n = pts.length;
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + ' Z';
}

const BODY = silhouette();

type Side = 'left' | 'right';

/** Mesures placées sur le corps : point d'ancrage (repère de la scène) et hauteur de l'étiquette. */
const SPOTS: {
  key: CompositionKey;
  short: string;
  side: Side;
  y: number;
  at: [number, number];
  icon: string;
}[] = [
  {
    key: 'bodyWaterPct',
    short: 'Eau',
    side: 'left',
    y: 112,
    at: [163, 138],
    icon: 'M3 15c2 0 2-1.5 4.5-1.5S10 15 12 15s2.5-1.5 4.5-1.5S19 15 21 15M3 19.5c2 0 2-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5M12 3c1.8 2.2 3 3.8 3 5.3a3 3 0 0 1-6 0C9 6.8 10.2 5.2 12 3Z',
  },
  {
    key: 'bodyFatPct',
    short: 'Graisse',
    side: 'left',
    y: 222,
    at: [158, 214],
    icon: 'M12 3.5c3.4 4.2 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.4-6 5.8-10.2Z',
  },
  {
    key: 'boneMassKg',
    short: 'Os',
    side: 'left',
    y: 332,
    at: [165, 372],
    icon: 'M8.2 5.6a2.4 2.4 0 1 0-2.6 2.6 2.4 2.4 0 1 0 2.9 2.9l4.4 4.4a2.4 2.4 0 1 0 2.9 2.9 2.4 2.4 0 1 0 2.6-2.6 2.4 2.4 0 1 0-2.9-2.9l-4.4-4.4a2.4 2.4 0 1 0-2.9-2.9Z',
  },
  {
    key: 'heartRateBpm',
    short: 'Cœur',
    side: 'right',
    y: 112,
    at: [191, 134],
    icon: 'M12 20s-7.5-4.6-7.5-10.4A4.1 4.1 0 0 1 12 7.3a4.1 4.1 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20ZM6 12.5h3l1.5-2.5 2.5 5 1.5-2.5H18',
  },
  {
    key: 'visceralFat',
    short: 'Viscérale',
    side: 'right',
    y: 222,
    at: [183, 202],
    icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  },
  {
    key: 'skeletalMuscleKg',
    short: 'Muscle',
    side: 'right',
    y: 332,
    at: [199, 300],
    icon: 'M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11',
  },
];

/** Mesures sans emplacement sur le corps : en pastilles sous la silhouette. */
const CHIPS: CompositionKey[] = ['basalMetabolismKcal', 'proteinPct', 'bmi', 'fatFreeMassKg'];

/** Durée du balayage, synchronisée avec la barre « Analyse… ». */
const SCAN_MS = 1800;

let nextId = 0;

/**
 * Scan corporel d'une pesée : silhouette holographique balayée par un faisceau, mesures de la balance
 * accrochées aux zones du corps (graisse, eau, os, cœur, graisse viscérale, muscle), évolution par rapport
 * au relevé précédent. Chaque changement de pesée relance le balayage.
 */
@Component({
  selector: 'app-body-scan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, TPipe],
  host: { '[class.scanned]': 'scanned()' },
  template: `
    @let l = log();
    <section class="card scan">
      <div class="aura" aria-hidden="true"></div>
      <header>
        <div>
          <span class="eyebrow">{{ 'Scan corporel' | t }}</span>
          <div class="weight">
            <app-count-up [value]="l.weightKg" [decimals]="1" [duration]="1200" /><span class="unit"
              >kg</span
            >
          </div>
          <span class="date">{{ longDate() }}</span>
        </div>
        @if (weightDelta(); as d) {
          <span class="pill" [class]="'pill ' + d.tone">
            @if (d.text !== '=') {
              <svg viewBox="0 0 12 12" [class.down]="!d.up" aria-hidden="true">
                <path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" />
              </svg>
            }
            {{ d.text }}
            <small>{{ 'vs pesée précédente' | t }}</small>
          </span>
        }
      </header>

      <!-- Recréée à chaque pesée : le balayage et l'arrivée des mesures se rejouent. -->
      @for (k of [l.date]; track k) {
        <div class="stage" role="img" [attr.aria-label]="ariaLabel()">
          <svg viewBox="0 0 360 460" class="art" aria-hidden="true">
            <defs>
              <pattern
                [attr.id]="id + '-dots'"
                width="4.5"
                height="4.5"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2.25" cy="2.25" r="0.85" fill="#ffc48a" />
              </pattern>
              <linearGradient [attr.id]="id + '-fill'" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#ffb066" stop-opacity="0.34" />
                <stop offset="0.55" stop-color="#ff7a2e" stop-opacity="0.2" />
                <stop offset="1" stop-color="#ff5a1f" stop-opacity="0.1" />
              </linearGradient>
              <linearGradient [attr.id]="id + '-band'" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#ff9a4d" stop-opacity="0" />
                <stop offset="0.85" stop-color="#ffb066" stop-opacity="0.55" />
                <stop offset="1" stop-color="#fff1e0" stop-opacity="0.95" />
              </linearGradient>
              <radialGradient [attr.id]="id + '-floor'" cx="0.5" cy="0.5" r="0.5">
                <stop offset="0" stop-color="#ff8a3d" stop-opacity="0.45" />
                <stop offset="1" stop-color="#ff8a3d" stop-opacity="0" />
              </radialGradient>
              <linearGradient [attr.id]="id + '-beam'" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stop-color="#ff8a3d" stop-opacity="0.22" />
                <stop offset="1" stop-color="#ff8a3d" stop-opacity="0" />
              </linearGradient>
              <clipPath [attr.id]="id + '-clip'"><path [attr.d]="body" /></clipPath>
              <filter [attr.id]="id + '-glow'" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="5" />
              </filter>
            </defs>

            <!-- Sol : plateau lumineux et anneaux qui pulsent -->
            <path
              d="M120 452 L150 40 L210 40 L240 452 Z"
              [attr.fill]="'url(#' + id + '-beam)'"
              class="beam"
            />
            <ellipse cx="180" cy="446" rx="120" ry="16" [attr.fill]="'url(#' + id + '-floor)'" />
            <ellipse cx="180" cy="446" rx="92" ry="12" class="floor-ring" />
            <ellipse cx="180" cy="446" rx="62" ry="8" class="floor-ring r2" />
            <ellipse cx="180" cy="446" rx="92" ry="12" class="floor-pulse" />

            <!-- Silhouette -->
            <path [attr.d]="body" class="halo" [attr.filter]="'url(#' + id + '-glow)'" />
            <path [attr.d]="body" [attr.fill]="'url(#' + id + '-fill)'" class="body" />
            <g [attr.clip-path]="'url(#' + id + '-clip)'">
              <rect
                x="0"
                y="0"
                width="360"
                height="460"
                [attr.fill]="'url(#' + id + '-dots)'"
                class="dots"
              />
              <rect
                x="0"
                y="-70"
                width="360"
                height="70"
                [attr.fill]="'url(#' + id + '-band)'"
                class="band"
              />
              <rect
                x="0"
                y="-70"
                width="360"
                height="70"
                [attr.fill]="'url(#' + id + '-band)'"
                class="band idle"
              />
            </g>
            <path [attr.d]="body" class="outline" />
            <line x1="40" x2="320" y1="0" y2="0" class="laser" />

            <!-- Liaisons étiquette → zone du corps -->
            @for (s of spots(); track s.key; let i = $index) {
              @if (s.value != null) {
                <polyline
                  [attr.points]="s.wire"
                  class="wire"
                  [style.stroke]="s.color"
                  [style.animation-delay.ms]="SCAN + i * 90"
                  pathLength="1"
                />
                <circle
                  [attr.cx]="s.at[0]"
                  [attr.cy]="s.at[1]"
                  r="7"
                  class="spot-pulse"
                  [style.fill]="s.color"
                  [style.animation-delay.ms]="SCAN + 300 + i * 90"
                />
                <circle
                  [attr.cx]="s.at[0]"
                  [attr.cy]="s.at[1]"
                  r="3.2"
                  class="spot"
                  [style.fill]="s.color"
                  [style.animation-delay.ms]="SCAN + i * 90"
                />
              }
            }
          </svg>

          @for (s of spots(); track s.key; let i = $index) {
            <div
              class="callout"
              [class.right]="s.side === 'right'"
              [class.empty]="s.value == null"
              [style.top.%]="((s.y - 22) / 460) * 100"
              [style.--c]="s.color"
              [style.animation-delay.ms]="SCAN * 0.4 + i * 90"
            >
              <span class="ico"
                ><svg viewBox="0 0 24 24"><path [attr.d]="s.icon" /></svg
              ></span>
              <span class="txt">
                <span class="lbl">{{ s.short | t }}</span>
                @if (s.value != null) {
                  <b
                    >{{ s.text }}<small>{{ s.unit }}</small></b
                  >
                  @if (s.delta; as d) {
                    <em [class]="d.tone">{{ d.text }}</em>
                  } @else if (s.status) {
                    <em [style.color]="s.status.color">{{ s.status.label }}</em>
                  }
                } @else {
                  <b class="none">—</b>
                }
              </span>
            </div>
          }
        </div>
      }

      <div class="progress" aria-hidden="true">
        <div class="progress-head">
          @if (scanned()) {
            <span class="done">
              <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              {{
                measured()
                  ? ('{n} mesures relevées' | t: { n: measured() })
                  : ('Pesée sans composition corporelle' | t)
              }}
            </span>
          } @else {
            <span>{{ 'Analyse…' | t }}</span>
            <span class="pct">{{ pct() }} %</span>
          }
        </div>
        <div class="bar">
          <span
            class="bar-fill"
            [style.animation-duration.ms]="SCAN"
            [class.run]="run() % 2 === 0"
            [class.run-b]="run() % 2 === 1"
          ></span>
        </div>
      </div>

      @if (chips().length) {
        <div class="chips">
          @for (c of chips(); track c.key; let i = $index) {
            <div
              class="chip"
              [style.--c]="c.color"
              [style.animation-delay.ms]="SCAN * 0.6 + i * 80"
            >
              <span class="chip-label"><i class="dot"></i>{{ c.label | t }}</span>
              <b
                >{{ c.text }}<small>{{ c.unit }}</small></b
              >
              @if (c.delta; as d) {
                <em [class]="d.tone">{{ d.text }}</em>
              }
            </div>
          }
        </div>
      }

      @if (!measured()) {
        <p class="hint">
          {{
            'Seul le poids a été relevé ce jour-là. Collez le relevé complet de votre balance pour voir graisse, muscle, eau…'
              | t
          }}
        </p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      --holo: #ff8a3d;
    }
    .scan {
      position: relative;
      overflow: hidden;
      background:
        radial-gradient(120% 70% at 50% 0%, rgba(255, 138, 61, 0.16), transparent 60%),
        linear-gradient(180deg, #1f1410, var(--surface) 55%);
    }
    .aura {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(60% 40% at 50% 55%, rgba(255, 138, 61, 0.1), transparent 70%);
    }
    header {
      position: relative;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .weight {
      font-family: var(--font-rounded);
      font-size: 40px;
      font-weight: 800;
      line-height: 1.05;
      margin-top: 2px;
    }
    .weight .unit {
      font-size: 18px;
      margin-left: 4px;
      color: var(--text-2);
    }
    .date {
      font-size: 13px;
      color: var(--text-2);
    }
    .date::first-letter {
      text-transform: uppercase;
    }
    .pill {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0;
      padding: 7px 11px;
      border-radius: 14px;
      font-family: var(--font-rounded);
      font-size: 17px;
      font-weight: 800;
      background: rgba(255, 255, 255, 0.06);
      color: var(--text-2);
      animation: pop-in 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) 0.3s both;
      position: relative;
    }
    .pill svg {
      position: absolute;
      left: 9px;
      top: 11px;
      width: 12px;
      height: 12px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .pill:has(svg) {
      padding-left: 26px;
    }
    .pill svg.down {
      rotate: 180deg;
    }
    .pill small {
      font-family: var(--font);
      font-size: 10px;
      font-weight: 600;
      opacity: 0.85;
    }
    .pill.ok {
      color: #7ee2a0;
      background: rgba(48, 209, 88, 0.13);
    }
    .pill.bad {
      color: #ff8a80;
      background: rgba(255, 69, 58, 0.13);
    }

    /* ── Scène ── */
    .stage {
      position: relative;
      width: 100%;
      max-width: 440px;
      margin: 8px auto 0;
      aspect-ratio: 360 / 460;
    }
    .art {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .body {
      animation: materialize 1.1s ease-out both;
    }
    .halo {
      fill: none;
      stroke: var(--holo);
      stroke-width: 5;
      opacity: 0.55;
      animation: breathe 3.6s ease-in-out 1.2s infinite;
    }
    .outline {
      fill: none;
      stroke: #ffc48a;
      stroke-width: 1.3;
      stroke-linejoin: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: trace 1.6s cubic-bezier(0.65, 0, 0.35, 1) forwards;
    }
    .dots {
      opacity: 0;
      animation: dots-in 1.4s ease-out 0.3s forwards;
    }
    .band {
      animation: sweep ${SCAN_MS}ms cubic-bezier(0.45, 0, 0.55, 1) both;
    }
    .band.idle {
      opacity: 0.45;
      animation: sweep 2.6s cubic-bezier(0.45, 0, 0.55, 1) 4.5s infinite;
    }
    .laser {
      stroke: #fff1e0;
      stroke-width: 1.2;
      opacity: 0;
      filter: drop-shadow(0 0 4px #ff8a3d);
      animation: laser ${SCAN_MS}ms cubic-bezier(0.45, 0, 0.55, 1) both;
    }
    .beam {
      animation: fade-in 1.2s ease-out both;
    }
    .floor-ring {
      fill: none;
      stroke: var(--holo);
      stroke-width: 1.2;
      opacity: 0.55;
    }
    .floor-ring.r2 {
      opacity: 0.8;
      stroke-dasharray: 3 5;
      animation: spin-dash 8s linear infinite;
    }
    .floor-pulse {
      fill: none;
      stroke: #ffc48a;
      stroke-width: 1.5;
      transform-box: fill-box;
      transform-origin: center;
      animation: floor-pulse 2.8s ease-out infinite;
    }
    .wire {
      fill: none;
      stroke-width: 1;
      stroke-opacity: 0.75;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: trace 0.6s ease-out both;
    }
    .spot {
      stroke: #1c1c1e;
      stroke-width: 1.2;
      transform-box: fill-box;
      transform-origin: center;
      animation: pop-in 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    }
    .spot-pulse {
      opacity: 0;
      transform-box: fill-box;
      transform-origin: center;
      animation: spot-pulse 2.4s ease-out infinite;
    }

    /* ── Étiquettes ── */
    .callout {
      position: absolute;
      left: 0;
      width: calc(108 / 360 * 100%);
      display: flex;
      align-items: flex-start;
      gap: 6px;
      animation: callout-in 0.6s cubic-bezier(0.34, 1.4, 0.64, 1) both;
    }
    .callout.right {
      left: auto;
      right: 0;
      flex-direction: row-reverse;
      text-align: right;
    }
    .ico {
      flex: none;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      color: var(--c);
      background: color-mix(in srgb, var(--c) 14%, rgba(20, 20, 22, 0.85));
      box-shadow:
        inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent),
        0 0 14px color-mix(in srgb, var(--c) 25%, transparent);
    }
    .ico svg {
      width: 17px;
      height: 17px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .txt {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.15;
    }
    .callout.right .txt {
      align-items: flex-end;
    }
    .lbl {
      font-size: 12px;
      color: var(--text-2);
      white-space: nowrap;
    }
    .txt b {
      font-family: var(--font-rounded);
      font-size: 16px;
      font-weight: 800;
      white-space: nowrap;
    }
    .txt b small,
    .chip b small {
      font-size: 11px;
      font-weight: 600;
      color: var(--text-2);
    }
    .txt b.none {
      color: var(--text-3);
    }
    em {
      font-style: normal;
      font-size: 11px;
      font-weight: 700;
      color: var(--text-2);
      white-space: nowrap;
    }
    em.ok {
      color: #7ee2a0;
    }
    em.bad {
      color: #ff8a80;
    }
    .callout.empty .ico {
      color: var(--text-3);
      background: rgba(255, 255, 255, 0.04);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
    }

    /* ── Progression ── */
    .progress {
      position: relative;
      margin-top: 6px;
    }
    .progress-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13px;
      color: var(--text-2);
      min-height: 20px;
    }
    .pct {
      font-family: var(--font-rounded);
      font-weight: 700;
      color: #ffc48a;
    }
    .done {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--text);
      animation: fade-in 0.4s ease both;
    }
    .done svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: #7ee2a0;
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bar {
      margin-top: 6px;
      height: 6px;
      border-radius: 3px;
      background: var(--surface-3);
      overflow: hidden;
    }
    .bar-fill {
      display: block;
      height: 100%;
      width: 100%;
      border-radius: 3px;
      background: linear-gradient(90deg, #ff6a1f, #ffb066);
      box-shadow: 0 0 10px rgba(255, 138, 61, 0.6);
      transform-origin: left center;
      animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
      animation-fill-mode: both;
    }
    .bar-fill.run {
      animation-name: fill-a;
    }
    .bar-fill.run-b {
      animation-name: fill-b;
    }
    :host(.scanned) .bar-fill {
      background: linear-gradient(90deg, #1f9d55, #30d158);
      box-shadow: 0 0 10px rgba(48, 209, 88, 0.45);
      transition: background 0.4s;
    }

    /* ── Pastilles ── */
    .chips {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 8px;
      margin-top: 14px;
    }
    .chip {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 10px 12px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.05);
      animation: callout-in 0.55s cubic-bezier(0.34, 1.4, 0.64, 1) both;
    }
    .chip-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dot {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--c);
      box-shadow: 0 0 8px var(--c);
    }
    .chip b {
      font-family: var(--font-rounded);
      font-size: 18px;
      font-weight: 800;
    }
    .hint {
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--text-2);
    }

    @keyframes materialize {
      from {
        opacity: 0;
      }
    }
    @keyframes dots-in {
      to {
        opacity: 0.55;
      }
    }
    @keyframes trace {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes sweep {
      from {
        transform: translateY(0);
      }
      to {
        transform: translateY(520px);
      }
    }
    @keyframes laser {
      0% {
        opacity: 0;
        transform: translateY(10px);
      }
      8%,
      90% {
        opacity: 0.9;
      }
      100% {
        opacity: 0;
        transform: translateY(445px);
      }
    }
    @keyframes breathe {
      0%,
      100% {
        opacity: 0.4;
      }
      50% {
        opacity: 0.75;
      }
    }
    @keyframes floor-pulse {
      from {
        opacity: 0.8;
        transform: scale(0.6);
      }
      to {
        opacity: 0;
        transform: scale(1.35);
      }
    }
    @keyframes spin-dash {
      to {
        stroke-dashoffset: -64;
      }
    }
    @keyframes spot-pulse {
      0% {
        opacity: 0.55;
        transform: scale(0.5);
      }
      70%,
      100% {
        opacity: 0;
        transform: scale(2.2);
      }
    }
    @keyframes callout-in {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.9);
      }
    }
    @keyframes pop-in {
      from {
        opacity: 0;
        transform: scale(0.4);
      }
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }
    @keyframes fill-a {
      from {
        transform: scaleX(0);
      }
    }
    @keyframes fill-b {
      from {
        transform: scaleX(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .band,
      .band.idle,
      .laser,
      .floor-pulse,
      .spot-pulse,
      .floor-ring.r2,
      .halo {
        animation: none;
        opacity: 0;
      }
      .halo {
        opacity: 0.5;
      }
    }
  `,
})
export class BodyScan {
  /** Toutes les pesées, dans l'ordre chronologique : sert à trouver les relevés précédents. */
  readonly logs = input.required<WeightLog[]>();
  /** Date de la pesée affichée (yyyy-MM-dd). */
  readonly date = input.required<string>();
  /** Objectif de perte : la baisse du poids et de l'IMC est alors une bonne nouvelle. */
  readonly losing = input(true);

  protected readonly id = `scan${nextId++}`;
  protected readonly body = BODY;
  protected readonly SCAN = SCAN_MS;

  protected readonly scanned = signal(false);
  protected readonly pct = signal(0);
  /** Incrémenté à chaque balayage pour rejouer l'animation de la barre. */
  protected readonly run = signal(0);

  private readonly index = computed(() => {
    const logs = this.logs();
    const i = logs.findIndex((l) => l.date === this.date());
    return i >= 0 ? i : logs.length - 1;
  });
  protected readonly log = computed(() => this.logs()[this.index()]);

  /** Dernière valeur connue d'une mesure avant la pesée affichée. */
  private before(key: CompositionKey | 'weightKg'): number | null {
    const logs = this.logs();
    for (let i = this.index() - 1; i >= 0; i--) {
      const v = logs[i][key];
      if (v != null) return v;
    }
    return null;
  }

  protected readonly longDate = computed(() => fmt(LONG_DATE).format(fromIso(this.log().date)));

  protected readonly weightDelta = computed(() => {
    const prev = this.before('weightKg');
    return prev == null
      ? null
      : measureDelta(this.log().weightKg, prev, 1, ' kg', 'goal', this.losing());
  });

  private measure(key: CompositionKey) {
    const field = COMPOSITION_FIELDS.find((f) => f.key === key)!;
    const value = this.log()[key];
    const before = value == null ? null : this.before(key);
    const unit = unitSuffix(field.unit, tr);
    return {
      key,
      label: field.label,
      color: field.color,
      value,
      text: value == null ? '' : formatMeasure(value, field.decimals),
      unit,
      delta:
        value == null || before == null
          ? null
          : measureDelta(
              value,
              before,
              field.decimals,
              field.unit === '%' ? ' pt' : unit,
              field.better,
              this.losing(),
            ),
    };
  }

  protected readonly spots = computed(() =>
    SPOTS.map((s) => {
      const m = this.measure(s.key);
      const [ax, ay] = s.at;
      // Étiquette → coude horizontal → zone du corps.
      const x0 = s.side === 'left' ? 106 : 254;
      const x1 = s.side === 'left' ? 122 : 238;
      const y = s.y - 6;
      const status = s.key === 'visceralFat' && m.value != null ? visceralStatus(m.value) : null;
      return { ...s, ...m, wire: `${x0},${y} ${x1},${y} ${ax},${ay}`, status };
    }),
  );

  protected readonly chips = computed(() =>
    CHIPS.map((k) => this.measure(k)).filter((c) => c.value != null),
  );

  protected readonly measured = computed(() => {
    const l = this.log();
    return hasComposition(l) ? COMPOSITION_FIELDS.filter((f) => l[f.key] != null).length : 0;
  });

  protected readonly ariaLabel = computed(() => {
    const parts = [...this.spots(), ...this.chips()]
      .filter((s) => s.value != null)
      .map((s) => `${tr(s.label)} ${s.text}${s.unit}`);
    return [tr('Scan corporel'), `${formatMeasure(this.log().weightKg, 1)} kg`, ...parts].join(
      ', ',
    );
  });

  constructor() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer: ReturnType<typeof setInterval> | undefined;
    // Chaque nouvelle pesée relance l'analyse : pourcentage qui monte, puis coche.
    effect(() => {
      this.date();
      untracked(() => {
        clearInterval(timer);
        this.run.update((v) => v + 1);
        if (reduced) {
          this.scanned.set(true);
          return;
        }
        this.scanned.set(false);
        this.pct.set(0);
        const start = performance.now();
        timer = setInterval(() => {
          const t = Math.min(1, (performance.now() - start) / SCAN_MS);
          // Même courbe que le faisceau (ease-in-out).
          this.pct.set(Math.round((t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * 100));
          if (t >= 1) {
            clearInterval(timer);
            this.scanned.set(true);
          }
        }, 50);
      });
    });
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

/** Échelle des balances Huawei / Tanita : 1-9 normal, 10-14 élevé, 15 et plus très élevé. */
function visceralStatus(v: number): { label: string; color: string } {
  return v < 9.5
    ? { label: tr('Normal'), color: '#7ee2a0' }
    : v < 14.5
      ? { label: tr('Élevé'), color: '#ffc46b' }
      : { label: tr('Très élevé'), color: '#ff8a80' };
}
