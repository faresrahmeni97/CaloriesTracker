import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LANGUAGES, Lang, TPipe, lang, tr } from '../../core/i18n/i18n';
import { TrackingStore } from '../../core/tracking-store';
import { fmt, n0 } from '../../core/util/dates';
import { ViewContext } from '../../core/view-context';
import { ActivityRings, Ring } from '../../shared/activity-rings';
import { Sheet } from '../../shared/sheet';
import { describeError } from '../auth/auth-page';
import { GoalsDraft, draftFrom, toUpsert } from '../onboarding/goals-draft';
import { ApiKeysSection } from './api-keys-section';
import { SharingSection } from './sharing-section';
import { AccountSwitcher } from '../../shared/account-switcher';

interface GoalField {
  key: keyof GoalsDraft;
  label: string;
  unit: string;
  color?: string;
  step?: string;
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
  { key: 'initialWeightKg', label: 'Poids de départ', unit: 'kg', step: '0.1' },
  { key: 'targetWeightKg', label: 'Poids visé', unit: 'kg', step: '0.1' },
  { key: 'heightCm', label: 'Taille', unit: 'cm' },
  { key: 'maintenanceCalories', label: 'Dépense hors sport', unit: 'kcal' },
];

const BANNER_RINGS: Ring[] = [
  { key: 'k', label: 'Calories', value: 0.86, goal: 1, color: '#fa114f', colorEnd: '#ff4f7e' },
  { key: 'p', label: 'Protéines', value: 0.7, goal: 1, color: '#5fb000', colorEnd: '#a6ff00' },
  { key: 'f', label: 'Fibres', value: 0.52, goal: 1, color: '#0a9fd0', colorEnd: '#3fd0ff' },
];

type SheetId = 'account' | 'goals' | 'sharing' | 'claude' | 'language' | 'password' | 'logout';

