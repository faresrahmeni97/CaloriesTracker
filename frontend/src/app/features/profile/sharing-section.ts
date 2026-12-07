import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { Share, SharePermission, SharesOverview } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import { TPipe, tr } from '../../core/i18n/i18n';
import { describeError } from '../auth/auth-page';

const PERMISSIONS: { value: SharePermission; label: string }[] = [
  { value: 'read', label: 'Consultation seule' },
  { value: 'readWrite', label: 'Consultation et saisie' },
];

const LABEL: Record<SharePermission, string> = { read: 'Consultation seule', readWrite: 'Consultation et saisie' };

/**
 * Partage du suivi entre comptes : on demande l'accès au suivi d'un autre par son email,
 * l'autre accepte en choisissant le niveau (consultation seule, ou consultation et saisie).
 */
@Component({
  selector: 'app-sharing-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TPipe],
  template: `
    @if (showTitle()) {
      <h2 class="section-title">{{ 'Partage' | t }}</h2>
    }
    <section class="card">
      <p class="muted intro">
        {{ "Demandez l'accès au suivi d'un proche avec l'email de son compte. La personne choisira si vous pouvez seulement consulter, ou aussi saisir des journées et des pesées." | t }}
      </p>
      @if (error()) {
        <div class="error-banner" role="alert">{{ error() }}</div>
      }
      @if (notice()) {
        <div class="ok-banner" role="status">{{ notice() }}</div>
      }
      <form (ngSubmit)="request()" #rf="ngForm">
        <label class="field">
          <span>{{ 'Email du compte' | t }}</span>
          <input class="input" type="email" name="shareEmail" [(ngModel)]="email" required email autocomplete="off" [placeholder]="'prenom@exemple.fr' | t" />
        </label>
        <label class="field">
          <span>{{ 'Accès souhaité' | t }}</span>
          <select class="input" name="shareWanted" [(ngModel)]="wanted">
            @for (p of permissions; track p.value) {
              <option [ngValue]="p.value">{{ p.label | t }}</option>
            }
          </select>
        </label>
        <button class="btn secondary" type="submit" [disabled]="rf.invalid || busy()">{{ 'Envoyer la demande' | t }}</button>
      </form>
    </section>

    @if (received().length) {
      <h3 class="sub">{{ 'Demandes reçues' | t }}</h3>
      <div class="list">
        @for (s of received(); track s.id) {
          <div class="list-row share">
            <div class="info">
              <div class="who">{{ s.viewer.displayName }}</div>
              <div class="muted small">{{ s.viewer.email }} · {{ 'souhaite :' | t }} {{ (label[s.permission] | t).toLowerCase() }}</div>
              <select class="input compact" [name]="'grant-' + s.id" [(ngModel)]="grant[s.id]" [attr.aria-label]="'Niveau accordé' | t">
                @for (p of permissions; track p.value) {
                  <option [ngValue]="p.value">{{ p.label | t }}</option>
                }
              </select>
            </div>
            <div class="actions">
              <button type="button" class="btn ghost" [disabled]="busy()" (click)="accept(s)">{{ 'Accepter' | t }}</button>
              <button type="button" class="btn ghost danger-text" [disabled]="busy()" (click)="remove(s)">{{ 'Refuser' | t }}</button>
            </div>
          </div>
        }
      </div>
    }

    @if (viewers().length) {
      <h3 class="sub">{{ 'Ont accès à mon suivi' | t }}</h3>
      <div class="list">
        @for (s of viewers(); track s.id) {
          <div class="list-row share">
            <div class="info">
              <div class="who">{{ s.viewer.displayName }}</div>
              <div class="muted small">{{ s.viewer.email }}</div>
              <select
                class="input compact"
                [name]="'perm-' + s.id"
                [ngModel]="s.permission"
                (ngModelChange)="setPermission(s, $event)"
                [disabled]="busy()"
                [attr.aria-label]="accessLevelLabel | t"
              >
                @for (p of permissions; track p.value) {
                  <option [ngValue]="p.value">{{ p.label | t }}</option>
                }
              </select>
            </div>
            <div class="actions">
              @if (confirmId() === s.id) {
                <button type="button" class="btn ghost danger-text" [disabled]="busy()" (click)="remove(s)">{{ 'Confirmer' | t }}</button>
              } @else {
                <button type="button" class="btn ghost danger-text" (click)="confirmId.set(s.id)">{{ 'Retirer' | t }}</button>
              }
            </div>
          </div>
        }
      </div>
    }

    @if (visible().length) {
      <h3 class="sub">{{ 'Suivis partagés avec moi' | t }}</h3>
      <div class="list">
        @for (s of visible(); track s.id) {
          <div class="list-row share">
            <div class="info">
              <div class="who">{{ s.owner.displayName }}</div>
              <div class="muted small">{{ label[s.permission] | t }}</div>
            </div>
            <div class="actions">
              @if (view.viewed()?.ownerId === s.owner.id) {
                <span class="muted small current">{{ 'Affiché' | t }}</span>
              } @else {
                <button type="button" class="btn ghost" (click)="open(s)">{{ 'Consulter' | t }}</button>
              }
              @if (confirmId() === s.id) {
                <button type="button" class="btn ghost danger-text" [disabled]="busy()" (click)="remove(s)">{{ 'Confirmer' | t }}</button>
              } @else {
                <button type="button" class="btn ghost danger-text" (click)="confirmId.set(s.id)">{{ 'Quitter' | t }}</button>
              }
            </div>
          </div>
        }
      </div>
    }

    @if (sent().length) {
      <h3 class="sub">{{ 'Demandes envoyées' | t }}</h3>
      <div class="list">
        @for (s of sent(); track s.id) {
          <div class="list-row share">
            <div class="info">
              <div class="who">{{ s.owner.displayName }}</div>
              <div class="muted small">{{ s.owner.email }} · {{ 'en attente' | t }}</div>
            </div>
            <div class="actions">
              <button type="button" class="btn ghost danger-text" [disabled]="busy()" (click)="remove(s)">{{ 'Annuler' | t }}</button>
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .intro {
      margin: 0 0 14px;
      font-size: 15px;
    }
    .sub {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-2);
      text-transform: uppercase;
      margin: 18px 16px 6px;
    }
    .share {
      cursor: default;
      align-items: flex-start;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .who {
      font-weight: 600;
    }
    .small {
      font-size: 13px;
      overflow-wrap: anywhere;
    }
    .compact {
      margin-top: 8px;
      padding: 8px 10px;
      font-size: 15px;
    }
    .actions {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      flex: none;
    }
    .actions .btn {
      padding: 6px 4px;
    }
    .danger-text {
      color: var(--bad);
    }
    .current {
      padding: 6px 4px;
    }
    .ok-banner {
      background: rgba(48, 209, 88, 0.15);
      color: #7ee2a0;
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 15px;
      margin-bottom: 14px;
    }
  `,
})
export class SharingSection {
  /** false dans une feuille qui porte déjà le titre. */
  readonly showTitle = input(true);
  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);
  private readonly router = inject(Router);
  protected readonly view = inject(ViewContext);

  protected readonly permissions = PERMISSIONS;
  protected readonly label = LABEL;

  private readonly overview = signal<SharesOverview>({ incoming: [], outgoing: [] });
  protected readonly received = computed(() => this.overview().incoming.filter(s => s.status === 'pending'));
  protected readonly viewers = computed(() => this.overview().incoming.filter(s => s.status === 'accepted'));
  protected readonly visible = computed(() => this.overview().outgoing.filter(s => s.status === 'accepted'));
  protected readonly sent = computed(() => this.overview().outgoing.filter(s => s.status === 'pending'));

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly confirmId = signal<string | null>(null);

  protected email = '';
  protected wanted: SharePermission = 'read';
  protected readonly accessLevelLabel = "Niveau d'accès";
  /** Niveau choisi pour chaque demande reçue, initialisé avec le niveau demandé. */
  protected grant: Record<string, SharePermission> = {};

  constructor() {
    this.load();
  }

  protected request(): void {
    const email = this.email.trim();
    this.run(this.api.requestShare(email, this.wanted), tr('Demande envoyée à {email}. Elle apparaîtra ici une fois acceptée.', { email }), () => {
      this.email = '';
      this.wanted = 'read';
    });
  }

  protected accept(s: Share): void {
    this.run(this.api.acceptShare(s.id, this.grant[s.id] ?? s.permission), tr('{name} a maintenant accès à votre suivi.', { name: s.viewer.displayName }));
  }

  protected setPermission(s: Share, permission: SharePermission): void {
    this.run(this.api.setSharePermission(s.id, permission), tr('Accès de {name} : {level}.', { name: s.viewer.displayName, level: tr(LABEL[permission]).toLowerCase() }));
  }

  /** Refuser, retirer, quitter ou annuler : dans tous les cas la ligne de partage disparaît. */
  protected remove(s: Share): void {
    const leavingViewed = this.view.viewed()?.ownerId === s.owner.id;
    this.run(this.api.deleteShare(s.id), null, () => {
      if (leavingViewed) this.store.viewProfile(null);
    });
  }

  protected open(s: Share): void {
    this.store.viewProfile({ ownerId: s.owner.id, displayName: s.owner.displayName, permission: s.permission });
    this.router.navigateByUrl('/summary');
  }

  private run(call: Observable<unknown>, notice: string | null, done?: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    call.subscribe({
      next: () => {
        done?.();
        this.confirmId.set(null);
        this.notice.set(notice);
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(describeError(err));
        // Le niveau affiché doit refléter le serveur après un échec.
        this.load();
      },
    });
  }

  private load(): void {
    this.api.getShares().subscribe({
      next: o => {
        for (const s of o.incoming) this.grant[s.id] ??= s.permission;
        this.overview.set(o);
        this.store.pendingShareRequests.set(o.incoming.filter(s => s.status === 'pending').length);
        this.busy.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(describeError(err));
      },
    });
  }
}
