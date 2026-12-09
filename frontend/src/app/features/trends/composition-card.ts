import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { WeightLog } from '../../core/api/models';
import { TPipe, tr } from '../../core/i18n/i18n';
import { fmt, fromIso } from '../../core/util/dates';
import { CountUp } from '../../shared/count-up';
import { inViewOnce } from '../../shared/in-view';
import { LineChart, LinePoint } from '../../shared/line-chart';
import {
  COMPOSITION_FIELDS,
  CompositionField,
  CompositionKey,
  DeltaTone,
  fatMassKg,
  formatMeasure,
  hasComposition,
  measureDelta,
  unitSuffix,
} from './body-composition';

const SHORT_DATE = { day: 'numeric', month: 'short' } as const;
const LONG_DATE = { day: 'numeric', month: 'long', year: 'numeric' } as const;

/** Anneau : rayon, circonférence et écart entre deux segments (en unités SVG). */
const R = 64;
const CIRC = 2 * Math.PI * R;
const GAP = 5;

/** Décomposition de Huawei Health : poids ≈ eau + protéines + graisse + minéraux osseux (en kg). */
const MASSES = [
  { key: 'water', label: 'Eau', color: '#64d2ff' },
  { key: 'protein', label: 'Protéines', color: '#ffd60a' },
  { key: 'fat', label: 'Graisse', color: '#ff6482' },
  { key: 'bone', label: 'Os', color: '#e5e5ea' },
] as const;
type MassKey = (typeof MASSES)[number]['key'];

interface Zone {
  to: number;
  color: string;
  label: string;
}

interface Gauge {
  key: string;
  label: string;
  value: number;
  decimals: number;
  min: number;
  max: number;
  zones: Zone[];
}

const BMI_ZONES: Zone[] = [
  { to: 18.5, color: '#64a8ff', label: 'Insuffisant' },
  { to: 25, color: '#30d158', label: 'Normal' },
  { to: 30, color: '#ff9f0a', label: 'Surpoids' },
  { to: 40, color: '#ff453a', label: 'Obésité' },
];

/** Échelle des balances Huawei / Tanita : 1-9 normal, 10-14 élevé, 15 et plus très élevé. */
const VISCERAL_ZONES: Zone[] = [
  { to: 9.5, color: '#30d158', label: 'Normal' },
  { to: 14.5, color: '#ff9f0a', label: 'Élevé' },
  { to: 30, color: '#ff453a', label: 'Très élevé' },
];

type Mode = 'previous' | 'period';

interface Tile {
  field: CompositionField;
  value: number;
  unit: string;
  delta: { text: string; tone: DeltaTone; up: boolean } | null;
  spark: { line: string; area: string; end: { x: number; y: number } } | null;
}

/**
 * Composition corporelle sur la période : anneau eau / protéines / graisse / os, verdict (recomposition…),
 * jauges IMC et graisse viscérale, une tuile par mesure avec sa courbe, et le détail de la mesure choisie.
 */
