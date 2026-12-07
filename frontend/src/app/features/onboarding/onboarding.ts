import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TrackingStore } from '../../core/tracking-store';
import { TPipe } from '../../core/i18n/i18n';
import { n0, n1 } from '../../core/util/dates';
import { ActivityRings, Ring } from '../../shared/activity-rings';
import { describeError } from '../auth/auth-page';
import { GoalsDraft, draftFrom, suggestMaintenance, suggestProtein, toUpsert } from './goals-draft';

const STEPS = ['Bienvenue', 'Poids', 'Énergie', 'Nutriments', 'Récapitulatif'] as const;

@Component({
  selector: 'app-onboarding',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ActivityRings, TPipe],
  template: `
    <main class="wrap">
      <div class="progress" aria-hidden="true">
        @for (s of steps; track s; let i = $index) {
          <span [class.on]="i <= step()"></span>
        }
      </div>

      @switch (step()) {
        @case (0) {
          <section class="step" animate.enter="step-in">
            <div class="center">
              <app-activity-rings [data]="previewRings()" [size]="170" />
            </div>
            <h1 class="large-title">{{ 'Bonjour {name}' | t: { name: name() } }}</h1>
            <p class="subtitle">
              {{ 'Définissons vos objectifs. Chaque jour, trois anneaux mesurent vos calories (à ne pas dépasser), vos protéines et vos fibres (à atteindre). Vous pourrez tout modifier plus tard dans le profil.' | t }}
            </p>
          </section>
        }
        @case (1) {
          <section class="step" animate.enter="step-in">
            <h1 class="large-title">{{ 'Votre poids' | t }}</h1>
            <p class="subtitle">{{ 'Le poids de départ sera le premier point de votre courbe.' | t }}</p>
            <label class="field">
              <span>{{ 'Poids actuel' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="decimal" step="0.1" name="iw" [(ngModel)]="d.initialWeightKg" />
                <em>kg</em>
              </div>
            </label>
            <label class="field">
              <span>{{ 'Poids visé (optionnel)' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="decimal" step="0.1" name="tw" [(ngModel)]="d.targetWeightKg" />
                <em>kg</em>
              </div>
            </label>
            <div class="grid-2">
              <label class="field">
                <span>{{ 'Taille (optionnel)' | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" inputmode="numeric" name="h" [(ngModel)]="d.heightCm" />
                  <em>cm</em>
                </div>
              </label>
              <label class="field">
                <span>{{ 'Début du régime' | t }}</span>
                <input class="input" type="date" name="sd" [(ngModel)]="d.startDate" />
              </label>
            </div>
          </section>
        }
        @case (2) {
          <section class="step" animate.enter="step-in">
            <h1 class="large-title">{{ 'Énergie' | t }}</h1>
            <p class="subtitle">{{ 'Votre plafond de calories mangées, votre objectif de calories actives brûlées et de pas.' | t }}</p>
            <label class="field">
              <span><i class="swatch" style="background: var(--c-calories)"></i>{{ 'Calories max par jour' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="numeric" name="kc" [(ngModel)]="d.dailyCaloriesMax" />
                <em>kcal</em>
              </div>
            </label>
            <label class="field">
              <span><i class="swatch" style="background: var(--c-burned)"></i>{{ 'Objectif calories actives' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="numeric" name="ac" [(ngModel)]="d.activeCaloriesGoal" />
                <em>kcal</em>
              </div>
            </label>
            <label class="field">
              <span><i class="swatch" style="background: var(--c-steps)"></i>{{ 'Objectif de pas' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="numeric" name="sg" [(ngModel)]="d.stepsGoal" />
                <em>{{ 'pas' | t }}</em>
              </div>
            </label>
            <label class="field">
              <span>{{ 'Dépense hors sport (optionnel)' | t }}</span>
              <div class="input-suffix">
                <input class="input" type="number" inputmode="numeric" name="mc" [(ngModel)]="d.maintenanceCalories" />
                <em>kcal</em>
              </div>
            </label>
            <p class="help">
              {{ 'Sert à estimer votre déficit : dépense hors sport + calories actives − calories mangées.' | t }}
              @if (maintenanceHint(); as m) {
                <button type="button" class="btn ghost" (click)="d.maintenanceCalories = m">{{ 'Utiliser ~{n} kcal' | t: { n: fmt0(m) } }}</button>
              }
            </p>
          </section>
        }
        @case (3) {
          <section class="step" animate.enter="step-in">
            <h1 class="large-title">{{ 'Nutriments' | t }}</h1>
            <p class="subtitle">{{ 'Minimums à atteindre et plafonds facultatifs.' | t }}</p>
            <div class="grid-2">
              <label class="field">
                <span><i class="swatch" style="background: var(--c-protein)"></i>{{ 'Protéines min' | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" inputmode="numeric" name="p" [(ngModel)]="d.proteinMinG" />
                  <em>g</em>
                </div>
              </label>
              <label class="field">
                <span><i class="swatch" style="background: var(--c-fiber)"></i>{{ 'Fibres min' | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" inputmode="numeric" name="fi" [(ngModel)]="d.fiberMinG" />
                  <em>g</em>
                </div>
              </label>
              <label class="field">
                <span><i class="swatch" style="background: var(--c-carbs)"></i>{{ 'Glucides max' | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" inputmode="numeric" name="c" [(ngModel)]="d.carbsMaxG" placeholder="—" />
                  <em>g</em>
                </div>
              </label>
              <label class="field">
                <span><i class="swatch" style="background: var(--c-fat)"></i>{{ 'Lipides max' | t }}</span>
                <div class="input-suffix">
                  <input class="input" type="number" inputmode="numeric" name="l" [(ngModel)]="d.fatMaxG" placeholder="—" />
                  <em>g</em>
                </div>
              </label>
            </div>
            @if (proteinHint(); as p) {
              <p class="help">
                {{ 'Repère courant en perte de poids : ~1,8 g/kg.' | t }}
                <button type="button" class="btn ghost" (click)="d.proteinMinG = p">{{ 'Utiliser {n} g' | t: { n: p } }}</button>
              </p>
            }
          </section>
        }
        @case (4) {
          <section class="step" animate.enter="step-in">
            <h1 class="large-title">{{ "C'est prêt" | t }}</h1>
            <div class="recap card">
              <app-activity-rings [data]="previewRings()" [size]="128" />
              <ul>
                <li><i class="swatch" style="background: var(--c-calories)"></i>{{ 'Calories' | t }} ≤ <b>{{ fmt0(d.dailyCaloriesMax) }}</b> kcal</li>
                <li><i class="swatch" style="background: var(--c-protein)"></i>{{ 'Protéines' | t }} ≥ <b>{{ fmt0(d.proteinMinG) }}</b> g</li>
                <li><i class="swatch" style="background: var(--c-fiber)"></i>{{ 'Fibres' | t }} ≥ <b>{{ fmt0(d.fiberMinG) }}</b> g</li>
                <li><i class="swatch" style="background: var(--c-burned)"></i>{{ 'Actives' | t }} ≥ <b>{{ fmt0(d.activeCaloriesGoal) }}</b> kcal</li>
                <li><i class="swatch" style="background: var(--c-steps)"></i>{{ 'Pas' | t }} ≥ <b>{{ fmt0(d.stepsGoal) }}</b></li>
              </ul>
            </div>
            <div class="list" style="margin-top: 16px">
              <div class="list-row"><span class="muted">{{ 'Poids de départ' | t }}</span><b class="end">{{ fmt1(d.initialWeightKg) }} kg</b></div>
              @if (d.targetWeightKg) {
                <div class="list-row"><span class="muted">{{ 'Objectif' | t }}</span><b class="end">{{ fmt1(d.targetWeightKg) }} kg</b></div>
              }
              @if (d.maintenanceCalories) {
                <div class="list-row"><span class="muted">{{ 'Dépense hors sport' | t }}</span><b class="end">{{ fmt0(d.maintenanceCalories) }} kcal</b></div>
              }
            </div>
            @if (error()) {
              <div class="error-banner" style="margin-top: 16px" role="alert">{{ error() }}</div>
            }
          </section>
        }
      }

      <footer>
        @if (step() > 0) {
          <button type="button" class="btn secondary" (click)="back()">{{ 'Retour' | t }}</button>
        }
        <button type="button" class="btn" [disabled]="!canContinue() || saving()" (click)="next()">
          {{ (step() === steps.length - 1 ? (saving() ? 'Enregistrement…' : 'Commencer') : 'Continuer') | t }}
        </button>
      </footer>
    </main>
  `,
  styles: `
    .wrap {
      max-width: 480px;
      margin: 0 auto;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      padding: calc(env(safe-area-inset-top) + 16px) 20px calc(env(safe-area-inset-bottom) + 20px);
    }
    .progress {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      margin-bottom: 24px;
    }
    .progress span {
      height: 4px;
      border-radius: 2px;
      background: var(--surface-2);
      transition: background 0.4s var(--spring);
    }
    .progress span.on {
      background: var(--text);
    }
    .step {
      flex: 1;
    }
    .center {
      display: flex;
      justify-content: center;
      margin: 24px 0 12px;
    }
    .help {
      font-size: 13px;
      color: var(--text-2);
      margin: -2px 4px 0;
    }
    .help .btn.ghost {
      font-size: 13px;
      display: inline;
    }
    .recap {
      display: flex;
      gap: 20px;
      align-items: center;
    }
    .recap ul {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 8px;
      font-size: 15px;
    }
    .end {
      margin-left: auto;
    }
    footer {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }
    .step-in {
      animation: slide 0.55s var(--spring) both;
    }
    @keyframes slide {
      from {
        opacity: 0;
        transform: translateX(28px);
      }
    }
  `,
})
export class Onboarding {
  private readonly auth = inject(AuthService);
  private readonly store = inject(TrackingStore);
  private readonly router = inject(Router);

