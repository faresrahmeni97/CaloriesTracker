import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { n0 } from '../../core/util/dates';
import { TPipe, tr } from '../../core/i18n/i18n';
import { CountUp } from '../../shared/count-up';
import { Flame } from '../../shared/flame';
import { inViewOnce } from '../../shared/in-view';

export type KpiIcon =
  | 'cap'
  | 'protein'
  | 'fiber'
  | 'flame'
  | 'steps'
  | 'fork'
  | 'balance'
  | 'down'
  | 'up'
  | 'streak'
  | 'scale'
  | 'drop'
  | 'target';

/** Un point clé de la période : une valeur, et selon le cas un anneau d'objectif, un mini-graphique, une évolution. */
export interface Kpi {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  hint: string;
  color: string;
  icon: KpiIcon;
  decimals?: number;
  signed?: boolean;
  /** Part des jours où l'objectif est tenu (0–1) : dessinée en anneau. */
  ratio?: number | null;
  /** Lecture de l'anneau pour les lecteurs d'écran ; par défaut « n % des jours ». */
  ratioLabel?: string;
  /** Valeurs de la période, une par barre ; goal = ligne d'objectif ; better = sens dans lequel c'est mieux. */
  spark?: { values: (number | null)[]; goal: number | null; better: 'low' | 'high' };
  /** Évolution en % par rapport à la période précédente. */
  delta?: { pct: number; good: boolean; label: string } | null;
}

/** Circonférence de l'anneau (r = 16), reprise telle quelle dans l'animation CSS. */
const RING = 100.53;

/**
 * Carte « point clé » animée : entrée en cascade, halo de sa couleur, reflet qui la balaie une fois,
 * anneau d'objectif qui se trace (et brille à 100 %), barres qui poussent une à une.
 */
