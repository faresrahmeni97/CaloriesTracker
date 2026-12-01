import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import { describeError } from '../auth/auth-page';
import { ApiKeysSection } from './api-keys-section';
import { SharingSection } from './sharing-section';
import { GoalsDraft, draftFrom, toUpsert } from '../onboarding/goals-draft';

interface GoalField {
  key: keyof GoalsDraft;
  label: string;
  unit: string;
  color?: string;
  step?: string;
}

const FIELDS: GoalField[] = [
  { key: 'dailyCaloriesMax', label: 'Calories max / jour', unit: 'kcal', color: 'var(--c-calories)' },
  { key: 'activeCaloriesGoal', label: 'Objectif actives', unit: 'kcal', color: 'var(--c-burned)' },
  { key: 'stepsGoal', label: 'Objectif de pas', unit: 'pas', color: 'var(--c-steps)' },
  { key: 'proteinMinG', label: 'Protéines min', unit: 'g', color: 'var(--c-protein)' },
  { key: 'fiberMinG', label: 'Fibres min', unit: 'g', color: 'var(--c-fiber)' },
  { key: 'carbsMaxG', label: 'Glucides max', unit: 'g', color: 'var(--c-carbs)' },
  { key: 'fatMaxG', label: 'Lipides max', unit: 'g', color: 'var(--c-fat)' },
  { key: 'maintenanceCalories', label: 'Dépense hors sport', unit: 'kcal' },
  { key: 'heightCm', label: 'Taille', unit: 'cm' },
  { key: 'initialWeightKg', label: 'Poids de départ', unit: 'kg', step: '0.1' },
  { key: 'targetWeightKg', label: 'Poids visé', unit: 'kg', step: '0.1' },
];

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ApiKeysSection, SharingSection],
  template: `
    <main class="page">
      <h1 class="large-title">Profil</h1>

      <section class="card me rise">
        <div class="avatar">{{ initial() }}</div>
        <div>
          <div class="name">{{ auth.user()?.displayName }}</div>
          <div class="muted">{{ auth.user()?.email }}</div>
        </div>
      </section>

      <h2 class="section-title">Objectifs</h2>
      @if (view.viewed(); as v) {
        <section class="card">
          <p class="muted note">Vous consultez le suivi de {{ v.displayName }}. Revenez au vôtre pour modifier vos objectifs.</p>
          <button type="button" class="btn secondary" (click)="store.viewProfile(null)">Revenir à mon suivi</button>
        </section>
      } @else if (draft(); as d) {
        <form class="card" (ngSubmit)="saveGoals(d)">
          @if (goalsMsg()) {
            <div [class]="goalsOk() ? 'ok-banner' : 'error-banner'" role="status">{{ goalsMsg() }}</div>
          }
          <div class="grid-2">
            @for (f of fields; track f.key) {
              <label class="field">
                <span>
                  @if (f.color) {
                    <i class="swatch" [style.background]="f.color"></i>
                  }
                  {{ f.label }}
                </span>
                <div class="input-suffix">
                  <input class="input" type="number" [attr.step]="f.step ?? '1'" [name]="f.key" [(ngModel)]="d[f.key]" placeholder="—" />
                  <em>{{ f.unit }}</em>
                </div>
              </label>
            }
            <label class="field">
              <span>Début du régime</span>
              <input class="input" type="date" name="startDate" [(ngModel)]="d.startDate" />
            </label>
          </div>
          <button class="btn" type="submit" [disabled]="savingGoals()">{{ savingGoals() ? 'Enregistrement…' : 'Enregistrer les objectifs' }}</button>
        </form>
      }

      <app-sharing-section />

      <app-api-keys-section />

      <h2 class="section-title">Sécurité</h2>
      <form class="card" (ngSubmit)="changePassword()" #pf="ngForm">
        @if (pwdMsg()) {
          <div [class]="pwdOk() ? 'ok-banner' : 'error-banner'" role="status">{{ pwdMsg() }}</div>
        }
        <label class="field">
          <span>Mot de passe actuel</span>
          <input class="input" type="password" name="cur" [(ngModel)]="currentPwd" required autocomplete="current-password" />
        </label>
        <label class="field">
          <span>Nouveau mot de passe</span>
          <input class="input" type="password" name="new" [(ngModel)]="newPwd" required minlength="8" autocomplete="new-password" />
        </label>
        <button class="btn secondary" type="submit" [disabled]="pf.invalid">Changer le mot de passe</button>
        <p class="muted small">Vos autres sessions seront déconnectées.</p>
      </form>

      <div class="list logout">
        <button type="button" class="list-row" (click)="logout()"><span class="danger">Se déconnecter</span></button>
      </div>
    </main>
  `,
  styles: `
    .me {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-top: 8px;
    }
    .avatar {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 24px;
      font-weight: 700;
      background: linear-gradient(135deg, #5e5ce6, #bf5af2);
    }
    .name {
      font-size: 20px;
      font-weight: 600;
    }
    .small {
      font-size: 13px;
      margin: 10px 4px 0;
    }
    .note {
      margin: 0 0 14px;
      font-size: 15px;
    }
    .logout {
      margin-top: 28px;
    }
    .danger {
      color: var(--bad);
      width: 100%;
      text-align: center;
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
export class Profile {
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(TrackingStore);
  protected readonly view = inject(ViewContext);

  protected readonly fields = FIELDS;
  protected readonly draft = signal<GoalsDraft | null>(null);
  protected readonly savingGoals = signal(false);
  protected readonly goalsMsg = signal<string | null>(null);
  protected readonly goalsOk = signal(false);
  protected readonly pwdMsg = signal<string | null>(null);
  protected readonly pwdOk = signal(false);
  protected readonly initial = computed(() => (this.auth.user()?.displayName ?? '?').charAt(0).toUpperCase());

  protected currentPwd = '';
  protected newPwd = '';

  constructor() {
    this.store.loadGoals(true);
    // Formulaire = ses propres objectifs ; vide pendant la consultation d'un autre suivi.
    effect(() => {
      const g = this.store.goals();
      this.draft.set(this.view.isOther() || !g ? null : draftFrom(g));
    });
  }

  protected saveGoals(d: GoalsDraft): void {
    this.savingGoals.set(true);
    this.goalsMsg.set(null);
    this.store.saveGoals(toUpsert(d)).subscribe({
      next: g => {
        this.draft.set(draftFrom(g));
        this.savingGoals.set(false);
        this.goalsOk.set(true);
        this.goalsMsg.set('Objectifs mis à jour.');
      },
      error: (err: HttpErrorResponse) => {
        this.savingGoals.set(false);
        this.goalsOk.set(false);
        this.goalsMsg.set(describeError(err));
      },
    });
  }

  protected changePassword(): void {
    this.pwdMsg.set(null);
    this.auth.changePassword(this.currentPwd, this.newPwd).subscribe({
      next: () => {
        this.pwdOk.set(true);
        this.pwdMsg.set('Mot de passe modifié.');
        this.currentPwd = '';
        this.newPwd = '';
      },
      error: (err: HttpErrorResponse) => {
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
