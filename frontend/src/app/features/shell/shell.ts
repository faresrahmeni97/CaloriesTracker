import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TrackingStore } from '../../core/tracking-store';
import { EntryEditor } from '../entry/entry-editor';

/** Coquille de l'app connectée : contenu + barre d'onglets translucide + éditeur de journée. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, EntryEditor],
  template: `
    <router-outlet />

    <nav class="tabbar" aria-label="Navigation principale">
      <a routerLink="/summary" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="7" /><circle cx="14" cy="14" r="3" />
        </svg>
        <span>Résumé</span>
      </a>
      <a routerLink="/trends" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <path d="M5 23V14M11 23V8M17 23v-6M23 23V5" />
        </svg>
        <span>Tendances</span>
      </a>
      <a routerLink="/journal" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <rect x="5" y="5" width="18" height="19" rx="3" /><path d="M5 11h18M10 3v4M18 3v4" />
        </svg>
        <span>Journal</span>
      </a>
      <a routerLink="/profile" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="10" r="5" /><path d="M5 24c1.5-5 5-7 9-7s7.5 2 9 7" />
        </svg>
        <span>Profil</span>
      </a>
    </nav>

    @if (store.editorDate(); as date) {
      <app-entry-editor [date]="date" />
    }
  `,
  styles: `
    .tabbar {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 20;
      display: flex;
      justify-content: space-around;
      padding: 6px 8px calc(env(safe-area-inset-bottom) + 6px);
      background: rgba(22, 22, 23, 0.78);
      backdrop-filter: saturate(180%) blur(20px);
      -webkit-backdrop-filter: saturate(180%) blur(20px);
      border-top: 0.5px solid var(--separator);
    }
    a {
      flex: 1;
      max-width: 120px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 4px 0;
      color: #8e8e93;
      font-size: 10px;
      font-weight: 500;
      transition: color 0.2s;
    }
    a.active {
      color: var(--c-calories);
    }
    a:active svg {
      transform: scale(0.88);
    }
    svg {
      width: 28px;
      height: 28px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.3s var(--spring);
    }
  `,
})
export class Shell {
  protected readonly store = inject(TrackingStore);
}
