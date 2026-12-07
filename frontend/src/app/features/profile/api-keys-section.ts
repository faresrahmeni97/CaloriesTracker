import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { TrackingApi } from '../../core/api/tracking-api';
import { ApiKey, CreatedApiKey } from '../../core/api/models';
import { describeError } from '../auth/auth-page';
import { TPipe, tr } from '../../core/i18n/i18n';
import { fmt } from '../../core/util/dates';

const EXPIRATIONS: { label: string; days: number | null }[] = [
  { label: '30 jours', days: 30 },
  { label: '90 jours', days: 90 },
  { label: '1 an', days: 365 },
  { label: 'Jamais', days: null },
];

const DATE = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const date = (iso: string) => fmt(DATE).format(new Date(iso));

/** Clés d'accès personnelles pour brancher Claude (serveur MCP) sur son compte. */
@Component({
  selector: 'app-api-keys-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TPipe],
  template: `
    @if (showTitle()) {
      <h2 class="section-title">{{ 'Accès Claude (MCP)' | t }}</h2>
    }
    <section class="card">
      <p class="muted intro">
        {{ "Une clé permet à Claude de lire et d'enregistrer vos journées, vos pesées et vos objectifs à votre place, depuis un client MCP. Elle donne accès à tout votre compte : ne la partagez pas." | t }}
      </p>

      <div class="field">
        <span>{{ 'Adresse du serveur' | t }}</span>
        <div class="copy-row">
          <code>{{ mcpUrl }}</code>
          <button type="button" class="btn ghost" (click)="copy('url', mcpUrl)">{{ (copied() === 'url' ? 'Copié' : 'Copier') | t }}</button>
        </div>
      </div>

      @if (error()) {
        <div class="error-banner" role="alert">{{ error() }}</div>
      }

      @if (created(); as c) {
        <div class="secret" role="status">
          <strong>{{ 'Clé « {name} » créée' | t: { name: c.key.name } }}</strong>
          <p class="muted small">{{ 'Copiez-la maintenant : elle ne sera plus jamais affichée.' | t }}</p>
          <div class="copy-row">
            <code>{{ c.secret }}</code>
            <button type="button" class="btn ghost" (click)="copy('secret', c.secret)">{{ (copied() === 'secret' ? 'Copié' : 'Copier') | t }}</button>
          </div>
          <p class="muted small">{{ 'Pour Claude Code :' | t }}</p>
          <div class="copy-row">
            <code>{{ command() }}</code>
            <button type="button" class="btn ghost" (click)="copy('command', command())">{{ (copied() === 'command' ? 'Copié' : 'Copier') | t }}</button>
          </div>
          <button type="button" class="btn secondary done" (click)="created.set(null)">{{ "J'ai copié la clé" | t }}</button>
        </div>
      }

      @if (adding()) {
        <form class="new" (ngSubmit)="create()">
          <label class="field">
            <span>{{ 'Nom' | t }}</span>
            <input class="input" name="keyName" [(ngModel)]="name" maxlength="60" placeholder="Claude Desktop" required autocomplete="off" />
          </label>
          <label class="field">
            <span>{{ 'Expiration' | t }}</span>
            <select class="input" name="keyExp" [(ngModel)]="expiresInDays">
              @for (e of expirations; track e.label) {
                <option [ngValue]="e.days">{{ e.label | t }}</option>
              }
            </select>
          </label>
          <div class="actions">
            <button type="button" class="btn secondary" (click)="adding.set(false)">{{ 'Annuler' | t }}</button>
            <button type="submit" class="btn" [disabled]="creating() || !name.trim()">{{ (creating() ? 'Création…' : 'Créer la clé') | t }}</button>
          </div>
        </form>
      } @else if (!created()) {
        <button type="button" class="btn secondary add" (click)="openForm()">{{ 'Nouvelle clé' | t }}</button>
      }
    </section>

    @if (keys().length) {
      <div class="list keys">
        @for (k of keys(); track k.id) {
          <div class="list-row key" [class.inactive]="!isActive(k)">
            <div class="info">
              <div class="key-name">{{ k.name }}</div>
              <div class="muted small">{{ status(k) }}</div>
            </div>
            @if (isActive(k)) {
              @if (confirmId() === k.id) {
                <button type="button" class="btn ghost danger-text" [disabled]="revoking()" (click)="revoke(k)">{{ 'Confirmer' | t }}</button>
              } @else {
                <button type="button" class="btn ghost danger-text" (click)="confirmId.set(k.id)">{{ 'Révoquer' | t }}</button>
              }
            }
          </div>
        }
      </div>
    } @else if (loaded()) {
      <p class="muted empty">{{ 'Aucune clé pour le moment.' | t }}</p>
    }
  `,
  styles: `
    .intro {
      margin: 0 0 14px;
      font-size: 15px;
    }
    .small {
      font-size: 13px;
      margin: 4px 0;
    }
    .copy-row {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--surface-2);
      border-radius: 10px;
      padding: 6px 6px 6px 12px;
    }
    .copy-row code {
      flex: 1;
      min-width: 0;
      font-size: 13px;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .copy-row .btn {
      flex: none;
      padding: 8px 10px;
    }
    .secret {
      background: rgba(48, 209, 88, 0.1);
      border-radius: 12px;
      padding: 14px;
      margin: 14px 0;
    }
    .done {
      margin-top: 12px;
    }
    .new {
      margin-top: 14px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 4px;
    }
    .add {
      margin-top: 14px;
    }
    .keys {
      margin-top: 12px;
    }
    .key {
      cursor: default;
    }
    .key.inactive .key-name {
      color: var(--text-2);
      text-decoration: line-through;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .key-name {
      font-weight: 600;
    }
    .danger-text {
      color: var(--bad);
      flex: none;
    }
    .empty {
      margin: 12px 4px 0;
      font-size: 14px;
    }
  `,
})
export class ApiKeysSection {
  /** false dans une feuille qui porte déjà le titre. */
  readonly showTitle = input(true);
  private readonly api = inject(TrackingApi);