@Component({
  selector: 'app-composition-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUp, LineChart, TPipe],
  host: { '[class.in-view]': 'inView()' },
  template: `
    @if (latest(); as last) {
      <section class="card">
        <!-- ── Anneau de composition ── -->
        <div class="hero">
          <div class="ring-wrap">
            <svg viewBox="0 0 160 160" class="ring" role="img" [attr.aria-label]="ringLabel()">
              <circle cx="80" cy="80" [attr.r]="R" class="ring-track" />
              <g class="ring-spin">
                @for (s of ring(); track s.key; let i = $index) {
                  <circle
                    cx="80"
                    cy="80"
                    [attr.r]="R"
                    class="seg"
                    [attr.stroke]="s.color"
                    [style.stroke-dasharray]="inView() ? s.len + ' ' + CIRC : '0 ' + CIRC"
                    [style.stroke-dashoffset]="-s.start"
                    [style.transition-delay.ms]="250 + i * 220"
                  />
                }
              </g>
            </svg>
            <div class="ring-center">
              <span class="ring-value"
                ><app-count-up
                  [value]="inView() ? last.weightKg : 0"
                  [decimals]="1"
                  [duration]="1400"
              /></span>
              <span class="muted">kg</span>
            </div>
            <span class="halo" aria-hidden="true"></span>
          </div>

          <ul class="legend">
            @for (m of masses(); track m.key; let i = $index) {
              <li [style.animation-delay.ms]="500 + i * 120">
                <i class="dot" [style.background]="m.color"></i>
                <span class="legend-label">{{ m.label | t }}</span>
                <b>{{ m.kg }}<small> kg</small></b>
                <span class="share"
                  ><span
                    class="share-fill"
                    [style.background]="m.color"
                    [style.width.%]="inView() ? m.pct : 0"
                    [style.transition-delay.ms]="600 + i * 120"
                  ></span
                ></span>
                @if (m.delta) {
                  <em class="mini-delta" [class]="'mini-delta ' + m.delta.tone">{{
                    m.delta.text
                  }}</em>
                }
              </li>
            }
            @if (!masses().length) {
              <li class="legend-empty muted">
                {{ 'La répartition apparaît avec la masse grasse, l’eau et les protéines.' | t }}
              </li>
            }
          </ul>
        </div>

        <!-- ── Verdict ── -->
        @if (verdict(); as v) {
          <div class="verdict" [class]="'verdict ' + v.kind" role="status">
            <span class="verdict-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path [attr.d]="v.icon" /></svg>
            </span>
            <div>
              <b>{{ v.title }}</b>
              <span>{{ v.text }}</span>
            </div>
            @if (v.kind === 'recomp') {
              @for (s of sparkles; track $index) {
                <i
                  class="sparkle"
                  [style.left.%]="s[0]"
                  [style.top.%]="s[1]"
                  [style.animation-delay.s]="s[2]"
                  aria-hidden="true"
                ></i>
              }
            }
          </div>
        }

        <!-- ── Jauges ── -->
        @if (gauges().length) {
          <div class="gauges">
            @for (g of gauges(); track g.key; let i = $index) {
              <figure class="gauge" [style.--i]="i">
                <svg
                  viewBox="0 0 120 70"
                  role="img"
                  [attr.aria-label]="g.label + ' ' + g.valueText + ', ' + g.zoneLabel"
                >
                  @for (z of g.arcs; track $index) {
                    <path
                      [attr.d]="z.d"
                      [attr.stroke]="z.color"
                      class="gauge-arc"
                      [class.dim]="!z.active"
                    />
                  }
                  <g
                    class="needle"
                    [style.transform]="'rotate(' + (inView() ? g.angle : 0) + 'deg)'"
                    [style.transition-delay.ms]="700 + i * 200"
                  >
                    <line x1="60" y1="62" x2="18" y2="62" />
                  </g>
                  <circle cx="60" cy="62" r="4.5" class="hub" />
                </svg>
                <figcaption>
                  <span class="muted">{{ g.label }}</span>
                  <b>{{ g.valueText }}</b>
                  <span class="zone" [style.color]="g.zoneColor">{{ g.zoneLabel }}</span>
                </figcaption>
              </figure>
            }
          </div>
        }

        <!-- ── Tuiles ── -->
        <div class="tiles-head">
          <span class="eyebrow">{{ 'Mesures' | t }}</span>
          <div class="mode" role="radiogroup" [attr.aria-label]="'Comparer' | t">
            <span class="mode-pill" [class.right]="mode() === 'period'" aria-hidden="true"></span>
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="mode() === 'previous'"
              [class.on]="mode() === 'previous'"
              (click)="mode.set('previous')"
            >
              {{ 'vs relevé précédent' | t }}
            </button>
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="mode() === 'period'"
              [class.on]="mode() === 'period'"
              (click)="mode.set('period')"
            >
              {{ periodLabel() | t }}
            </button>
          </div>
        </div>
        @if (reference(); as ref) {
          <p class="ref muted">
            {{ 'Comparé au relevé du {date}' | t: { date: shortDate(ref.date) } }}
          </p>
        } @else {
          <p class="ref muted">
            {{ 'Pas encore de relevé à comparer : la prochaine pesée montrera l’évolution.' | t }}
          </p>
        }

        <div class="tiles">
          @for (t of tiles(); track t.field.key; let i = $index) {
            <button
              type="button"
              class="tile"
              [class.selected]="t.field.key === selectedKey()"
              [style.--c]="t.field.color"
              [style.animation-delay.ms]="300 + i * 60"
              [attr.aria-pressed]="t.field.key === selectedKey()"
              (click)="select(t.field.key)"
            >
              <span class="tile-label"
                ><i class="dot" [style.background]="t.field.color"></i>{{ t.field.label | t }}</span
              >
              <span class="tile-value">
                <app-count-up
                  [value]="inView() ? t.value : 0"
                  [decimals]="t.field.decimals"
                  [duration]="1100"
                /><small>{{ t.unit }}</small>
              </span>
              @if (t.delta) {
                <span class="badge" [class]="'badge ' + t.delta.tone">
                  @if (t.delta.text !== '=') {
                    <svg viewBox="0 0 12 12" [class.down]="!t.delta.up" aria-hidden="true">
                      <path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" />
                    </svg>
                  }
                  {{ t.delta.text }}
                </span>
              } @else {
                <span class="badge none">—</span>
              }
              @if (t.spark; as s) {
                <svg
                  class="spark"
                  viewBox="0 0 100 34"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient [attr.id]="'g-' + t.field.key" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" [attr.stop-color]="t.field.color" stop-opacity="0.35" />
                      <stop offset="1" [attr.stop-color]="t.field.color" stop-opacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    [attr.d]="s.area"
                    [attr.fill]="'url(#g-' + t.field.key + ')'"
                    class="spark-area"
                    [style.animation-delay.ms]="700 + i * 60"
                  />
                  <path
                    [attr.d]="s.line"
                    [attr.stroke]="t.field.color"
                    pathLength="1"
                    class="spark-line"
                    [style.animation-delay.ms]="400 + i * 60"
                  />
                </svg>
                <span
                  class="spark-end"
                  [style.left.%]="s.end.x"
                  [style.bottom.px]="34 - s.end.y"
                  [style.animation-delay.ms]="1300 + i * 60"
                  aria-hidden="true"
                ></span>
              }
            </button>
          }
        </div>

        <!-- ── Détail de la mesure choisie ── -->
        @if (detail(); as d) {
          @for (k of [d.field.key]; track k) {
            <div class="detail" [style.--c]="d.field.color">
              <div class="detail-head">
                <b><i class="dot" [style.background]="d.field.color"></i>{{ d.field.label | t }}</b>
                <span class="muted">{{ '{n} relevés' | t: { n: d.count } }}</span>
              </div>
              @if (d.count > 1) {
                <app-line-chart
                  [points]="d.points"
                  [color]="d.field.color"
                  [unit]="d.unit.trim()"
                  [decimals]="d.field.decimals"
                  [label]="d.field.label | t"
                />
              }
              <div class="stats">
                <div>
                  <span class="muted">{{ 'Plus bas' | t }}</span
                  ><b>{{ d.min }}</b>
                </div>
                <div>
                  <span class="muted">{{ 'Moyenne' | t }}</span
                  ><b>{{ d.avg }}</b>
                </div>
                <div>
                  <span class="muted">{{ 'Plus haut' | t }}</span
                  ><b>{{ d.max }}</b>
                </div>
              </div>
            </div>
          }
        }

        @if (canWrite()) {
          <button type="button" class="btn secondary add" (click)="add.emit()">
            {{ 'Saisir une pesée' | t }}
          </button>
        }
      </section>
    } @else {
      <!-- ── Aucun relevé de balance ── -->
      <section class="card empty">
        <div class="scale" aria-hidden="true">
          <svg viewBox="0 0 96 96">
            <rect x="10" y="22" width="76" height="62" rx="18" class="scale-body" />
            <rect x="28" y="32" width="40" height="18" rx="6" class="scale-screen" />
            <circle cx="34" cy="68" r="4" class="scale-pad" />
            <circle cx="62" cy="68" r="4" class="scale-pad" />
          </svg>
          <span class="digits">{{ ticker() }}</span>
        </div>
        <b>{{ 'Suivez votre composition corporelle' | t }}</b>
        <p class="muted">
          {{
            'Masse grasse, muscle, eau, graisse viscérale… Collez le relevé de votre balance ou envoyez sa capture d’écran à Claude.'
              | t
          }}
        </p>
        @if (canWrite()) {
          <button type="button" class="btn secondary add" (click)="add.emit()">
            {{ 'Saisir une pesée' | t }}
          </button>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host(:not(.in-view)) *,
    :host(:not(.in-view)) {
      animation-play-state: paused !important;
    }
    .muted {
      color: var(--text-2);
    }
    .dot {
      display: inline-block;
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }

    /* ── Anneau ── */
    .hero {
      display: grid;
      grid-template-columns: 150px 1fr;
      align-items: center;
      gap: 18px;
    }
    @media (max-width: 430px) {
      .hero {
        grid-template-columns: 1fr;
        justify-items: center;
      }
    }
    .ring-wrap {
      position: relative;
      width: 150px;
      height: 150px;
    }
    .ring {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .ring-track {
      fill: none;
      stroke: var(--surface-2);
      stroke-width: 14;
    }
    .ring-spin {
      transform-origin: 80px 80px;
      transform: rotate(-250deg) scale(0.86);
      transition: transform 1.6s cubic-bezier(0.34, 1.4, 0.64, 1) 0.1s;
    }
    :host(.in-view) .ring-spin {
      transform: rotate(-90deg) scale(1);
    }
    .seg {
      fill: none;
      stroke-width: 14;
      stroke-linecap: round;
      transition: stroke-dasharray 0.9s var(--spring);
      filter: drop-shadow(0 0 6px rgba(0, 0, 0, 0.35));
    }
    .ring-center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      line-height: 1.05;
    }
    .ring-value {
      font-family: var(--font-rounded);
      font-size: 30px;
      font-weight: 800;
    }
    .halo {
      position: absolute;
      inset: 18px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(100, 210, 255, 0.22), transparent 70%);
      opacity: 0;
      animation: halo 3.2s ease-in-out 1.6s infinite;
      pointer-events: none;
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
      min-width: 0;
      width: 100%;
    }
    .legend li {
      display: grid;
      grid-template-columns: auto 1fr auto auto;
      grid-template-rows: auto auto;
      align-items: center;
      column-gap: 8px;
      row-gap: 4px;
      font-size: 14px;
      animation: slide-in 0.55s var(--spring) both;
    }
    .legend b {
      font-family: var(--font-rounded);
      font-size: 16px;
      white-space: nowrap;
    }
    .legend small {
      font-size: 11px;
      color: var(--text-2);
      font-weight: 600;
    }
    .share {
      grid-column: 2 / 5;
      grid-row: 2;
      height: 4px;
      border-radius: 2px;
      background: var(--surface-2);
      overflow: hidden;
    }
    .share-fill {
      display: block;
      height: 100%;
      border-radius: 2px;
      transition: width 1.1s var(--spring);
    }
    .mini-delta {
      font-style: normal;
      font-size: 11px;
      font-weight: 700;
      color: var(--text-2);
      min-width: 52px;
      text-align: right;
    }
    .legend-empty {
      display: block !important;
      font-size: 13px;
    }

    /* ── Verdict ── */
    .verdict {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 18px;
      padding: 12px 14px;
      border-radius: 16px;
      overflow: hidden;
      background: var(--surface-2);
      animation: pop-in 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) 1.2s both;
    }
    .verdict div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      position: relative;
      z-index: 1;
    }
    .verdict b {
      font-size: 16px;
    }
    .verdict span {
      font-size: 13px;
      color: var(--text-2);
    }
    .verdict-icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      border-radius: 12px;
      position: relative;
      z-index: 1;
      background: rgba(255, 255, 255, 0.08);
    }
    .verdict-icon svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .verdict.recomp {
      background: linear-gradient(110deg, rgba(48, 209, 88, 0.2), rgba(255, 214, 10, 0.16));
    }
    .verdict.recomp .verdict-icon {
      color: #3a2a00;
      background: linear-gradient(135deg, #fff1b8, #e0a526);
      animation: bob 2.4s ease-in-out 2s infinite;
    }
    .verdict.recomp::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        100deg,
        transparent 30%,
        rgba(255, 241, 184, 0.28) 50%,
        transparent 70%
      );
      transform: translateX(-120%);
      animation: shimmer 3.6s ease-in-out 1.9s infinite;
    }
    .verdict.down {
      background: linear-gradient(110deg, rgba(48, 209, 88, 0.18), rgba(48, 209, 88, 0.04));
    }
    .verdict.down .verdict-icon,
    .verdict.first .verdict-icon {
      color: #7ee2a0;
    }
    .verdict.up {
      background: linear-gradient(110deg, rgba(255, 159, 10, 0.18), rgba(255, 159, 10, 0.04));
    }
    .verdict.up .verdict-icon {
      color: #ffc46b;
    }
    .verdict.stable .verdict-icon {
      color: #64d2ff;
    }
    .verdict.first {
      background: linear-gradient(110deg, rgba(100, 210, 255, 0.16), rgba(191, 90, 242, 0.12));
    }
    .sparkle {
      position: absolute;
      width: 6px;
      height: 6px;
      background: #fff1b8;
      clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
      opacity: 0;
      animation: twinkle 2.2s ease-in-out infinite;
    }

    /* ── Jauges ── */
    .gauges {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .gauge {
      margin: 0;
      padding: 10px 12px 12px;
      border-radius: 16px;
      background: var(--surface-2);
      display: flex;
      flex-direction: column;
      align-items: center;
      animation: fade-up 0.5s var(--spring) both;
      animation-delay: calc(0.6s + var(--i) * 0.12s);
    }
    .gauge svg {
      width: 100%;
      max-width: 150px;
      overflow: visible;
    }
    .gauge-arc {
      fill: none;
      stroke-width: 8;
      stroke-linecap: round;
      transition: opacity 0.4s;
    }
    .gauge-arc.dim {
      opacity: 0.28;
    }
    .needle {
      transform-origin: 60px 62px;
      transition: transform 1.6s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .needle line {
      stroke: var(--text);
      stroke-width: 3;
      stroke-linecap: round;
    }
    .hub {
      fill: var(--text);
      stroke: var(--surface-2);
      stroke-width: 2.5;
    }
    figcaption {
      display: flex;
      flex-direction: column;
      align-items: center;
      line-height: 1.2;
      margin-top: 2px;
    }
    figcaption .muted {
      font-size: 11px;
    }
    figcaption b {
      font-family: var(--font-rounded);
      font-size: 20px;
    }
    .zone {
      font-size: 12px;
      font-weight: 700;
    }

    /* ── Tuiles ── */
    .tiles-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 20px;
      flex-wrap: wrap;
    }
    .mode {
      position: relative;
      display: grid;
      grid-template-columns: 1fr 1fr;
      padding: 2px;
      border-radius: 10px;
      background: var(--surface-2);
    }
    .mode button {
      position: relative;
      z-index: 1;
      border: 0;
      background: none;
      color: var(--text-2);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      padding: 6px 10px;
      cursor: pointer;
      transition: color 0.25s;
      white-space: nowrap;
    }
    .mode button.on {
      color: var(--text);
    }
    .mode-pill {
      position: absolute;
      top: 2px;
      bottom: 2px;
      left: 2px;
      width: calc(50% - 2px);
      border-radius: 8px;
      background: var(--surface-3);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
      transition: transform 0.45s cubic-bezier(0.34, 1.4, 0.64, 1);
    }
    .mode-pill.right {
      transform: translateX(100%);
    }
    .ref {
      font-size: 12px;
      margin: 6px 2px 10px;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 8px;
    }
    .tile {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      padding: 10px 10px 40px;
      border-radius: 14px;
      border: 1.5px solid transparent;
      background: var(--surface-2);
      color: var(--text);
      font: inherit;
      text-align: left;
      cursor: pointer;
      overflow: hidden;
      animation: tile-in 0.55s cubic-bezier(0.34, 1.4, 0.64, 1) both;
      transition:
        transform 0.25s var(--spring),
        border-color 0.3s,
        box-shadow 0.3s;
    }
    .tile:hover {
      transform: translateY(-2px);
    }
    .tile:active {
      transform: scale(0.97);
    }
    .tile.selected {
      border-color: var(--c);
      box-shadow:
        0 0 0 4px color-mix(in srgb, var(--c) 18%, transparent),
        0 8px 24px color-mix(in srgb, var(--c) 22%, transparent);
    }
    .tile-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-2);
      max-width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .tile-value {
      font-family: var(--font-rounded);
      font-size: 22px;
      font-weight: 800;
      white-space: nowrap;
    }
    .tile-value small {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-2);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      color: var(--text-2);
      background: rgba(255, 255, 255, 0.06);
      animation: pop-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
      animation-delay: 1s;
    }
    .badge.ok {
      color: #7ee2a0;
      background: rgba(48, 209, 88, 0.14);
    }
    .badge.bad {
      color: #ff8a80;
      background: rgba(255, 69, 58, 0.14);
    }
    .badge svg {
      width: 10px;
      height: 10px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      animation: arrow-in 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 1.15s both;
    }
    .badge svg.down {
      rotate: 180deg;
    }
    .spark {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      height: 34px;
      overflow: visible;
    }
    .spark-line {
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: draw 1.1s var(--spring) both;
    }
    .spark-area {
      opacity: 0;
      animation: fade 0.8s ease both;
    }
    .spark-end {
      position: absolute;
      width: 7px;
      height: 7px;
      margin: 0 0 -3.5px -3.5px;
      border-radius: 50%;
      background: var(--c);
      box-shadow: 0 0 0 0 var(--c);
      animation:
        pop-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both,
        pulse 2.4s ease-out infinite;
    }

    /* ── Détail ── */
    .detail {
      margin-top: 12px;
      padding: 12px;
      border-radius: 16px;
      background: linear-gradient(
        180deg,
        color-mix(in srgb, var(--c) 10%, var(--surface-2)),
        var(--surface-2)
      );
      animation: unfold 0.55s var(--spring) both;
      transform-origin: top center;
    }
    .detail-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .detail-head b {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 15px;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 8px;
    }
    .stats div {
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: 11px;
    }
    .stats b {
      font-family: var(--font-rounded);
      font-size: 16px;
    }
    .add {
      margin-top: 14px;
      font-size: 15px;
      padding: 10px 14px;
    }

    /* ── Vide ── */
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
    }
    .empty p {
      margin: 0;
      font-size: 14px;
      max-width: 420px;
    }
    .empty .add {
      width: auto;
    }
    .scale {
      position: relative;
      width: 96px;
      height: 96px;
      animation: hop 2.6s cubic-bezier(0.34, 1.4, 0.64, 1) infinite;
    }
    .scale svg {
      width: 100%;
      height: 100%;
    }
    .scale-body {
      fill: var(--surface-2);
      stroke: var(--surface-3);
      stroke-width: 2;
    }
    .scale-screen {
      fill: #0b2a33;
    }
    .scale-pad {
      fill: var(--surface-3);
    }
    .digits {
      position: absolute;
      top: 32px;
      left: 28px;
      width: 40px;
      height: 18px;
      display: grid;
      place-items: center;
      font-family: var(--font-rounded);
      font-size: 11px;
      font-weight: 800;
      color: #64d2ff;
      text-shadow: 0 0 6px rgba(100, 210, 255, 0.8);
    }

    @keyframes draw {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes fade {
      to {
        opacity: 1;
      }
    }
    @keyframes fade-up {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
    }
    @keyframes slide-in {
      from {
        opacity: 0;
        transform: translateX(14px);
      }
    }
    @keyframes tile-in {
      from {
        opacity: 0;
        transform: translateY(14px) scale(0.94);
      }
    }
    @keyframes pop-in {
      from {
        opacity: 0;
        transform: scale(0.6);
      }
    }
    @keyframes arrow-in {
      from {
        opacity: 0;
        translate: 0 4px;
      }
    }
    @keyframes unfold {
      from {
        opacity: 0;
        transform: translateY(-6px) scaleY(0.92);
      }
    }
    @keyframes pulse {
      0% {
        box-shadow: 0 0 0 0 color-mix(in srgb, var(--c) 60%, transparent);
      }
      70%,
      100% {
        box-shadow: 0 0 0 8px transparent;
      }
    }
    @keyframes halo {
      0%,
      100% {
        opacity: 0;
        transform: scale(0.9);
      }
      50% {
        opacity: 1;
        transform: scale(1.05);
      }
    }
    @keyframes shimmer {
      0% {
        transform: translateX(-120%);
      }
      45%,
      100% {
        transform: translateX(120%);
      }
    }
    @keyframes twinkle {
      0%,
      100% {
        opacity: 0;
        transform: scale(0.4) rotate(0deg);
      }
      50% {
        opacity: 1;
        transform: scale(1.2) rotate(45deg);
      }
    }
    @keyframes bob {
      0%,
      100% {
        transform: translateY(0) rotate(0deg);
      }
      50% {
        transform: translateY(-3px) rotate(-6deg);
      }
    }
    @keyframes hop {
      0%,
      60%,
      100% {
        transform: translateY(0) scale(1, 1);
      }
      70% {
        transform: translateY(0) scale(1.06, 0.92);
      }
      80% {
        transform: translateY(-10px) scale(0.96, 1.05);
      }
      90% {
        transform: translateY(0) scale(1.03, 0.97);
      }
    }
  `,
})
export class CompositionCard {
  /** Pesées de la période, plus quelques jours avant (pour trouver un relevé de référence), dans l'ordre. */
  readonly logs = input.required<WeightLog[]>();
  /** Début de la période (yyyy-MM-dd) : les pesées antérieures ne servent que de référence. */
  readonly from = input.required<string>();
  /** Objectif de perte (cible sous le départ) : l'IMC et le poids qui baissent sont alors une bonne nouvelle. */
  readonly losing = input(true);
  readonly canWrite = input(false);
  /** Libellé (français) de la comparaison avec le début : « sur la période », « depuis le début »… */
  readonly periodLabel = input('sur la période');
  readonly add = output<void>();

