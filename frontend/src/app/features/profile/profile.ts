import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Goals } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { LANGUAGES, Lang, TPipe, lang, tr } from '../../core/i18n/i18n';
import { TrackingStore } from '../../core/tracking-store';
import { fmt, formatDayFull, n0, n1 } from '../../core/util/dates';
import { ViewContext } from '../../core/view-context';
import { Sheet } from '../../shared/sheet';
import { describeError } from '../auth/auth-page';
import { GoalsDraft, draftFrom, toUpsert } from '../onboarding/goals-draft';
import { ApiKeysSection } from './api-keys-section';
import { SharingSection } from './sharing-section';

interface GoalField {
  key: keyof GoalsDraft;
  label: string;
  unit: string;
  color?: string;
  step?: string;
  decimals?: number;
}

/** Objectifs du jour (les anneaux et les barres du Résumé). */
const DAILY: GoalField[] = [
  { key: 'dailyCaloriesMax', label: 'Calories max / jour', unit: 'kcal', color: 'var(--c-calories)' },
  { key: 'activeCaloriesGoal', label: 'Objectif actives', unit: 'kcal', color: 'var(--c-burned)' },
  { key: 'stepsGoal', label: 'Objectif de pas', unit: 'pas', color: 'var(--c-steps)' },
  { key: 'proteinMinG', label: 'Protéines min', unit: 'g', color: 'var(--c-protein)' },
  { key: 'fiberMinG', label: 'Fibres min', unit: 'g', color: 'var(--c-fiber)' },
  { key: 'carbsMaxG', label: 'Glucides max', unit: 'g', color: 'var(--c-carbs)' },
  { key: 'fatMaxG', label: 'Lipides max', unit: 'g', color: 'var(--c-fat)' },
];

/** Corps et repères de la courbe de poids. */
const BODY: GoalField[] = [
  { key: 'initialWeightKg', label: 'Poids de départ', unit: 'kg', step: '0.1', decimals: 1 },
  { key: 'targetWeightKg', label: 'Poids visé', unit: 'kg', step: '0.1', decimals: 1 },
  { key: 'heightCm', label: 'Taille', unit: 'cm' },
  { key: 'maintenanceCalories', label: 'Dépense hors sport', unit: 'kcal' },
];

type SectionId = 'account' | 'goals' | 'sharing' | 'claude' | 'security';

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'account', label: 'Compte' },
  { id: 'goals', label: 'Objectifs' },
  { id: 'sharing', label: 'Partage' },
  { id: 'claude', label: 'Claude' },
  { id: 'security', label: 'Sécurité' },
];

