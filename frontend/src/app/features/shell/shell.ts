import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AchievementsStore } from '../../core/achievements-store';
import { TPipe } from '../../core/i18n/i18n';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import { Celebration } from '../../shared/celebration';
import { RingBurst } from '../../shared/ring-burst';
import { EntryEditor } from '../entry/entry-editor';
import { WeighInSheet } from '../trends/weigh-in-sheet';

type TabIcon = 'summary' | 'trends' | 'weight' | 'journal' | 'awards' | 'profile';

const TABS: { path: string; label: string; icon: TabIcon }[] = [
  { path: '/summary', label: 'Résumé', icon: 'summary' },
  { path: '/trends', label: 'Tendances', icon: 'trends' },
  { path: '/weight', label: 'Poids', icon: 'weight' },
  { path: '/journal', label: 'Journal', icon: 'journal' },
  { path: '/awards', label: 'Trophées', icon: 'awards' },
  { path: '/profile', label: 'Profil', icon: 'profile' },
];

/** Seuil de défilement avant que la barre ne se compacte (comme la barre d'onglets d'iOS 26). */
const COMPACT_AFTER = 120;

/**
 * Coquille de l'app connectée. La couche fonctionnelle est en Liquid Glass : barre d'onglets flottante
 * avec une goutte qui glisse et s'étire d'un onglet à l'autre, bandeau du suivi consulté. Le contenu,
 * lui, reste opaque et se fond sous les barres (effet de bord au défilement).
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, EntryEditor, WeighInSheet, Celebration, RingBurst, TPipe],
  host: { '(window:scroll)': 'onScroll()' },
  template: `
    <div class="edge top" aria-hidden="true"></div>

    @if (view.viewed(); as v) {
      <div class="viewing glass" role="status">
        <span class="who">
          <b>{{ 'Suivi de {name}' | t: { name: v.displayName } }}</b>
          <small>{{
            (v.permission === 'readWrite' ? 'Consultation et saisie' : 'Consultation seule') | t
          }}</small>
        </span>
        <button type="button" class="back" (click)="backToMine()">{{ 'Mon suivi' | t }}</button>
      </div>
    }

    <router-outlet />

    <div class="edge bottom" aria-hidden="true"></div>

    <nav
      class="tabbar glass"
      [class.compact]="compact()"
      [class.lit]="lit()"
      [style.--mx.px]="light().x"
      [style.--my.px]="light().y"
      [attr.aria-label]="'Navigation principale' | t"
      (pointermove)="follow($event)"
      (pointerleave)="lit.set(false)"
    >
      <div class="track" [style.--n]="tabs.length">
        @if (active() >= 0) {
          <span
            class="lens"
            [class.to-right]="direction() > 0"
            [class.to-left]="direction() < 0"
            [class.morph-a]="morph() === 1"
            [class.morph-b]="morph() === 2"
            [style.left.%]="(active() * 100) / tabs.length"
            [style.right.%]="((tabs.length - 1 - active()) * 100) / tabs.length"
            aria-hidden="true"
          ></span>
        }
        @for (t of tabs; track t.path; let i = $index) {
          <a
            [routerLink]="t.path"
            [class.active]="i === active()"
            [attr.aria-current]="i === active() ? 'page' : null"
          >
            <span class="icon">
              @switch (t.icon) {
                @case ('summary') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <circle cx="14" cy="14" r="11" />
                    <circle cx="14" cy="14" r="7" />
                    <circle cx="14" cy="14" r="3" />
                  </svg>
                }
                @case ('trends') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <path d="M5 23V14M11 23V8M17 23v-6M23 23V5" />
                  </svg>
                }
                @case ('weight') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <rect x="4.5" y="4.5" width="19" height="19" rx="6" />
                    <path d="M9.5 11.5a6.5 6.5 0 0 1 9 0L14 15.5z" />
                  </svg>
                }
                @case ('journal') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <rect x="5" y="5" width="18" height="19" rx="3" />
                    <path d="M5 11h18M10 3v4M18 3v4" />
                  </svg>
                }
                @case ('awards') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <circle cx="14" cy="11" r="7" />
                    <path d="M10.5 17 8.5 25l5.5-3 5.5 3-2-8" />
                    <path d="m14 7.8 1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z" />
                  </svg>
                }
                @case ('profile') {
                  <svg viewBox="0 0 28 28" aria-hidden="true">
                    <circle cx="14" cy="10" r="5" />
                    <path d="M5 24c1.5-5 5-7 9-7s7.5 2 9 7" />
                  </svg>
                }
              }
              @if (t.icon === 'profile' && store.pendingShareRequests() > 0) {
                <i class="badge" aria-hidden="true">{{ store.pendingShareRequests() }}</i>
              }
            </span>
            <span class="label">{{ t.label | t }}</span>
            @if (t.icon === 'profile' && store.pendingShareRequests() > 0) {
              <span class="sr-only"
                >, {{ '{n} demande(s) de partage' | t: { n: store.pendingShareRequests() } }}</span
              >
            }
          </a>
        }
      </div>
    </nav>

    @if (store.editorDate(); as date) {
      <app-entry-editor [date]="date" />
    }
    @if (store.weighInDate(); as date) {
      <app-weigh-in-sheet [initialDate]="date" />
    }

    <app-ring-burst />
    <app-celebration />
  `,
  styles: `
    /* ---------- Effet de bord : le contenu se fond sous les barres ---------- */
    .edge {
      position: fixed;
      left: 0;
      right: 0;
      z-index: 19;
      pointer-events: none;
    }
    .edge.top {
      top: 0;
      height: calc(env(safe-area-inset-top) + 18px);
      background: linear-gradient(to bottom, rgba(0, 0, 0, 0.9), transparent);
    }
    .edge.bottom {
      bottom: 0;
      height: calc(env(safe-area-inset-bottom) + 110px);
      background: linear-gradient(to top, rgba(0, 0, 0, 0.85) 25%, transparent);
      -webkit-backdrop-filter: blur(4px);
      backdrop-filter: blur(4px);
      -webkit-mask-image: linear-gradient(to top, #000 35%, transparent);
      mask-image: linear-gradient(to top, #000 35%, transparent);
    }

    /* ---------- Bandeau du suivi consulté : capsule de verre ---------- */
    .viewing {
      position: sticky;
      top: calc(env(safe-area-inset-top) + 8px);
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      max-width: 696px;
      margin: calc(env(safe-area-inset-top) + 8px) auto -6px;
      width: calc(100% - 24px);
      padding: 8px 8px 8px 18px;
      border-radius: 26px;
      animation: glass-drop 0.7s var(--spring) both;
    }
    .who {
      display: flex;
      flex-direction: column;
      min-width: 0;
      font-size: 15px;
    }
    .who b {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .who small {
      color: var(--text-2);
      font-size: 12px;
    }
    .back {
      appearance: none;
      border: 0;
      flex: none;
      min-height: 44px;
      padding: 0 16px;
      border-radius: 22px;
      background: var(--accent);
      color: #fff;
      font-size: 15px;
      font-weight: 600;
      transition: transform 0.35s var(--spring);
    }
    .back:active {
      transform: scale(0.94);
    }

    /* ---------- Barre d'onglets flottante ---------- */
    .tabbar {
      position: fixed;
      left: 12px;
      right: 12px;
      bottom: calc(env(safe-area-inset-bottom) + 10px);
      z-index: 20;
      max-width: 520px;
      height: 64px;
      margin: 0 auto;
      padding: 6px;
      border-radius: 32px;
      overflow: hidden;
      transition:
        height 0.5s var(--spring),
        max-width 0.5s var(--spring),
        border-radius 0.5s var(--spring);
      animation: glass-drop 0.8s var(--spring) both;
      touch-action: manipulation;
    }
    /* Reflet spéculaire qui suit le doigt ou le pointeur. */
    .tabbar::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: radial-gradient(
        120px circle at var(--mx, 50%) var(--my, 0),
        rgba(255, 255, 255, 0.16),
        transparent 70%
      );
      opacity: 0;
      transition: opacity 0.4s ease;
      pointer-events: none;
    }
    .tabbar.lit::before {
      opacity: 1;
    }
    .tabbar.compact {
      height: 52px;
      max-width: 360px;
      border-radius: 26px;
    }
    .track {
      position: relative;
      height: 100%;
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    }

    /* La goutte de verre sous l'onglet actif. Le bord qui avance part vite, l'autre suit :
       la goutte s'étire pendant le trajet puis se rétracte, comme un liquide. */
    .lens {
      position: absolute;
      top: 0;
      bottom: 0;
      border-radius: 26px;
      background:
        radial-gradient(80% 120% at 50% 0%, rgba(255, 255, 255, 0.2), transparent 60%),
        rgba(255, 255, 255, 0.08);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.35),
        inset 0 -1px 2px rgba(0, 0, 0, 0.25),
        0 4px 14px rgba(0, 0, 0, 0.35);
      transition:
        left 0.5s cubic-bezier(0.34, 1.4, 0.5, 1),
        right 0.5s cubic-bezier(0.34, 1.4, 0.5, 1);
    }
    .lens.to-right {
      transition:
        right 0.34s cubic-bezier(0.3, 1.25, 0.5, 1),
        left 0.62s cubic-bezier(0.34, 1.35, 0.5, 1) 0.05s;
    }
    .lens.to-left {
      transition:
        left 0.34s cubic-bezier(0.3, 1.25, 0.5, 1),
        right 0.62s cubic-bezier(0.34, 1.35, 0.5, 1) 0.05s;
    }
    /* Deux noms d'animation identiques pour pouvoir la rejouer à chaque changement d'onglet. */
    .lens.morph-a {
      animation: jelly-a 0.6s var(--spring);
    }
    .lens.morph-b {
      animation: jelly-b 0.6s var(--spring);
    }
    @keyframes jelly-a {
      0% {
        transform: scaleY(1);
      }
      30% {
        transform: scaleY(0.84);
      }
      60% {
        transform: scaleY(1.05);
      }
      100% {
        transform: scaleY(1);
      }
    }
    @keyframes jelly-b {
      0% {
        transform: scaleY(1);
      }
      30% {
        transform: scaleY(0.84);
      }
      60% {
        transform: scaleY(1.05);
      }
      100% {
        transform: scaleY(1);
      }
    }

    a {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-height: 44px;
      border-radius: 26px;
      color: rgba(235, 235, 245, 0.62);
      font-size: 10px;
      font-weight: 600;
      transition: color 0.3s ease;
      -webkit-tap-highlight-color: transparent;
    }
    a.active {
      color: var(--c-calories);
    }
    a:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    .icon {
      position: relative;
      display: grid;
      transition: transform 0.45s var(--spring);
    }
    a:active .icon {
      transform: scale(0.82);
    }
    a.active .icon {
      animation: icon-pop 0.55s var(--spring);
    }
    @keyframes icon-pop {
      40% {
        transform: scale(1.16);
      }
    }
    .label {
      max-height: 14px;
      transition:
        opacity 0.25s ease,
        max-height 0.4s var(--spring);
    }
    .compact .label {
      opacity: 0;
      max-height: 0;
    }
    svg {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .badge {
      position: absolute;
      top: -4px;
      right: -10px;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 9px;
      background: var(--bad);
      color: #fff;
      font-size: 11px;
      font-style: normal;
      font-weight: 700;
      line-height: 18px;
      text-align: center;
    }

    @media (prefers-reduced-motion: reduce) {
      .lens,
      .lens.to-right,
      .lens.to-left {
        transition: none;
      }
      .lens.morph-a,
      .lens.morph-b,
      a.active .icon {
        animation: none;
      }
    }
    @media (prefers-reduced-transparency: reduce) {
      .edge.bottom {
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
      }
    }
    @media (prefers-contrast: more) {
      .lens {
        background: rgba(255, 255, 255, 0.18);
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.6);
      }
    }
  `,
})
export class Shell {
  protected readonly store = inject(TrackingStore);
  protected readonly view = inject(ViewContext);
  private readonly router = inject(Router);
  private readonly achievements = inject(AchievementsStore);

  protected readonly tabs = TABS;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly active = computed(() => TABS.findIndex((t) => this.url().startsWith(t.path)));

  /** Sens du dernier déplacement de la goutte (+1 vers la droite, -1 vers la gauche). */
  protected readonly direction = signal(0);
  /** Alterne 1 / 2 pour rejouer l'animation « gelée » à chaque changement d'onglet. */
  protected readonly morph = signal(0);

  protected readonly compact = signal(false);
  protected readonly lit = signal(false);
  protected readonly light = signal({ x: 0, y: 0 });
  private lastY = 0;

  constructor() {
    // Trophées à jour après chaque saisie et à chaque changement de suivi : les nouveaux sont célébrés.
    effect(() => {
      this.store.revision();
      this.view.viewed();
      untracked(() => this.achievements.load());
    });

    let previous = -1;
    effect(() => {
      const index = this.active();
      untracked(() => {
        if (previous >= 0 && index >= 0 && index !== previous) {
          this.direction.set(Math.sign(index - previous));
          this.morph.update((m) => (m === 1 ? 2 : 1));
        }
        previous = index;
        // Nouvel écran : la barre se redéploie.
        this.compact.set(false);
        this.lastY = 0;
      });
    });

    inject(TrackingApi)
      .getShares()
      .subscribe({
        next: (o) =>
          this.store.pendingShareRequests.set(
            o.incoming.filter((s) => s.status === 'pending').length,
          ),
        error: () => undefined,
      });
  }

  /** Se compacte en descendant, se redéploie dès qu'on remonte. */
  protected onScroll(): void {
    const y = window.scrollY;
    if (y > this.lastY + 6 && y > COMPACT_AFTER) this.compact.set(true);
    else if (y < this.lastY - 6 || y <= COMPACT_AFTER) this.compact.set(false);
    this.lastY = y;
  }

  protected follow(e: PointerEvent): void {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.light.set({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    this.lit.set(true);
  }

  protected backToMine(): void {
    this.store.viewProfile(null);
    this.router.navigateByUrl('/summary');
  }
}