  protected readonly R = R;
  protected readonly CIRC = CIRC;
  protected readonly inView = inViewOnce(0.15);
  protected readonly mode = signal<Mode>('previous');
  private readonly picked = signal<CompositionKey | null>(null);

  /** Étincelles du verdict « recomposition » : [left %, top %, délai s]. */
  protected readonly sparkles = [
    [62, 18, 0],
    [78, 60, 0.5],
    [88, 25, 1.1],
    [70, 78, 1.6],
    [94, 70, 0.8],
    [55, 50, 1.9],
  ];

  /** Relevés de balance (pesées avec composition), dans l'ordre chronologique. */
  private readonly scaleLogs = computed(() => this.logs().filter((l) => hasComposition(l)));
  private readonly inPeriod = computed(() => this.scaleLogs().filter((l) => l.date >= this.from()));

  protected readonly latest = computed(() => this.inPeriod().at(-1) ?? null);

  /** Relevé précédent : l'avant-dernier, éventuellement antérieur à la période. */
  private readonly previous = computed(() => {
    const all = this.scaleLogs();
    const i = all.findIndex((l) => l === this.latest());
    return i > 0 ? all[i - 1] : null;
  });

  /** Premier relevé de la période, ou le dernier avant elle s'il n'y en a qu'un. */
  private readonly periodStart = computed(() => {
    const logs = this.inPeriod();
    if (logs.length > 1) return logs[0];
    return this.previous();
  });