@Component({
  selector: 'app-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, Flame, TPipe],
  host: {
    '[style.--accent]': 'kpi().color',
    '[class.done]': 'done()',
    '[class.in-view]': 'inView()',
  },
  template: `
    <section class="card kpi">
      <div class="glow" aria-hidden="true"></div>
      <header>
        <div class="eyebrow">{{ kpi().label }}</div>
        <span class="icon" aria-hidden="true">
          @switch (kpi().icon) {
            @case ('streak') {
              <app-flame [intensity]="flame()" [size]="20" label="" />
            }
            @case ('cap') {
              <svg viewBox="0 0 24 24">
                <path d="M4 16a8 8 0 0 1 16 0" />
                <path d="M12 16l4.5-5" />
                <circle cx="12" cy="16" r="1.4" />
              </svg>
            }
            @case ('protein') {
              <svg viewBox="0 0 24 24">
                <path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11" />
              </svg>
            }
            @case ('fiber') {
              <svg viewBox="0 0 24 24">
                <path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z" />
                <path d="M5 19l8.5-8.5" />
              </svg>
            }
            @case ('flame') {
              <svg viewBox="0 0 24 24">
                <path
                  d="M12 3c3 4 5.5 6 5.5 10a5.5 5.5 0 0 1-11 0c0-2.2 1-3.9 2.6-5.4 0 2 1 3.2 2.2 3.2-1-3-.4-5.6.7-7.8Z"
                />
              </svg>
            }
            @case ('steps') {
              <svg viewBox="0 0 24 24">
                <ellipse cx="8.5" cy="7.5" rx="2.6" ry="3.8" />
                <ellipse cx="8.5" cy="14.3" rx="2" ry="1.7" />
                <ellipse cx="15.5" cy="10.5" rx="2.6" ry="3.8" />
                <ellipse cx="15.5" cy="17.3" rx="2" ry="1.7" />
              </svg>
            }
            @case ('fork') {
              <svg viewBox="0 0 24 24">
                <path
                  d="M7 3v7M5 3v5a2 2 0 0 0 4 0V3M7 10v11M17 3c-2.2 1.2-3 3.6-3 6.5 0 2 1 3.5 3 3.5v8"
                />
              </svg>
            }
            @case ('balance') {
              <svg viewBox="0 0 24 24">
                <path
                  d="M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0L5 8M19 8l-2.5 6a3 3 0 0 0 5 0L19 8"
                />
              </svg>
            }
            @case ('down') {
              <svg viewBox="0 0 24 24">
                <path d="M3 7l7 7 4-4 7 7" />
                <path d="M21 12v5h-5" />
              </svg>
            }
            @case ('up') {
              <svg viewBox="0 0 24 24">
                <path d="M3 17l7-7 4 4 7-7" />
                <path d="M21 12V7h-5" />
              </svg>
            }
            @case ('scale') {
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                <path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z" />
              </svg>
            }
            @case ('drop') {
              <svg viewBox="0 0 24 24">
                <path
                  d="M12 3.5c3.4 4.2 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.4-6 5.8-10.2Z"
                />
              </svg>
            }
            @case ('target') {
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8.5" />
                <circle cx="12" cy="12" r="4.5" />
                <circle cx="12" cy="12" r="0.8" />
              </svg>
            }
          }
        </span>
      </header>

      <div class="body">
        <div class="main">
          <div class="value-lg">
            <app-count-up
              [value]="inView() ? kpi().value : 0"
              [decimals]="kpi().decimals ?? 0"
              [signed]="kpi().signed ?? false"
            />
            <span class="unit">{{ kpi().unit }}</span>
          </div>
          @if (kpi().delta; as d) {
            <span
              class="delta"
              [class.good]="d.good"
              [class.bad]="!d.good"
              [attr.aria-label]="deltaLabel()"
            >
              <span aria-hidden="true">{{ d.pct > 0 ? '▲' : d.pct < 0 ? '▼' : '=' }}</span>
              {{ deltaText() }}
              <span class="vs">{{ d.label }}</span>
            </span>
          }
        </div>

        @if (kpi().ratio != null) {
          <svg
            class="ring"
            viewBox="0 0 40 40"
            role="img"
            [attr.aria-label]="kpi().ratioLabel ?? ('{n} % des jours' | t: { n: pct() })"
          >
            <circle cx="20" cy="20" r="16" class="track" />
            <circle
              cx="20"
              cy="20"
              r="16"
              class="progress"
              [attr.stroke-dasharray]="ring"
              [style.stroke-dashoffset]="ring * (1 - (kpi().ratio ?? 0))"
              transform="rotate(-90 20 20)"
            />
            @if (done()) {
              <path d="M14 20.5l4 4 8-8.5" class="check" />
            } @else {
              <text x="20" y="20.5" text-anchor="middle" dominant-baseline="central">
                {{ pct() }}
              </text>
            }
          </svg>
          @if (done()) {
            @for (s of sparkles; track $index) {
              <i
                class="sparkle"
                [style.top.px]="s[0]"
                [style.right.px]="s[1]"
                [style.animation-delay.s]="s[2]"
                aria-hidden="true"
              ></i>
            }
          }
        }
      </div>

      @if (bars(); as b) {
        <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
          @for (bar of b.bars; track $index) {
            <rect
              [attr.x]="bar.x"
              [attr.y]="30 - bar.h"
              [attr.width]="b.width"
              [attr.height]="bar.h"
              rx="1"
              [class.met]="bar.met"
              [class.empty]="bar.empty"
              [style.animation-delay.ms]="200 + $index * b.step"
            />
          }
          @if (b.goalY != null) {
            <line x1="0" x2="100" [attr.y1]="b.goalY" [attr.y2]="b.goalY" class="goal" />
          }
        </svg>
      }

      <div class="muted small">{{ kpi().hint }}</div>
    </section>
  `,
  styles: `
    /* Tout attend que la carte arrive à l'écran : elle est sous le graphique, on la découvre en faisant défiler. */
    :host(:not(.in-view)),
    :host(:not(.in-view)) * {
      animation-play-state: paused !important;
    }
    :host {
      display: block;
      animation: kpi-in 0.65s var(--spring) both;
      animation-delay: calc(var(--i, 0) * 50ms);
    }
    .kpi {
      position: relative;
      overflow: hidden;
      height: 100%;
      box-sizing: border-box;
      transition: transform 0.3s var(--spring);
    }
    .kpi:active {
      transform: scale(0.97);
    }
    /* Halo de la couleur du point clé, dans le coin de l'icône. */
    .glow {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(
        circle at 100% 0%,
        color-mix(in srgb, var(--accent) 24%, transparent),
        transparent 62%
      );
      opacity: 0.8;
    }
    :host(.done) .glow {
      opacity: 1;
      animation: glow-pulse 2.6s ease-in-out 1.4s infinite alternate;
    }
    /* Un reflet balaie la carte une fois, à son arrivée. */
    .kpi::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      width: 45%;
      left: -60%;
      pointer-events: none;
      background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.07), transparent);
      animation: sheen 1.1s ease-out both;
      animation-delay: calc(0.35s + var(--i, 0) * 50ms);
    }
    header {
      position: relative;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .icon {
      flex: none;
      width: 30px;
      height: 30px;
      margin: -4px -4px 0 0;
      border-radius: 9px;
      display: grid;
      place-items: center;
      color: var(--accent);
      background: color-mix(in srgb, var(--accent) 16%, transparent);
      animation: icon-pop 0.7s var(--spring) both;
      animation-delay: calc(0.15s + var(--i, 0) * 50ms);
    }
    .icon svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .body {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .main {
      min-width: 0;
    }
    .value-lg {
      white-space: nowrap;
    }
    .delta {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
      animation: fade-up 0.5s var(--spring) both;
      animation-delay: calc(0.6s + var(--i, 0) * 50ms);
    }
    .delta.good {
      color: #7ee2a0;
      background: rgba(48, 209, 88, 0.15);
    }
    .delta.bad {
      color: #ff8a80;
      background: rgba(255, 69, 58, 0.15);
    }
    .delta .vs {
      font-weight: 500;
      opacity: 0.75;
    }
    .ring {
      flex: none;
      width: 46px;
      height: 46px;
      overflow: visible;
    }
    .ring circle {
      fill: none;
      stroke-width: 4.5;
    }
    .ring .track {
      stroke: color-mix(in srgb, var(--accent) 20%, transparent);
    }
    .ring .progress {
      stroke: var(--accent);
      stroke-linecap: round;
      animation: ring-draw 1.2s var(--spring) both;
      animation-delay: calc(0.25s + var(--i, 0) * 50ms);
      transition: stroke-dashoffset 0.8s var(--spring);
    }
    :host(.done) .ring .progress {
      filter: drop-shadow(0 0 4px var(--accent));
    }
    .ring text {
      font-family: var(--font-rounded);
      font-size: 11px;
      font-weight: 800;
      fill: var(--text);
    }
    .ring .check {
      fill: none;
      stroke: var(--accent);
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 20;
      animation: check-draw 0.5s ease-out both;
      animation-delay: calc(1.2s + var(--i, 0) * 50ms);
    }
    .sparkle {
      position: absolute;
      width: 8px;
      height: 8px;
      background: #fff;
      clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
      animation: twinkle 2.4s ease-in-out infinite;
      opacity: 0;
    }
    .spark {
      display: block;
      width: 100%;
      height: 30px;
      margin-top: 10px;
      overflow: visible;
    }
    .spark rect {
      fill: var(--accent);
      opacity: 0.4;
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: bar-grow 0.6s var(--spring) both;
    }
    .spark rect.met {
      opacity: 1;
    }
    .spark rect.empty {
      fill: var(--surface-3, #3a3a3c);
      opacity: 0.6;
    }
    .spark .goal {
      stroke: var(--text);
      stroke-width: 1;
      stroke-dasharray: 3 3;
      opacity: 0.45;
      vector-effect: non-scaling-stroke;
    }
    .small {
      position: relative;
      font-size: 13px;
      margin-top: 6px;
    }
    @keyframes kpi-in {
      from {
        opacity: 0;
        transform: translateY(16px) scale(0.96);
      }
    }
    @keyframes sheen {
      from {
        left: -60%;
      }
      to {
        left: 120%;
      }
    }
    @keyframes icon-pop {
      from {
        opacity: 0;
        transform: scale(0.4) rotate(-20deg);
      }
    }
    @keyframes ring-draw {
      from {
        stroke-dashoffset: 100.53;
      }
    }
    @keyframes check-draw {
      from {
        stroke-dashoffset: 20;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes bar-grow {
      from {
        transform: scaleY(0);
      }
    }
    @keyframes fade-up {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
    }
    @keyframes glow-pulse {
      from {
        opacity: 0.75;
      }
      to {
        opacity: 1;
      }
    }
    @keyframes twinkle {
      0%,
      55%,
      100% {
        opacity: 0;
        transform: scale(0) rotate(0deg);
      }
      75% {
        opacity: 1;
        transform: scale(1) rotate(45deg);
      }
    }
  `,
})
export class KpiCard {
  readonly kpi = input.required<Kpi>();