/**
 * Profil façon Réglages iOS : carte d'identité, préférences (langue), objectifs en lecture
 * avec édition dans une feuille, partage, accès Claude, sécurité repliée et déconnexion.
 */
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ApiKeysSection, SharingSection, Sheet, TPipe],
  template: `
    <main class="page">
      <h1 class="large-title">{{ 'Profil' | t }}</h1>

      <nav class="jump" [attr.aria-label]="'Sections du profil' | t">
        @for (s of sections; track s.id) {
          <button type="button" class="jump-chip" (click)="scrollTo(s.id)">{{ s.label | t }}</button>
        }
      </nav>

      <!-- Carte d'identité -->
      <section id="account" class="card me rise">
        <div class="avatar" aria-hidden="true">{{ initials() }}</div>
        <div class="who">
          @if (editingName()) {
            <form class="name-form" (ngSubmit)="saveName()">
              <input
                class="input"
                name="displayName"
                [(ngModel)]="nameDraft"
                maxlength="100"
                required
                autocomplete="given-name"
                [attr.aria-label]="'Prénom' | t"
              />
              <div class="name-actions">
                <button type="button" class="btn ghost" (click)="editingName.set(false)">{{ 'Annuler' | t }}</button>
                <button type="submit" class="btn ghost strong" [disabled]="!nameDraft.trim() || savingName()">{{ 'OK' | t }}</button>
              </div>
            </form>
          } @else {
            <div class="name-row">
              <span class="name">{{ auth.user()?.displayName }}</span>
              <button type="button" class="edit" (click)="startEditName()" [attr.aria-label]="'Modifier le nom' | t">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
              </button>
            </div>
          }
          <div class="muted email">{{ auth.user()?.email }}</div>
          @if (memberSince(); as since) {
            <div class="since">{{ 'Membre depuis {date}' | t: { date: since } }}</div>
          }
        </div>
      </section>
      @if (nameError()) {
        <div class="error-banner gap" role="alert">{{ nameError() }}</div>
      }

      <!-- Préférences -->
      <h2 class="group-title">{{ 'Langue' | t }}</h2>
      <div class="list" role="radiogroup" [attr.aria-label]="'Langue de l’application' | t">
        @for (l of languages; track l.value) {
          <button
            type="button"
            class="list-row lang"
            role="radio"
            [attr.aria-checked]="l.value === lang()"
            [disabled]="savingLang()"
            (click)="chooseLanguage(l.value)"
          >
            <span class="code" [class]="'code ' + l.value" aria-hidden="true">{{ l.code }}</span>
            <span class="grow">
              {{ l.label }}
              @if ((l.name | t) !== l.label) {
                <small class="muted">{{ l.name | t }}</small>
              }
            </span>
            @if (l.value === lang()) {
              <svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            }
          </button>
        }
      </div>
      <p class="footnote">{{ 'La langue est enregistrée sur votre compte : elle vous suit sur le web et sur mobile.' | t }}</p>

      <!-- Objectifs -->
      <h2 id="goals" class="section-title">
        {{ 'Objectifs' | t }}
        @if (!view.isOther() && store.goals()) {
          <button type="button" class="btn ghost" (click)="openGoals()">{{ 'Modifier' | t }}</button>
        }
      </h2>
      @if (goalsMsg() && !editingGoals()) {
        <div class="ok-banner" role="status">{{ goalsMsg() }}</div>
      }
      @if (view.viewed(); as v) {
        <section class="card">
          <p class="muted note">{{ 'Vous consultez le suivi de {name}. Revenez au vôtre pour modifier vos objectifs.' | t: { name: v.displayName } }}</p>
          <button type="button" class="btn secondary" (click)="store.viewProfile(null)">{{ 'Revenir à mon suivi' | t }}</button>
        </section>
      } @else if (store.goals(); as g) {
        <h3 class="group-title">{{ 'Chaque jour' | t }}</h3>
        <div class="list">
          @for (f of daily; track f.key) {
            <button type="button" class="list-row goal" (click)="openGoals()">
              <i class="swatch" [style.background]="f.color"></i>
              <span class="grow">{{ f.label | t }}</span>
              <span class="value">{{ show(g, f) }}</span>
              <span class="chev" aria-hidden="true">›</span>
            </button>
          }
        </div>
        <h3 class="group-title">{{ 'Corps' | t }}</h3>
        <div class="list">
          @for (f of body; track f.key) {
            <button type="button" class="list-row goal" (click)="openGoals()">
              <span class="grow">{{ f.label | t }}</span>
              <span class="value">{{ show(g, f) }}</span>
              <span class="chev" aria-hidden="true">›</span>
            </button>
          }
          <button type="button" class="list-row goal" (click)="openGoals()">
            <span class="grow">{{ 'Début du régime' | t }}</span>
            <span class="value">{{ startDate(g) }}</span>
            <span class="chev" aria-hidden="true">›</span>
          </button>
        </div>
      } @else {
        <section class="card skeleton"></section>
      }

      <div id="sharing"><app-sharing-section /></div>

      <div id="claude"><app-api-keys-section /></div>

      <!-- Sécurité -->
      <h2 id="security" class="section-title">{{ 'Sécurité' | t }}</h2>
      <div class="list">
        <button type="button" class="list-row" [attr.aria-expanded]="pwdOpen()" (click)="togglePassword()">
          <span class="icon-tile" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
          </span>
          <span class="grow">{{ 'Changer le mot de passe' | t }}</span>
          <span class="chev" [class.open]="pwdOpen()" aria-hidden="true">›</span>
        </button>
      </div>
      @if (pwdMsg() && !pwdOpen()) {
        <div class="ok-banner gap" role="status">{{ pwdMsg() }}</div>
      }
      @if (pwdOpen()) {
        <form class="card pwd" animate.enter="unfold" (ngSubmit)="changePassword()" #pf="ngForm">
          @if (pwdMsg()) {
            <div [class]="pwdOk() ? 'ok-banner' : 'error-banner'" role="status">{{ pwdMsg() }}</div>
          }
          <label class="field">
            <span>{{ 'Mot de passe actuel' | t }}</span>
            <input class="input" [type]="showPwd() ? 'text' : 'password'" name="cur" [(ngModel)]="currentPwd" required autocomplete="current-password" />
          </label>
          <label class="field">
            <span>{{ 'Nouveau mot de passe' | t }}</span>
            <input class="input" [type]="showPwd() ? 'text' : 'password'" name="new" [(ngModel)]="newPwd" required minlength="8" autocomplete="new-password" />
            <small class="hint">{{ '8 caractères minimum, avec au moins une lettre et un chiffre.' | t }}</small>
          </label>
          <label class="toggle-row">
            <input type="checkbox" [checked]="showPwd()" (change)="showPwd.set(!showPwd())" />
            <span>{{ 'Afficher les mots de passe' | t }}</span>
          </label>
          <button class="btn" type="submit" [disabled]="pf.invalid || savingPwd()">{{ 'Changer le mot de passe' | t }}</button>
          <p class="muted small">{{ 'Vos autres sessions seront déconnectées.' | t }}</p>
        </form>
      }

      <div class="list logout">
        @if (confirmLogout()) {
          <div class="list-row confirm">
            <span class="grow">{{ 'Se déconnecter de cet appareil ?' | t }}</span>
            <button type="button" class="btn ghost" (click)="confirmLogout.set(false)">{{ 'Annuler' | t }}</button>
            <button type="button" class="btn ghost danger-text" (click)="logout()">{{ 'Se déconnecter' | t }}</button>
          </div>
        } @else {
          <button type="button" class="list-row" (click)="confirmLogout.set(true)"><span class="danger">{{ 'Se déconnecter' | t }}</span></button>
        }
      </div>
    </main>

    @if (editingGoals() && draft(); as d) {
      <app-sheet [title]="'Objectifs' | t" (closed)="editingGoals.set(false)">
        <button sheet-action type="button" class="btn ghost strong" [disabled]="savingGoals()" (click)="saveGoals(d)">{{ 'OK' | t }}</button>
        <form (ngSubmit)="saveGoals(d)">
          @if (goalsError()) {
            <div class="error-banner" role="alert">{{ goalsError() }}</div>
          }
          <h3 class="group-title first">{{ 'Chaque jour' | t }}</h3>
          <div class="grid-2">
            @for (f of daily; track f.key) {
              <label class="field">
                <span><i class="swatch" [style.background]="f.color"></i>{{ f.label | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" [attr.step]="f.step ?? '1'" [name]="f.key" [(ngModel)]="d[f.key]" placeholder="—" />
                  <em>{{ f.unit | t }}</em>
                </div>
              </label>
            }
          </div>
          <h3 class="group-title">{{ 'Corps' | t }}</h3>
          <div class="grid-2">
            @for (f of body; track f.key) {
              <label class="field">
                <span>{{ f.label | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" [attr.step]="f.step ?? '1'" [name]="f.key" [(ngModel)]="d[f.key]" placeholder="—" />
                  <em>{{ f.unit | t }}</em>
                </div>
              </label>
            }
            <label class="field">
              <span>{{ 'Début du régime' | t }}</span>
              <input class="input" type="date" name="startDate" [(ngModel)]="d.startDate" />
            </label>
          </div>
          <p class="muted small">{{ 'La dépense hors sport sert à estimer votre déficit.' | t }}</p>
          <button class="btn" type="submit" [disabled]="savingGoals()">{{ (savingGoals() ? 'Enregistrement…' : 'Enregistrer les objectifs') | t }}</button>
        </form>
      </app-sheet>
    }
  `,
  styles: `
    .jump {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      scrollbar-width: none;
      margin: 6px -16px 4px;
      padding: 4px 16px;
    }
    .jump::-webkit-scrollbar {
      display: none;
    }
    .jump-chip {
      appearance: none;
      flex: none;
      border: 0;
      border-radius: 999px;
      padding: 7px 14px;
      background: var(--surface);
      color: var(--text);
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      transition:
        background 0.2s,
        transform 0.25s var(--spring);
    }
    .jump-chip:active {
      transform: scale(0.95);
      background: var(--surface-2);
    }
    .me {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-top: 10px;
      scroll-margin-top: 24px;
      background:
        radial-gradient(circle at 0% 0%, rgba(191, 90, 242, 0.22), transparent 55%),
        radial-gradient(circle at 100% 100%, rgba(94, 92, 230, 0.18), transparent 60%),
        var(--surface);
    }
    .avatar {
      flex: none;
      width: 68px;
      height: 68px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: 0.5px;
      background: linear-gradient(135deg, #5e5ce6, #bf5af2);
      box-shadow: 0 6px 20px rgba(140, 90, 240, 0.35);
    }
    .who {
      flex: 1;
      min-width: 0;
    }
    .name-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .name {
      font-size: 22px;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .edit {
      appearance: none;
      border: 0;
      background: var(--surface-2);
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      cursor: pointer;
      flex: none;
    }
    .edit svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: var(--accent);
      stroke-width: 2;
      stroke-linejoin: round;
    }
    .email {
      font-size: 15px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .since {
      font-size: 13px;
      color: var(--text-3);
      margin-top: 4px;
    }
    .name-form .input {
      padding: 9px 12px;
    }
    .name-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }
    .strong {
      font-weight: 600;
    }
    .group-title {
      font-size: 13px;
      font-weight: 400;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--text-2);
      margin: 22px 16px 7px;
    }
    .group-title.first {
      margin-top: 4px;
    }
    .footnote {
      font-size: 13px;
      color: var(--text-2);
      margin: 7px 16px 0;
    }
    .section-title {
      scroll-margin-top: 24px;
    }
    #sharing,
    #claude {
      scroll-margin-top: 24px;
    }
    .grow {
      flex: 1;
      min-width: 0;
    }
    .code {
      flex: none;
      width: 30px;
      height: 30px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.4px;
      color: #fff;
    }
    .code.fr {
      background: linear-gradient(135deg, #0a84ff, #5e5ce6);
    }
    .code.en {
      background: linear-gradient(135deg, #ff375f, #bf5af2);
    }
    .lang small {
      display: block;
      font-size: 13px;
    }
    .check {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: var(--accent);
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .goal .value {
      color: var(--text-2);
      font-variant-numeric: tabular-nums;
    }
    .chev {
      color: var(--text-3);
      font-size: 20px;
      transition: transform 0.3s var(--spring);
    }
    .chev.open {
      transform: rotate(90deg);
    }
    .icon-tile {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      background: #636366;
      flex: none;
    }
    .icon-tile svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: #fff;
      stroke-width: 1.8;
    }
    .pwd {
      margin-top: 10px;
    }
    .hint {
      display: block;
      color: var(--text-3);
      font-size: 12px;
      margin: 6px 4px 0;
    }
    .toggle-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      color: var(--text-2);
      margin: 0 4px 14px;
      cursor: pointer;
    }
    .toggle-row input {
      width: 18px;
      height: 18px;
      accent-color: var(--accent);
    }
    .small {
      font-size: 13px;
      margin: 10px 4px 0;
    }
    .note {
      margin: 0 0 14px;
      font-size: 15px;
    }
    .gap {
      margin-top: 10px;
    }
    .logout {
      margin-top: 32px;
    }
    .confirm {
      cursor: default;
      flex-wrap: wrap;
    }
    .danger {
      color: var(--bad);
      width: 100%;
      text-align: center;
    }
    .danger-text {
      color: var(--bad);
    }
    .ok-banner {
      background: rgba(48, 209, 88, 0.15);
      color: #7ee2a0;
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 15px;
      margin-bottom: 14px;
    }
    .skeleton {
      height: 200px;
      animation: pulse 1.2s ease-in-out infinite alternate;
    }
    @keyframes pulse {
      to {
        opacity: 0.5;
      }
    }
    .unfold {
      animation: unfold 0.4s var(--spring) both;
    }
    @keyframes unfold {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
    }
  `,
})
export class Profile {
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(TrackingStore);
  protected readonly view = inject(ViewContext);