  protected readonly reference = computed(() =>
    this.mode() === 'previous' ? this.previous() : this.periodStart(),
  );

  // ── Anneau ──

  private massesOf(l: WeightLog | null): Partial<Record<MassKey, number>> {
    if (!l) return {};
    const pct = (v: number | null) => (v == null ? undefined : (l.weightKg * v) / 100);
    return {
      water: pct(l.bodyWaterPct),
      protein: pct(l.proteinPct),
      fat: pct(l.bodyFatPct),
      bone: l.boneMassKg ?? undefined,
    };
  }

  protected readonly masses = computed(() => {
    const now = this.massesOf(this.latest());
    const before = this.massesOf(this.reference());
    const present = MASSES.filter((m) => now[m.key] != null);
    if (present.length < 2) return [];
    const total = present.reduce((s, m) => s + now[m.key]!, 0);
    return present.map((m) => {
      const kg = now[m.key]!;
      const b = before[m.key];
      // Moins de graisse, c'est mieux ; plus d'eau, de protéines ou d'os aussi.
      const delta =
        b == null
          ? null
          : this.delta(kg, b, m.key === 'bone' ? 2 : 1, ' kg', m.key === 'fat' ? 'down' : 'up');
      return {
        ...m,
        kg: formatMeasure(kg, m.key === 'bone' ? 2 : 1),
        pct: (kg / total) * 100,
        delta,
      };
    });
  });

