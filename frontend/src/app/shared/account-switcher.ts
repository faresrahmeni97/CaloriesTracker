import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { TPipe, tr } from '../core/i18n/i18n';
import { TrackingStore } from '../core/tracking-store';
import { ViewContext, ViewedProfile } from '../core/view-context';

interface Account {
  id: string;
  name: string;
  /** null : mon propre suivi. */
  profile: ViewedProfile | null;
  colors: [string, string];
}

/** Mon compte garde le dégradé violet de l'avatar ; les suivis partagés prennent une couleur stable selon leur id. */
const MINE: [string, string] = ['#5e5ce6', '#bf5af2'];
const OTHERS: [string, string][] = [
  ['#ff9f0a', '#ff375f'],
  ['#30d158', '#0a84ff'],
  ['#64d2ff', '#5e5ce6'],
  ['#ffd60a', '#ff9f0a'],
  ['#ff6482', '#bf5af2'],
];

/** Distance (px) au-delà de laquelle un glissé change de compte. */
const SWIPE = 22;

const colorsOf = (id: string): [string, string] =>
  OTHERS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % OTHERS.length];

/**
 * Avatar du compte affiché, comme dans Gmail : un glissé vers le haut ou le bas passe au suivi suivant
 * (le mien, puis ceux qu'on m'a partagés), un appui ouvre le profil. Flèches haut / bas au clavier.
 */
@Component({
  selector: 'app-account-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe],
  template: `
    @let cur = current();
    <button
      type="button"
      class="avatar"
      [class.multi]="accounts().length > 1"
      [class.dragging]="dragging()"
      [title]="accounts().length > 1 ? ('Glissez pour changer de suivi' | t) : ''"
      [attr.aria-label]="label()"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="cancel()"
      (click)="tap()"
      (keydown.arrowdown)="key($event, 1)"
      (keydown.arrowup)="key($event, -1)"
    >
      @if (peek(); as p) {
        <span class="peek" [style.background]="gradient(p)" aria-hidden="true">{{ initial(p) }}</span>
      }
      <span class="track" [style.transform]="'translateY(' + drag() + 'px)'">
        @for (a of [cur]; track a.id) {
          <span [class]="'face ' + roll()" [style.background]="gradient(a)" aria-hidden="true">{{ initial(a) }}</span>
        }
      </span>
    </button>
    @if (flash(); as f) {
      @for (k of [f.key]; track k) {
        <span class="flash" role="status">{{ f.text }}</span>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-block;
      margin-bottom: 10px;
    }
    .avatar {
      position: relative;
      width: 36px;
      height: 36px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: #fff;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
    }
    .avatar:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 3px;
    }
    .track {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      overflow: hidden;
      transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .dragging .track {
      transition: none;
    }
    .face {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      border-radius: 50%;
    }
    .face.down {
      animation: roll-down 0.5s cubic-bezier(0.34, 1.4, 0.64, 1) both;
    }
    .face.up {
      animation: roll-up 0.5s cubic-bezier(0.34, 1.4, 0.64, 1) both;
    }
    /* Le compte suivant dépasse derrière : on devine qu'il y a autre chose à faire glisser. */
    .peek {
      position: absolute;
      right: -5px;
      bottom: -5px;
      width: 18px;
      height: 18px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      border: 2px solid var(--bg);
      font-size: 9px;
      font-weight: 800;
      z-index: 1;
      transition: transform 0.3s var(--spring);
    }
    .dragging .peek {
      transform: scale(1.2);
    }
    .flash {
      position: absolute;
      right: calc(100% + 8px);
      top: 50%;
      padding: 5px 11px;
      border-radius: 14px;
      background: var(--surface-3);
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      pointer-events: none;
      animation: flash 1.6s var(--spring) both;
    }
    @keyframes roll-down {
      from {
        transform: translateY(-100%) scale(0.7);
        opacity: 0;
      }
    }
    @keyframes roll-up {
      from {
        transform: translateY(100%) scale(0.7);
        opacity: 0;
      }
    }
    @keyframes flash {
      0% {
        opacity: 0;
        transform: translate(8px, -50%) scale(0.9);
      }
      15%,
      75% {
        opacity: 1;
        transform: translate(0, -50%) scale(1);
      }
      100% {
        opacity: 0;
        transform: translate(0, -50%) scale(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .face.down,
      .face.up {
        animation: none;
      }
      .track {
        transition: none;
      }
    }
  `,
})
export class AccountSwitcher {
  private readonly auth = inject(AuthService);
  private readonly store = inject(TrackingStore);
  private readonly view = inject(ViewContext);
  private readonly router = inject(Router);

