import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProblemDetails } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { TrackingStore } from '../../core/tracking-store';
import { ActivityRings, Ring } from '../../shared/activity-rings';
import { LANGUAGES, TPipe, lang, setLang, tr } from '../../core/i18n/i18n';

const DEMO_RINGS: Ring[] = [
  { key: 'k', label: 'Calories', value: 0.82, goal: 1, color: '#fa114f', colorEnd: '#ff4f7e' },
  { key: 'p', label: 'Protéines', value: 0.68, goal: 1, color: '#5fb000', colorEnd: '#a6ff00' },
  { key: 'f', label: 'Fibres', value: 0.55, goal: 1, color: '#0a9fd0', colorEnd: '#3fd0ff' },
];

@Component({
  selector: 'app-auth-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ActivityRings, TPipe],
  template: `
    <main class="wrap">
      <div class="hero rise">
        <app-activity-rings [data]="rings" [size]="120" />
        <h1 class="large-title">{{ (isRegister() ? 'Créer un compte' : 'Bon retour') | t }}</h1>
        <p class="subtitle">
          {{ (isRegister() ? 'Suivez vos calories, vos macros et votre poids, jour après jour.' : 'Connectez-vous pour retrouver vos anneaux.') | t }}
        </p>
      </div>

      <form class="rise" style="animation-delay: 80ms" (ngSubmit)="submit()" #f="ngForm">
        @if (error()) {
          <div class="error-banner" role="alert">{{ error() }}</div>
        }
        @if (isRegister()) {
          <label class="field">
            <span>{{ 'Prénom' | t }}</span>
            <input class="input" name="displayName" [(ngModel)]="displayName" required autocomplete="given-name" />
          </label>
        }
        <label class="field">
          <span>{{ 'Email' | t }}</span>
          <input class="input" type="email" name="email" [(ngModel)]="email" required autocomplete="email" />
        </label>
        <label class="field">
          <span>{{ 'Mot de passe' | t }}</span>
          <input
            class="input"
            type="password"
            name="password"
            [(ngModel)]="password"
            required
            [attr.minlength]="isRegister() ? 8 : null"
            [autocomplete]="isRegister() ? 'new-password' : 'current-password'"
          />
          @if (isRegister()) {
            <small class="hint">{{ '8 caractères minimum, avec au moins une lettre et un chiffre.' | t }}</small>
          }
        </label>

        <button class="btn" type="submit" [disabled]="loading() || f.invalid">
          {{ loading() ? '…' : ((isRegister() ? 'Continuer' : 'Se connecter') | t) }}
        </button>
      </form>

      <p class="switch">
        @if (isRegister()) {
          {{ 'Déjà un compte ?' | t }} <a routerLink="/login">{{ 'Se connecter' | t }}</a>
        } @else {
          {{ 'Pas encore de compte ?' | t }} <a routerLink="/register">{{ 'Créer un compte' | t }}</a>
        }
      </p>

      <div class="langs" role="group" [attr.aria-label]="'Langue' | t">
        @for (l of languages; track l.value) {
          <button type="button" [class.on]="l.value === lang()" [attr.aria-pressed]="l.value === lang()" (click)="setLang(l.value)">
            {{ l.label }}
          </button>
        }
      </div>
    </main>
  `,
  styles: `
    .wrap {
      max-width: 420px;
      margin: 0 auto;
      padding: calc(env(safe-area-inset-top) + 48px) 20px 40px;
    }
    .hero {
      text-align: center;
      margin-bottom: 24px;
    }
    .hero .large-title {
      margin-top: 20px;
    }
    .hint {
      display: block;
      color: var(--text-3);
      font-size: 12px;
      margin: 6px 4px 0;
    }
    .btn {
      margin-top: 8px;
    }
    .switch {
      text-align: center;
      color: var(--text-2);
      font-size: 15px;
      margin-top: 24px;
    }
    .langs {
      display: flex;
      justify-content: center;
      gap: 8px;
      margin-top: 28px;
    }
    .langs button {
      appearance: none;
      border: 0.5px solid var(--hairline);
      background: transparent;
      color: var(--text-2);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 14px;
      cursor: pointer;
      transition:
        background 0.2s,
        color 0.2s;
    }
    .langs button.on {
      background: var(--surface-2);
      color: var(--text);
      border-color: transparent;
    }
  `,
})
export class AuthPage {
  /** Fourni par les data de route. */
  readonly mode = input<'login' | 'register'>('login');

  private readonly auth = inject(AuthService);
  private readonly store = inject(TrackingStore);
  private readonly router = inject(Router);

  protected readonly rings = DEMO_RINGS;
  protected readonly languages = LANGUAGES;
  protected readonly lang = lang;
  protected readonly setLang = setLang;
  protected readonly isRegister = computed(() => this.mode() === 'register');
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected displayName = '';
  protected email = '';
  protected password = '';

  protected submit(): void {
    this.loading.set(true);
    this.error.set(null);
    this.store.reset();

    const call = this.isRegister()
      ? this.auth.register(this.displayName, this.email, this.password)
      : this.auth.login(this.email, this.password);

    call.subscribe({
      next: user => this.router.navigateByUrl(user.onboardingCompleted ? '/' : '/onboarding'),
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(describeError(err));
      },
    });
  }
}

export function describeError(err: HttpErrorResponse): string {
  if (err.status === 0) return tr("Impossible de joindre le serveur. Il démarre peut-être (plan gratuit) : réessayez dans quelques secondes.");
  if (err.status === 429) return tr('Trop de tentatives. Patientez une minute.');
  const p = err.error as ProblemDetails | null;
  if (p?.errors) return Object.values(p.errors).flat().join(' ');
  return p?.detail ?? p?.title ?? tr('Une erreur est survenue.');
}