/**
 * Profil façon écran de réglages : carte d'identité, bannière Claude, puis des listes de lignes
 * (icône, libellé, valeur, chevron) qui ouvrent chacune une feuille.
 */
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ApiKeysSection, SharingSection, Sheet, ActivityRings, TPipe, AccountSwitcher],
  template: `
    <main class="page">
      <header class="page-head">
        <h1 class="large-title">{{ 'Profil' | t }}</h1>
        <app-account-switcher />
      </header>

      @if (view.viewed(); as v) {
        <section class="card viewing">
          <p class="muted">{{ 'Vous consultez le suivi de {name}. Revenez au vôtre pour modifier vos objectifs.' | t: { name: v.displayName } }}</p>
          <button type="button" class="btn secondary" (click)="store.viewProfile(null)">{{ 'Revenir à mon suivi' | t }}</button>
        </section>
      }

      @if (notice()) {
        <div class="ok-banner" role="status">{{ notice() }}</div>
      }

      <!-- Carte d'identité -->
      <button type="button" class="card me pressable rise" (click)="open('account')" [attr.aria-label]="'Compte' | t">
        <span class="avatar" aria-hidden="true">{{ initials() }}</span>
        <span class="who">
          <span class="name">{{ auth.user()?.displayName }}</span>
          <span class="email">{{ auth.user()?.email }}</span>
        </span>
        <span class="chev" aria-hidden="true">›</span>
      </button>

      <!-- Bannière mise en avant -->
      <button type="button" class="banner pressable rise" style="animation-delay: 60ms" (click)="open('claude')">
        <span class="banner-text">
          <span class="banner-title">{{ 'Suivi avec Claude' | t }}</span>
          <span class="banner-sub">{{ 'Collez ou dictez vos repas : Claude remplit vos journées à votre place.' | t }}</span>
        </span>
        <app-activity-rings class="banner-rings" [data]="bannerRings" [size]="84" aria-hidden="true" />
      </button>

      <h2 class="group-title">{{ 'Réglages généraux' | t }}</h2>
      <div class="list">
        <button type="button" class="list-row" [disabled]="view.isOther()" (click)="open('goals')">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></svg>
          <span class="grow">{{ 'Objectifs' | t }}</span>
          <span class="value">{{ goalsValue() }}</span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button type="button" class="list-row" (click)="open('sharing')">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5" /><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.4c1.6.7 2.6 2.3 3 4.6" />
          </svg>
          <span class="grow">{{ 'Partage' | t }}</span>
          @if (store.pendingShareRequests() > 0) {
            <span class="count" [attr.aria-label]="'{n} demande(s) de partage' | t: { n: store.pendingShareRequests() }">{{ store.pendingShareRequests() }}</span>
          }
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button type="button" class="list-row" (click)="open('claude')">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2z" /></svg>
          <span class="grow">{{ 'Accès Claude (MCP)' | t }}</span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button type="button" class="list-row" (click)="open('language')">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z" />
          </svg>
          <span class="grow">{{ 'Langue' | t }}</span>
          <span class="value">{{ currentLanguage() }}</span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      </div>

      <h2 class="group-title">{{ 'Trophées' | t }}</h2>
      <div class="list">
        <a class="list-row" routerLink="/showcase">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" /><path d="M10 8.6v6.8l5.4-3.4z" />
          </svg>
          <span class="grow">{{ 'Vitrine des animations' | t }}</span>
          <span class="chev" aria-hidden="true">›</span>
        </a>
      </div>

      <h2 class="group-title">{{ 'Compte et sécurité' | t }}</h2>
      <div class="list">
        <button type="button" class="list-row" (click)="open('password')">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
          <span class="grow">{{ 'Changer le mot de passe' | t }}</span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button type="button" class="list-row" (click)="open('logout')">
          <svg class="ic bad" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></svg>
          <span class="grow danger">{{ 'Se déconnecter' | t }}</span>
        </button>
      </div>
      <p class="footnote">{{ 'Vos objectifs et votre langue vous suivent sur le web et sur mobile.' | t }}</p>
    </main>

    @switch (sheet()) {
      @case ('account') {
        <app-sheet [title]="'Compte' | t" (closed)="close()">
          <button sheet-action type="button" class="btn ghost strong" [disabled]="!nameDraft.trim() || busy()" (click)="saveName()">{{ 'OK' | t }}</button>
          <div class="account-head">
            <span class="avatar big" aria-hidden="true">{{ initials() }}</span>
            @if (memberSince(); as since) {
              <span class="muted small">{{ 'Membre depuis {date}' | t: { date: since } }}</span>
            }
          </div>
          @if (error()) {
            <div class="error-banner" role="alert">{{ error() }}</div>
          }
          <form (ngSubmit)="saveName()">
            <label class="field">
              <span>{{ 'Prénom' | t }}</span>
              <input class="input" name="displayName" [(ngModel)]="nameDraft" maxlength="100" required autocomplete="given-name" />
            </label>
            <label class="field">
              <span>{{ 'Email' | t }}</span>
              <input class="input" name="email" [value]="auth.user()?.email ?? ''" readonly />
            </label>
            <button class="btn" type="submit" [disabled]="!nameDraft.trim() || busy()">{{ (busy() ? 'Enregistrement…' : 'Enregistrer') | t }}</button>
          </form>
        </app-sheet>
      }
      @case ('goals') {
        @if (draft(); as d) {
          <app-sheet [title]="'Objectifs' | t" (closed)="close()">
            <button sheet-action type="button" class="btn ghost strong" [disabled]="busy()" (click)="saveGoals(d)">{{ 'OK' | t }}</button>
            <form (ngSubmit)="saveGoals(d)">
              @if (error()) {
                <div class="error-banner" role="alert">{{ error() }}</div>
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
              <button class="btn" type="submit" [disabled]="busy()">{{ (busy() ? 'Enregistrement…' : 'Enregistrer les objectifs') | t }}</button>
            </form>
          </app-sheet>
        }
      }
      @case ('sharing') {
        <app-sheet [title]="'Partage' | t" [cancelLabel]="'Fermer' | t" (closed)="close()">
          <app-sharing-section [showTitle]="false" />
        </app-sheet>
      }
      @case ('claude') {
        <app-sheet [title]="'Accès Claude (MCP)' | t" [cancelLabel]="'Fermer' | t" (closed)="close()">
          <app-api-keys-section [showTitle]="false" />
        </app-sheet>
      }
      @case ('language') {
        <app-sheet [title]="'Langue' | t" [cancelLabel]="'Fermer' | t" (closed)="close()">
          <div class="list" role="radiogroup" [attr.aria-label]="'Langue de l’application' | t">
            @for (l of languages; track l.value) {
              <button type="button" class="list-row" role="radio" [attr.aria-checked]="l.value === lang()" (click)="chooseLanguage(l.value)">
                <span [class]="'code ' + l.value" aria-hidden="true">{{ l.code }}</span>
                <span class="grow">
                  {{ l.label }}
                  @if ((l.name | t) !== l.label) {
                    <small class="muted sub">{{ l.name | t }}</small>
                  }
                </span>
                @if (l.value === lang()) {
                  <svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                }
              </button>
            }
          </div>
          <p class="footnote">{{ 'La langue est enregistrée sur votre compte : elle vous suit sur le web et sur mobile.' | t }}</p>
        </app-sheet>
      }
      @case ('password') {
        <app-sheet [title]="'Changer le mot de passe' | t" (closed)="close()">
          <form (ngSubmit)="changePassword()" #pf="ngForm">
            @if (error()) {
              <div class="error-banner" role="alert">{{ error() }}</div>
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
            <button class="btn" type="submit" [disabled]="pf.invalid || busy()">{{ 'Changer le mot de passe' | t }}</button>
            <p class="muted small">{{ 'Vos autres sessions seront déconnectées.' | t }}</p>
          </form>
        </app-sheet>
      }
      @case ('logout') {
        <app-sheet [title]="'Se déconnecter' | t" (closed)="close()">
          <p class="muted center">{{ 'Se déconnecter de cet appareil ?' | t }}</p>
          <button type="button" class="btn logout-btn" (click)="logout()">{{ 'Se déconnecter' | t }}</button>
        </app-sheet>
      }
    }
  `,
  styles: `
    .viewing {
      margin: 8px 0 4px;
    }
    .viewing p {
      margin: 0 0 14px;
      font-size: 15px;
    }
    .ok-banner {
      background: rgba(48, 209, 88, 0.15);
      color: #7ee2a0;
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 15px;
      margin: 10px 0 0;
    }
    button.card {
      appearance: none;
      border: 0;
      width: 100%;
      text-align: left;
      color: inherit;
    }
    .me {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-top: 12px;
    }
    .avatar {
      flex: none;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 22px;
      font-weight: 700;
      background: linear-gradient(135deg, #5e5ce6, #bf5af2);
      box-shadow: 0 6px 18px rgba(140, 90, 240, 0.3);
    }
    .avatar.big {
      width: 84px;
      height: 84px;
      font-size: 32px;
    }
    .who {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .name {
      font-size: 19px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .email {
      font-size: 14px;
      color: var(--text-2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .banner {
      appearance: none;
      border: 0;
      width: 100%;
      margin-top: 12px;
      display: flex;
      align-items: center;
      gap: 12px;
      text-align: left;
      color: #fff;
      border-radius: var(--radius);
      padding: 16px 14px 16px 18px;
      overflow: hidden;
      position: relative;
      background:
        radial-gradient(circle at 92% 50%, rgba(255, 255, 255, 0.16), transparent 45%),
        linear-gradient(120deg, #3a1d8f 0%, #7a2bb8 55%, #c2187a 100%);
    }
    .banner-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .banner-title {
      font-family: var(--font-rounded);
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.2px;
    }
    .banner-sub {
      font-size: 13px;
      line-height: 1.35;
      color: rgba(255, 255, 255, 0.82);
    }
    .banner-rings {
      flex: none;
      margin: -6px -4px -6px 0;
      filter: drop-shadow(0 4px 14px rgba(0, 0, 0, 0.35));
    }
    .group-title {
      font-size: 20px;
      font-weight: 700;
      margin: 26px 4px 10px;
    }
    h3.group-title {
      font-size: 13px;
      font-weight: 400;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--text-2);
      margin: 22px 4px 8px;
    }
    h3.group-title.first {
      margin-top: 4px;
    }
    a.list-row {
      color: inherit;
      text-decoration: none;
    }
    .list-row:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .ic {
      flex: none;
      width: 22px;
      height: 22px;
      fill: none;
      stroke: var(--text);
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .ic.bad {
      stroke: var(--bad);
    }
    .grow {
      flex: 1;
      min-width: 0;
    }
    .value {
      color: var(--text-2);
      font-size: 15px;
      font-variant-numeric: tabular-nums;
    }
    .count {
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 11px;
      background: var(--bad);
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      display: grid;
      place-items: center;
    }
    .chev {
      color: var(--text-3);
      font-size: 22px;
      line-height: 1;
    }
    .danger {
      color: var(--bad);
    }
    .footnote {
      font-size: 13px;
      color: var(--text-2);
      margin: 10px 16px 0;
    }
    .account-head {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      margin: 4px 0 18px;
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
    .sub {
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
    .strong {
      font-weight: 600;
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
    .center {
      text-align: center;
      margin: 4px 0 18px;
    }
    .input[readonly] {
      color: var(--text-2);
    }
    .logout-btn {
      background: var(--bad);
    }
  `,
})
export class Profile {
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(TrackingStore);
  protected readonly view = inject(ViewContext);