  protected readonly steps = STEPS;
  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly d: GoalsDraft = draftFrom(null);

  protected readonly name = computed(() => this.auth.user()?.displayName ?? '');

  protected readonly previewRings = computed<Ring[]>(() => {
    this.step();
    return [
      { key: 'k', label: 'Calories', value: 0.85, goal: 1, color: '#fa114f', colorEnd: '#ff4f7e' },
      { key: 'p', label: 'Protéines', value: 0.7, goal: 1, color: '#5fb000', colorEnd: '#a6ff00' },
      { key: 'f', label: 'Fibres', value: 0.5, goal: 1, color: '#0a9fd0', colorEnd: '#3fd0ff' },
    ];
  });

  protected fmt0 = n0;
  protected fmt1 = n1;
  protected proteinHint = () => suggestProtein(this.d);
  protected maintenanceHint = () => suggestMaintenance(this.d);

  protected canContinue(): boolean {
    const d = this.d;
    switch (this.step()) {
      case 1:
        return !!d.initialWeightKg && +d.initialWeightKg >= 25;
      case 2:
        return !!d.dailyCaloriesMax && +d.dailyCaloriesMax >= 500 && d.activeCaloriesGoal != null;
      case 3:
        return d.proteinMinG != null && d.fiberMinG != null;
      default:
        return true;
    }
  }

  protected back(): void {
    this.step.update(s => Math.max(0, s - 1));
  }

  protected next(): void {
    if (this.step() === 2 && this.d.proteinMinG == null) this.d.proteinMinG = suggestProtein(this.d);
    if (this.step() < STEPS.length - 1) {
      this.step.update(s => s + 1);
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.store.saveGoals(toUpsert(this.d)).subscribe({
      next: () => {
        this.auth.markOnboarded();
        this.router.navigateByUrl('/');
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(describeError(err));
      },
    });
  }
}