  protected readonly daily = DAILY;
  protected readonly body = BODY;
  protected readonly sections = SECTIONS;
  protected readonly languages = LANGUAGES;
  protected readonly lang = lang;

  protected readonly draft = signal<GoalsDraft | null>(null);
  protected readonly editingGoals = signal(false);
  protected readonly savingGoals = signal(false);
  protected readonly goalsMsg = signal<string | null>(null);
  protected readonly goalsError = signal<string | null>(null);

  protected readonly editingName = signal(false);
  protected readonly savingName = signal(false);
  protected readonly nameError = signal<string | null>(null);
  protected nameDraft = '';

  protected readonly savingLang = signal(false);

  protected readonly pwdOpen = signal(false);
  protected readonly showPwd = signal(false);
  protected readonly savingPwd = signal(false);
  protected readonly pwdMsg = signal<string | null>(null);
  protected readonly pwdOk = signal(false);
  protected currentPwd = '';
  protected newPwd = '';

  protected readonly confirmLogout = signal(false);

  /** Deux initiales au plus : « Marie Curie » → « MC ». */
  protected readonly initials = computed(() => {
    const parts = (this.auth.user()?.displayName ?? '?').trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map(p => p.charAt(0).toUpperCase())
      .join('');
  });
  protected readonly memberSince = computed(() => {
    const created = this.auth.user()?.createdAt;
    return created ? fmt({ month: 'long', year: 'numeric' }).format(new Date(created)) : null;
  });