  protected readonly ring = computed(() => {
    const now = this.massesOf(this.latest());
    const present = MASSES.filter((m) => now[m.key] != null);
    if (present.length < 2) return [];
    const total = present.reduce((s, m) => s + now[m.key]!, 0);
    let start = 0;
    return present.map((m) => {
      const full = (now[m.key]! / total) * CIRC;
      // Les bouts arrondis débordent : on retire l'écart et l'épaisseur du trait.
      const len = Math.max(0.5, full - GAP - 14);
      const seg = { key: m.key, color: m.color, start: start + (GAP + 14) / 2, len };
      start += full;
      return seg;
    });
  });

  protected readonly ringLabel = computed(() =>
    this.masses()
      .map((m) => `${tr(m.label)} ${m.kg} kg`)
      .join(', '),
  );

  // ── Verdict ──

  protected readonly verdict = computed(() => {
    const last = this.latest();
    const ref = this.periodStart();
    if (!last) return null;
    if (!ref) {
      return {
        kind: 'first',
        icon: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
        title: tr('Premier relevé enregistré'),
        text: tr('Le prochain montrera comment votre corps évolue.'),
      };
    }
    const fat = fatMassKg;
    const muscle = (l: WeightLog) => l.skeletalMuscleKg ?? l.fatFreeMassKg;
    const f0 = fat(ref);
    const f1 = fat(last);
    const m0 = muscle(ref);
    const m1 = muscle(last);
    const since = fmt(SHORT_DATE).format(fromIso(ref.date));
    const kg = (v: number) => `${v > 0 ? '+' : '−'}${formatMeasure(Math.abs(v), 1)} kg`;
    if (f0 == null || f1 == null) {
      return {
        kind: 'stable',
        icon: 'M4 12h16M4 7h10M4 17h7',
        title: tr('Évolution en cours'),
        text: tr('Ajoutez la masse grasse pour voir la recomposition.'),
      };
    }
    const df = f1 - f0;
    const dm = m0 != null && m1 != null ? m1 - m0 : null;
    const parts = [tr('{n} de graisse', { n: kg(df) })];
    if (dm != null && Math.abs(dm) >= 0.05) parts.push(tr('{n} de muscle', { n: kg(dm) }));
    const text = tr('{list} depuis le {date}.', { list: parts.join(', '), date: since });

    if (df <= -0.1 && dm != null && dm >= 0.05) {
      return {
        kind: 'recomp',
        icon: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
        title: tr('Recomposition en cours'),
        text,
      };
    }
    if (df <= -0.1) {
      const hint =
        dm != null && dm <= -0.1
          ? ' ' + tr('Protéines et renforcement aident à garder le muscle.')
          : '';
      return {
        kind: 'down',
        icon: 'M12 4v14M6 12l6 6 6-6',
        title: tr('La graisse fond'),
        text: text + hint,
      };
    }
    if (df >= 0.1) {
      return {
        kind: 'up',
        icon: 'M12 20V6M6 12l6-6 6 6',
        title: tr('Graisse en hausse'),
        text: text + ' ' + tr('Un relevé ne fait pas une tendance.'),
      };
    }
    return {
      kind: 'stable',
      icon: 'M4 12h16M4 7h16M4 17h16',
      title: tr('Composition stable'),
      text,
    };
  });