  protected readonly mcpUrl = `${environment.apiUrl.replace(/\/+$/, '')}/mcp`;
  protected readonly expirations = EXPIRATIONS;

  protected readonly keys = signal<ApiKey[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly adding = signal(false);
  protected readonly creating = signal(false);
  protected readonly created = signal<CreatedApiKey | null>(null);
  protected readonly confirmId = signal<string | null>(null);
  protected readonly revoking = signal(false);
  protected readonly copied = signal<string | null>(null);

  protected readonly command = computed(
    () => `claude mcp add --transport http calories ${this.mcpUrl} --header "Authorization: Bearer ${this.created()?.secret ?? ''}"`,
  );

  protected name = '';
  protected expiresInDays: number | null = 90;

  constructor() {
    this.api.getApiKeys().subscribe({
      next: keys => {
        this.keys.set(keys);
        this.loaded.set(true);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(describeError(err));
        this.loaded.set(true);
      },
    });
  }

  protected openForm(): void {
    this.name = '';
    this.expiresInDays = 90;
    this.error.set(null);
    this.adding.set(true);
  }

  protected create(): void {
    this.creating.set(true);
    this.error.set(null);
    this.api.createApiKey({ name: this.name.trim(), expiresInDays: this.expiresInDays }).subscribe({
      next: created => {
        this.keys.update(list => [created.key, ...list]);
        this.created.set(created);
        this.creating.set(false);
        this.adding.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.creating.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected revoke(key: ApiKey): void {
    this.revoking.set(true);
    this.error.set(null);
    this.api.revokeApiKey(key.id).subscribe({
      next: () => {
        this.keys.update(list => list.map(k => (k.id === key.id ? { ...k, revokedAt: new Date().toISOString() } : k)));
        this.confirmId.set(null);
        this.revoking.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.revoking.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected isActive(k: ApiKey): boolean {
    return !k.revokedAt && (!k.expiresAt || new Date(k.expiresAt) > new Date());
  }

  protected status(k: ApiKey): string {
    const used = k.lastUsedAt ? tr('utilisée le {date}', { date: date(k.lastUsedAt) }) : tr('jamais utilisée');
    if (k.revokedAt) return `${k.prefix}… · ${tr('révoquée le {date}', { date: date(k.revokedAt) })}`;
    if (k.expiresAt && new Date(k.expiresAt) <= new Date()) return `${k.prefix}… · ${tr('expirée le {date}', { date: date(k.expiresAt) })}`;
    const expiry = k.expiresAt ? tr('expire le {date}', { date: date(k.expiresAt) }) : tr('sans expiration');
    return `${k.prefix}… · ${used} · ${expiry}`;
  }

  protected async copy(what: string, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(what);
      setTimeout(() => this.copied.set(null), 1800);
    } catch {
      // Presse-papiers refusé : le texte reste sélectionnable d'un clic.
    }
  }
}