  protected readonly ring = RING;
  protected readonly inView = inViewOnce();
  protected readonly sparkles: [number, number, number][] = [
    [38, 12, 0],
    [62, 54, 0.8],
    [44, 66, 1.6],
  ];

  protected readonly pct = computed(() => Math.round((this.kpi().ratio ?? 0) * 100));
  /** Objectif tenu tous les jours de la période. */
  protected readonly done = computed(
    () => (this.kpi().ratio ?? 0) >= 1 && (this.kpi().value ?? 0) > 0,
  );
  /** La flamme de la série grandit avec elle : pleine à trois semaines. */
  protected readonly flame = computed(() => Math.min(3, (this.kpi().value ?? 0) / 7));

  protected readonly deltaText = computed(() => {
    const d = this.kpi().delta;
    return d ? tr('{n} %', { n: n0(Math.abs(d.pct)) }) : '';
  });
  protected readonly deltaLabel = computed(() => {
    const d = this.kpi().delta;
    if (!d) return null;
    const dir = d.pct > 0 ? 'en hausse' : d.pct < 0 ? 'en baisse' : 'stable';
    return tr(`${dir} de {n} % {vs}`, { n: n0(Math.abs(d.pct)), vs: d.label });
  });

  /** Barres de la période, mises à l'échelle avec la ligne d'objectif. */
  protected readonly bars = computed(() => {
    const spark = this.kpi().spark;
    if (!spark || spark.values.length < 2) return null;
    const max = Math.max(spark.goal ?? 0, ...spark.values.map((v) => v ?? 0)) * 1.1 || 1;
    const n = spark.values.length;
    const gap = n > 20 ? 0.8 : 2;
    const width = (100 - gap * (n - 1)) / n;
    return {
      width,
      // Toutes les barres arrivent en moins d'une seconde, quelle que soit la période.
      step: Math.min(45, 700 / n),
      goalY: spark.goal ? 30 - (spark.goal / max) * 30 : null,
      bars: spark.values.map((v, i) => {
        const empty = v == null || v === 0;
        const met =
          !empty &&
          spark.goal != null &&
          (spark.better === 'low' ? v! <= spark.goal : v! >= spark.goal);
        return {
          x: i * (width + gap),
          h: empty ? 1.5 : Math.max(1.5, (v! / max) * 30),
          met,
          empty,
        };
      }),
    };
  });
}