  // ── Jauges ──

  protected readonly gauges = computed(() => {
    const last = this.latest();
    if (!last) return [];
    const list: Gauge[] = [];
    if (last.bmi != null)
      list.push({
        key: 'bmi',
        label: tr('IMC'),
        value: last.bmi,
        decimals: 1,
        min: 15,
        max: 40,
        zones: BMI_ZONES,
      });
    if (last.visceralFat != null)
      list.push({
        key: 'visceral',
        label: tr('Graisse viscérale'),
        value: last.visceralFat,
        decimals: 1,
        min: 1,
        max: 30,
        zones: VISCERAL_ZONES,
      });
    return list.map((g) => {
      const clamp = Math.min(g.max, Math.max(g.min, g.value));
      const zone = g.zones.find((z) => g.value < z.to) ?? g.zones.at(-1)!;
      let from = g.min;
      const arcs = g.zones.map((z) => {
        const a = { d: arc(from, z.to, g.min, g.max), color: z.color, active: z === zone };
        from = z.to;
        return a;
      });
      return {
        ...g,
        arcs,
        angle: ((clamp - g.min) / (g.max - g.min)) * 180,
        valueText: formatMeasure(g.value, g.decimals),
        zoneLabel: tr(zone.label),
        zoneColor: zone.color,
      };
    });
  });