  constructor() {
    this.store.loadGoals(true);
    // Brouillon = ses propres objectifs ; aucun pendant la consultation d'un autre suivi.
    effect(() => {
      const g = this.store.goals();
      if (this.view.isOther() || !g) this.editingGoals.set(false);
    });
  }

  protected show(g: Goals, f: GoalField): string {
    const v = g[f.key as keyof Goals] as number | null;
    if (v == null) return '—';
    return `${f.decimals ? n1(v) : n0(v)} ${tr(f.unit)}`;
  }

  protected startDate = (g: Goals) => formatDayFull(g.startDate);

  protected scrollTo(id: SectionId): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected startEditName(): void {
    this.nameDraft = this.auth.user()?.displayName ?? '';
    this.nameError.set(null);
    this.editingName.set(true);
  }

  protected saveName(): void {
    const name = this.nameDraft.trim();
    if (!name) return;
    this.savingName.set(true);
    this.auth.updateProfile({ displayName: name }).subscribe({
      next: () => {
        this.savingName.set(false);
        this.editingName.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.savingName.set(false);
        this.nameError.set(describeError(err));
      },
    });
  }

  /** La langue change tout de suite ; l'enregistrement sur le compte suit en arrière-plan. */
  protected chooseLanguage(value: Lang): void {
    if (value === lang()) return;
    this.savingLang.set(true);
    this.auth.updateProfile({ language: value }).subscribe({
      next: () => this.savingLang.set(false),
      error: () => this.savingLang.set(false),
    });
  }

