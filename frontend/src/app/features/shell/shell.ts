import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AchievementsStore } from '../../core/achievements-store';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import { Celebration } from '../../shared/celebration';
import { EntryEditor } from '../entry/entry-editor';

/** Coquille de l'app connectée : bandeau du suivi consulté + contenu + barre d'onglets translucide + éditeur de journée. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, EntryEditor, Celebration],
  template: `
    @if (view.viewed(); as v) {
      <div class="viewing" role="status" animate.enter="fade-in">
        <span class="who">
          <b>Suivi de {{ v.displayName }}</b>
          <small>{{ v.permission === 'readWrite' ? 'Consultation et saisie' : 'Consultation seule' }}</small>
        </span>
        <button type="button" class="btn ghost" (click)="backToMine()">Mon suivi</button>
      </div>
    }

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
      <a routerLink="/awards" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="11" r="7" /><path d="M10.5 17 8.5 25l5.5-3 5.5 3-2-8" /><path d="m14 7.8 1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z" />
        </svg>
        <span>Trophées</span>
      </a>
      <a routerLink="/profile" routerLinkActive="active" ariaCurrentWhenActive="page">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="10" r="5" /><path d="M5 24c1.5-5 5-7 9-7s7.5 2 9 7" />
        </svg>
        <span>Profil</span>
        @if (store.pendingShareRequests() > 0) {
          <i class="badge" [attr.aria-label]="store.pendingShareRequests() + ' demande(s) de partage'">{{ store.pendingShareRequests() }}</i>
        }
      </a>
    </nav>

    @if (store.editorDate(); as date) {
      <app-entry-editor [date]="date" />
    }

    <app-celebration />
  `,
  styles: `
    .viewing {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: calc(env(safe-area-inset-top) + 8px) 16px 8px;
      background: rgba(10, 132, 255, 0.18);
      backdrop-filter: saturate(180%) blur(20px);
      -webkit-backdrop-filter: saturate(180%) blur(20px);
      border-bottom: 0.5px solid var(--separator);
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
    .badge {
      position: absolute;
      top: 0;
      left: calc(50% + 6px);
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
      position: relative;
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
  protected readonly view = inject(ViewContext);
  private readonly router = inject(Router);
  private readonly achievements = inject(AchievementsStore);

  constructor() {
    // Trophées à jour après chaque saisie et à chaque changement de suivi : les nouveaux sont célébrés.
    effect(() => {
      this.store.revision();
      this.view.viewed();
      untracked(() => this.achievements.load());
    });

    inject(TrackingApi)
      .getShares()
      .subscribe({
        next: o => this.store.pendingShareRequests.set(o.incoming.filter(s => s.status === 'pending').length),
        error: () => undefined,
      });
  }

  protected backToMine(): void {
    this.store.viewProfile(null);
    this.router.navigateByUrl('/summary');
  }
}