  // ── Tuiles ──

  private delta(
    now: number,
    before: number,
    decimals: number,
    unit: string,
    better: 'up' | 'down' | 'goal',
  ): Tile['delta'] {
    return measureDelta(now, before, decimals, unit, better, this.losing());
  }

  protected readonly tiles = computed<Tile[]>(() => {
    const last = this.latest();
    if (!last) return [];
    const ref = this.reference();
    const logs = this.inPeriod();
    return COMPOSITION_FIELDS.filter((f) => last[f.key] != null).map((f) => {
      const value = last[f.key]!;
      const before = ref?.[f.key];
      const unit = unitSuffix(f.unit, tr);
      // Écart en points pour les pourcentages.
      const deltaUnit = f.unit === '%' ? ' pt' : unit;
      return {
        field: f,
        value,
        unit,
        delta: before == null ? null : this.delta(value, before, f.decimals, deltaUnit, f.better),
        spark: sparkline(logs.map((l) => l[f.key])),
      };
    });
  });

  protected readonly selectedKey = computed(() => {
    const keys = this.tiles().map((t) => t.field.key);
    const picked = this.picked();
    return picked && keys.includes(picked)
      ? picked
      : (keys.find((k) => k === 'bodyFatPct') ?? keys[0] ?? null);
  });