  protected openGoals(): void {
    if (this.view.isOther()) return;
    this.draft.set(draftFrom(this.store.goals()));
    this.goalsError.set(null);
    this.goalsMsg.set(null);
    this.editingGoals.set(true);
  }

  protected saveGoals(d: GoalsDraft): void {
    this.savingGoals.set(true);
    this.goalsError.set(null);
    this.store.saveGoals(toUpsert(d)).subscribe({
      next: () => {
        this.savingGoals.set(false);
        this.editingGoals.set(false);
        this.goalsMsg.set(tr('Objectifs mis à jour.'));
      },
      error: (err: HttpErrorResponse) => {
        this.savingGoals.set(false);
        this.goalsError.set(describeError(err));
      },
    });
  }

  protected togglePassword(): void {
    this.pwdOpen.update(o => !o);
    if (this.pwdOpen()) this.pwdMsg.set(null);
  }

  protected changePassword(): void {
    this.pwdMsg.set(null);
    this.savingPwd.set(true);
    this.auth.changePassword(this.currentPwd, this.newPwd).subscribe({
      next: () => {
        this.savingPwd.set(false);
        this.pwdOk.set(true);
        this.pwdMsg.set(tr('Mot de passe modifié.'));
        this.currentPwd = '';
        this.newPwd = '';
        this.pwdOpen.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.savingPwd.set(false);
        this.pwdOk.set(false);
        this.pwdMsg.set(describeError(err));
      },
    });
  }

  protected logout(): void {
    this.store.reset();
    this.auth.logout();
  }
}