  protected readonly accounts = computed<Account[]>(() => {
    const me = this.auth.user();
    const mine: Account = { id: me?.id ?? 'me', name: me?.displayName ?? '?', profile: null, colors: MINE };
    return [
      mine,
      ...this.store.sharedWithMe().map(s => ({
        id: s.owner.id,
        name: s.owner.displayName,
        profile: { ownerId: s.owner.id, displayName: s.owner.displayName, permission: s.permission },
        colors: colorsOf(s.owner.id),
      })),
    ];
  });

  private readonly index = computed(() => {
    const owner = this.view.viewed()?.ownerId;
    const i = owner ? this.accounts().findIndex(a => a.id === owner) : 0;
    return Math.max(0, i);
  });
  protected readonly current = computed(() => this.accounts()[this.index()]);
  protected readonly peek = computed(() => {
    const list = this.accounts();
    return list.length > 1 ? list[(this.index() + 1) % list.length] : null;
  });

  protected readonly label = computed(() => {
    const cur = this.current();
    const base = cur.profile ? tr('Suivi de {name}', { name: cur.name }) : tr('Profil');
    return this.accounts().length > 1 ? `${base}. ${tr('Glissez vers le haut ou le bas pour changer de suivi.')}` : base;
  });

  protected readonly drag = signal(0);
  protected readonly dragging = signal(false);
  /** Sens de l'animation du dernier changement : l'avatar arrive par le haut ou par le bas. */
  protected readonly roll = signal<'' | 'up' | 'down'>('');
  protected readonly flash = signal<{ key: number; text: string } | null>(null);

  private start: { x: number; y: number } | null = null;
  /** Un glissé vient d'avoir lieu : le clic qui suit n'ouvre pas le profil. */
  private swiped = false;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.flashTimer));
  }

  protected down(e: PointerEvent): void {
    if (this.accounts().length < 2) return;
    this.start = { x: e.clientX, y: e.clientY };
    this.swiped = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  protected move(e: PointerEvent): void {
    if (!this.start) return;
    const dy = e.clientY - this.start.y;
    const dx = e.clientX - this.start.x;
    const d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
    if (Math.abs(d) > 4) this.dragging.set(true);
    // Suit le doigt puis résiste, comme un élastique.
    this.drag.set(Math.sign(d) * Math.min(14, Math.abs(d) * 0.45));
  }

  protected up(e: PointerEvent): void {
    if (!this.start) return;
    const dy = e.clientY - this.start.y;
    const dx = e.clientX - this.start.x;
    const d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
    this.cancel();
    if (Math.abs(d) >= SWIPE) {
      this.swiped = true;
      // Vers le bas (ou la droite) : compte suivant, comme Gmail.
      this.shift(d > 0 ? 1 : -1);
    }
  }

  protected cancel(): void {
    this.start = null;
    this.dragging.set(false);
    this.drag.set(0);
  }

  protected tap(): void {
    if (this.swiped) {
      this.swiped = false;
      return;
    }
    this.router.navigateByUrl('/profile');
  }

  protected key(e: Event, dir: 1 | -1): void {
    if (this.accounts().length < 2) return;
    e.preventDefault();
    this.shift(dir);
  }

  private shift(dir: 1 | -1): void {
    const list = this.accounts();
    if (list.length < 2) return;
    const next = list[(this.index() + dir + list.length) % list.length];
    this.roll.set(dir > 0 ? 'down' : 'up');
    this.store.viewProfile(next.profile);
    navigator.vibrate?.(10);
    clearTimeout(this.flashTimer);
    this.flash.set({ key: Date.now(), text: next.profile ? next.name : tr('Mon suivi') });
    this.flashTimer = setTimeout(() => this.flash.set(null), 1700);
  }

  protected gradient = (a: Account) => `linear-gradient(135deg, ${a.colors[0]}, ${a.colors[1]})`;
  protected initial = (a: Account) => (a.name || '?').charAt(0).toUpperCase();
}