  protected readonly detail = computed(() => {
    const key = this.selectedKey();
    const field = COMPOSITION_FIELDS.find((f) => f.key === key);
    if (!field) return null;
    const logs = this.inPeriod().filter((l) => l[field.key] != null);
    const values = logs.map((l) => l[field.key]!);
    if (!values.length) return null;
    const unit = unitSuffix(field.unit, tr);
    const show = (v: number) => formatMeasure(v, field.decimals) + unit;
    // Une étiquette d'axe sur ~5 pour rester lisible.
    const every = Math.max(1, Math.ceil(logs.length / 5));
    const points: LinePoint[] = logs.map((l, i) => ({
      key: l.date,
      axisLabel:
        i % every === 0 || i === logs.length - 1 ? fmt(SHORT_DATE).format(fromIso(l.date)) : '',
      title: fmt(LONG_DATE).format(fromIso(l.date)),
      value: l[field.key],
    }));
    return {
      field,
      unit,
      points,
      count: values.length,
      min: show(Math.min(...values)),
      max: show(Math.max(...values)),
      avg: show(values.reduce((a, b) => a + b, 0) / values.length),
    };
  });

  protected select(key: CompositionKey): void {
    this.picked.set(key);
  }

  // ── Vide : la balance « cherche » une valeur ──

  private readonly tick = signal(0);
  protected readonly ticker = computed(() => ['--.-', '7-.-', '78.-', '78.4'][this.tick() % 4]);

  constructor() {
    const id = setInterval(() => this.tick.update((v) => v + 1), 650);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  protected shortDate = (iso: string) => fmt(SHORT_DATE).format(fromIso(iso));
}

/** Arc de jauge (demi-cercle de centre 60,62 et de rayon 42) entre deux valeurs de l'échelle. */
function arc(from: number, to: number, min: number, max: number): string {
  const angle = (v: number) => Math.PI - ((v - min) / (max - min)) * Math.PI;
  const point = (a: number) =>
    `${(60 + 42 * Math.cos(a)).toFixed(2)},${(62 - 42 * Math.sin(a)).toFixed(2)}`;
  // Petit retrait pour séparer les zones malgré les bouts arrondis.
  const pad = 0.06;
  const a0 = angle(from) - (from === min ? 0 : pad);
  const a1 = angle(to) + (to === max ? 0 : pad);
  return `M${point(a0)} A42,42 0 0 1 ${point(a1)}`;
}

/** Courbe miniature (viewBox 100×34) des valeurs non nulles ; au moins deux points. */
function sparkline(values: (number | null)[]): Tile['spark'] {
  const pts = values.filter((v): v is number => v != null);
  if (pts.length < 2) return null;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const span = hi - lo || 1;
  const xy = pts.map((v, i) => ({
    x: (i / (pts.length - 1)) * 100,
    y: 6 + (1 - (v - lo) / span) * 24,
  }));
  const line = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = xy.at(-1)!;
  return { line, area: `${line} L100,34 L0,34 Z`, end: { x: Math.min(last.x, 96), y: last.y } };
}