  protected readonly daily = DAILY;
  protected readonly body = BODY;
  protected readonly languages = LANGUAGES;
  protected readonly bannerRings = BANNER_RINGS;
  protected readonly lang = lang;

  protected readonly sheet = signal<SheetId | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly draft = signal<GoalsDraft | null>(null);
  protected readonly showPwd = signal(false);

  protected nameDraft = '';
  protected currentPwd = '';
  protected newPwd = '';

  /** Deux initiales au plus : « Marie Curie » → « MC ». */
  protected readonly initials = computed(() =>
    (this.auth.user()?.displayName ?? '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p.charAt(0).toUpperCase())
      .join(''),
  );
  protected readonly memberSince = computed(() => {
    const created = this.auth.user()?.createdAt;
    return created ? fmt({ month: 'long', year: 'numeric' }).format(new Date(created)) : null;
  });
  protected readonly currentLanguage = computed(() => LANGUAGES.find(l => l.value === lang())?.label ?? '');
  /** Aperçu dans la ligne : le plafond de calories, l'objectif qu'on regarde le plus. */
  protected readonly goalsValue = computed(() => {
    const g = this.store.goals();
    return g && !this.view.isOther() ? `${n0(g.dailyCaloriesMax)} kcal` : '';
  });

  constructor() {
    this.store.loadGoals(true);
    // Consultation d'un autre suivi : la feuille des objectifs n'a plus lieu d'être.
    effect(() => {
      if (this.view.isOther() && this.sheet() === 'goals') this.sheet.set(null);
    });
  }

  protected open(id: SheetId): void {
    this.error.set(null);
    this.notice.set(null);
    this.busy.set(false);
    if (id === 'account') this.nameDraft = this.auth.user()?.displayName ?? '';
    if (id === 'goals') {
      if (this.view.isOther()) return;
      this.draft.set(draftFrom(this.store.goals()));
    }
    if (id === 'password') {
      this.currentPwd = '';
      this.newPwd = '';
      this.showPwd.set(false);
    }
    this.sheet.set(id);
  }

  protected close(): void {
    this.sheet.set(null);
  }

  /** Fin d'une action réussie : la feuille se ferme, un message confirme. */
  private done(message?: string): void {
    this.busy.set(false);
    this.sheet.set(null);
    if (message) this.notice.set(message);
  }

  private fail(err: HttpErrorResponse): void {
    this.busy.set(false);
    this.error.set(describeError(err));
  }

  protected saveName(): void {
    const name = this.nameDraft.trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    this.auth.updateProfile({ displayName: name }).subscribe({ next: () => this.done(), error: e => this.fail(e) });
  }

  /** La langue change tout de suite ; l'enregistrement sur le compte suit en arrière-plan. */
  protected chooseLanguage(value: Lang): void {
    if (value !== lang()) this.auth.updateProfile({ language: value }).subscribe({ error: () => undefined });
    this.sheet.set(null);
  }

  protected saveGoals(d: GoalsDraft): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.store.saveGoals(toUpsert(d)).subscribe({ next: () => this.done(tr('Objectifs mis à jour.')), error: e => this.fail(e) });
  }

  protected changePassword(): void {
    this.busy.set(true);
    this.error.set(null);
    this.auth.changePassword(this.currentPwd, this.newPwd).subscribe({ next: () => this.done(tr('Mot de passe modifié.')), error: e => this.fail(e) });
  }

  protected logout(): void {
    this.sheet.set(null);
    this.store.reset();
    this.auth.logout();
  }
}
