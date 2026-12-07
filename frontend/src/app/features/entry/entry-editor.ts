import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, forkJoin, of } from 'rxjs';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { formatLongDay } from '../../core/util/dates';
import { extractTotals } from '../../core/util/meal-parser';
import { Sheet } from '../../shared/sheet';
import { TPipe, tr } from '../../core/i18n/i18n';
import { describeError } from '../auth/auth-page';

interface Draft {
  caloriesEaten: number | null;
  caloriesBurned: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  steps: number | null;
  description: string;
  weightKg: number | null;
}

const EMPTY: Draft = {
  caloriesEaten: null,
  caloriesBurned: null,
  proteinG: null,
  carbsG: null,
  fatG: null,
  fiberG: null,
  steps: null,
  description: '',
  weightKg: null,
};

@Component({
  selector: 'app-entry-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Sheet, TPipe],
  template: `
    <app-sheet [title]="title()" (closed)="close()">
      <button sheet-action type="button" class="btn ghost save" [disabled]="saving() || loading()" (click)="save()">OK</button>

      @if (error()) {
        <div class="error-banner" role="alert">{{ error() }}</div>
      }

      <label class="field">
        <span>{{ 'Description de la journée' | t }}</span>
        <textarea
          class="textarea"
          name="description"
          [(ngModel)]="d.description"
          [placeholder]="'Collez ici le tableau renvoyé par Claude (Aliment | kcal | Prot | Gluc | Lip …) ou décrivez vos repas.' | t"
          rows="6"
        ></textarea>
      </label>
      <div class="parse">
        <button type="button" class="btn secondary" (click)="analyse()" [disabled]="!d.description.trim()">
          {{ 'Analyser le texte et remplir les totaux' | t }}
        </button>
        @if (parseInfo()) {
          <p class="muted info" aria-live="polite">{{ parseInfo() }}</p>
        }
      </div>

      <div class="grid-2">
        <label class="field">
          <span><i class="swatch" style="background: var(--c-calories)"></i>{{ 'Mangées' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="numeric" name="ce" [(ngModel)]="d.caloriesEaten" required />
            <em>kcal</em>
          </div>
        </label>
        <label class="field">
          <span><i class="swatch" style="background: var(--c-burned)"></i>{{ 'Actives brûlées' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="numeric" name="cb" [(ngModel)]="d.caloriesBurned" />
            <em>kcal</em>
          </div>
        </label>
        <label class="field">
          <span><i class="swatch" style="background: var(--c-protein)"></i>{{ 'Protéines' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="decimal" step="0.1" name="p" [(ngModel)]="d.proteinG" />
            <em>g</em>
          </div>
        </label>
        <label class="field">
          <span><i class="swatch" style="background: var(--c-carbs)"></i>{{ 'Glucides' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="decimal" step="0.1" name="c" [(ngModel)]="d.carbsG" />
            <em>g</em>
          </div>
        </label>
        <label class="field">
          <span><i class="swatch" style="background: var(--c-fat)"></i>{{ 'Lipides' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="decimal" step="0.1" name="l" [(ngModel)]="d.fatG" />
            <em>g</em>
          </div>
        </label>
        <label class="field">
          <span><i class="swatch" style="background: var(--c-fiber)"></i>{{ 'Fibres' | t }}</span>
          <div class="input-suffix">
            <input class="input" type="number" inputmode="decimal" step="0.1" name="f" [(ngModel)]="d.fiberG" />
            <em>g</em>
          </div>
        </label>
      </div>

      <label class="field">
        <span><i class="swatch" style="background: var(--c-steps)"></i>{{ 'Pas' | t }}</span>
        <div class="input-suffix">
          <input class="input" type="number" inputmode="numeric" name="s" [(ngModel)]="d.steps" placeholder="—" />
          <em>{{ 'pas' | t }}</em>
        </div>
      </label>

      <label class="field">
        <span>{{ 'Poids du jour (optionnel)' | t }}</span>
        <div class="input-suffix">
          <input class="input" type="number" inputmode="decimal" step="0.1" name="w" [(ngModel)]="d.weightKg" />
          <em>kg</em>
        </div>
      </label>

      <button type="button" class="btn" [disabled]="saving() || loading()" (click)="save()">
        {{ (saving() ? 'Enregistrement…' : 'Enregistrer') | t }}
      </button>
      @if (exists()) {
        <button type="button" class="btn danger" [disabled]="saving()" (click)="remove()">{{ 'Supprimer cette journée' | t }}</button>
      }
    </app-sheet>
  `,
  styles: `
    .save {
      font-weight: 600;
    }
    .parse {
      margin: -2px 0 18px;
    }
    .parse .btn {
      font-size: 15px;
      padding: 11px 14px;
    }
    .info {
      font-size: 13px;
      margin: 8px 4px 0;
    }
    .btn.danger {
      margin-top: 8px;
    }
  `,
})
export class EntryEditor implements OnInit {
  readonly date = input.required<string>();

  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);

  protected d: Draft = { ...EMPTY };
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly exists = signal(false);
  private hadWeight = false;
  protected readonly error = signal<string | null>(null);
  protected readonly parseInfo = signal<string | null>(null);
  protected readonly title = signal('');

  ngOnInit(): void {
    const date = this.date();
    this.title.set(formatLongDay(date));
    forkJoin({ entry: this.api.getEntry(date), weights: this.api.getWeights(date, date) }).subscribe({
      next: ({ entry, weights }) => {
        if (entry) {
          this.exists.set(true);
          this.d = {
            caloriesEaten: entry.caloriesEaten,
            caloriesBurned: entry.caloriesBurned,
            proteinG: entry.proteinG,
            carbsG: entry.carbsG,
            fatG: entry.fatG,
            fiberG: entry.fiberG,
            steps: entry.steps,
            description: entry.description ?? '',
            weightKg: null,
          };
        }
        this.hadWeight = weights.length > 0;
        this.d = { ...this.d, weightKg: weights[0]?.weightKg ?? null };
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(describeError(err));
        this.loading.set(false);
      },
    });
  }

  protected analyse(): void {
    const t = extractTotals(this.d.description);
    const found: string[] = [];
    const apply = <K extends keyof Draft>(key: K, value: Draft[K] | undefined, label: string) => {
      if (value != null) {
        this.d = { ...this.d, [key]: value };
        found.push(label);
      }
    };
    apply('caloriesEaten', t.caloriesEaten, tr('calories'));
    apply('proteinG', t.proteinG, tr('protéines'));
    apply('carbsG', t.carbsG, tr('glucides'));
    apply('fatG', t.fatG, tr('lipides'));
    apply('fiberG', t.fiberG, tr('fibres'));
    apply('caloriesBurned', t.caloriesBurned, tr('actives brûlées'));
    apply('steps', t.steps, tr('pas'));
    this.parseInfo.set(
      found.length
        ? tr("Rempli : {list}. Vérifiez avant d'enregistrer.", { list: found.join(', ') })
        : tr('Aucun total reconnu. Le texte doit contenir un tableau avec une ligne « Total ».'),
    );
  }

  protected save(): void {
    const d = this.d;
    const empty = (v: number | null) => v == null || (v as unknown) === '';
    // Les pas peuvent être saisis seuls, avant les repas.
    if (empty(d.caloriesEaten) && empty(d.steps)) {
      this.error.set(tr('Indiquez au moins les calories mangées ou les pas.'));
      return;
    }
    const num = (v: number | null) => (empty(v) ? 0 : +v!);
    const date = this.date();

    this.saving.set(true);
    this.error.set(null);

    const weight = d.weightKg == null || (d.weightKg as unknown) === '' ? null : +d.weightKg;
    const weight$: Observable<unknown> =
      weight != null ? this.api.saveWeight(date, weight) : this.hadWeight ? this.api.deleteWeight(date) : of(null);

    forkJoin([
      this.api.saveEntry(date, {
        caloriesEaten: num(d.caloriesEaten),
        caloriesBurned: num(d.caloriesBurned),
        proteinG: num(d.proteinG),
        carbsG: num(d.carbsG),
        fatG: num(d.fatG),
        fiberG: num(d.fiberG),
        steps: empty(d.steps) ? null : Math.round(+d.steps!),
        description: d.description.trim() || null,
      }),
      weight$,
    ]).subscribe({
      next: () => this.done(),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected remove(): void {
    if (!confirm(tr('Supprimer la saisie de cette journée ?'))) return;
    this.saving.set(true);
    this.api.deleteEntry(this.date()).subscribe({
      next: () => this.done(),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected close(): void {
    this.store.closeEditor();
  }

  private done(): void {
    this.store.bump();
    this.store.closeEditor();
  }
}
