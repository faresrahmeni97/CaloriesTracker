import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BodyComposition, UpsertWeight, WeightLog } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { TPipe, tr } from '../../core/i18n/i18n';
import { TrackingStore } from '../../core/tracking-store';
import { todayIso } from '../../core/util/dates';
import { Sheet } from '../../shared/sheet';
import { describeError } from '../auth/auth-page';
import { COMPOSITION_FIELDS, CompositionKey } from './body-composition';

type Draft = { weightKg: number | null } & Record<CompositionKey, number | null>;

const EMPTY: Draft = {
  weightKg: null,
  ...(Object.fromEntries(COMPOSITION_FIELDS.map(f => [f.key, null])) as Record<CompositionKey, null>),
};

/**
 * Pesée détaillée : poids et composition corporelle d'une balance impédancemètre (Huawei Scale…).
 * Le relevé collé en texte est lu par l'API ; les valeurs restent modifiables avant l'enregistrement.
 */
@Component({
  selector: 'app-weigh-in-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Sheet, TPipe],
  template: `
    <app-sheet [title]="'Pesée' | t" (closed)="close()">
      <button sheet-action type="button" class="btn ghost save" [disabled]="saving() || loading()" (click)="save()">OK</button>

      @if (error()) {
        <div class="error-banner" role="alert">{{ error() }}</div>
      }

      <label class="field">
        <span>{{ 'Date' | t }}</span>
        <input class="input" type="date" name="date" [max]="today" [ngModel]="date()" (ngModelChange)="changeDate($event)" />
      </label>

      <label class="field">
        <span>{{ 'Relevé de la balance' | t }}</span>
        <textarea
          class="textarea"
          name="text"
          rows="5"
          [(ngModel)]="text"
          [placeholder]="'Collez le texte de votre balance (Huawei Health, Zepp…) : Poids 77,45 kg, IMC 30,2, Masse grasse 42,2 %…' | t"
        ></textarea>
      </label>
      <div class="parse">
        <button type="button" class="btn secondary" (click)="analyse()" [disabled]="!text.trim() || parsing()">
          {{ (parsing() ? 'Analyse…' : 'Analyser le texte et remplir les mesures') | t }}
        </button>
        <p class="muted info" aria-live="polite">
          {{ parseInfo() ?? ('Une capture d\\'écran ? Envoyez-la à Claude (connecteur MCP) : il enregistre la pesée pour vous.' | t) }}
        </p>
      </div>

      <label class="field">
        <span>{{ 'Poids' | t }}</span>
        <div class="input-suffix">
          <input class="input" type="number" inputmode="decimal" step="0.01" name="weightKg" [(ngModel)]="d.weightKg" required />
          <em>kg</em>
        </div>
      </label>

      <h3 class="eyebrow group">{{ 'Composition corporelle (optionnel)' | t }}</h3>
      <div class="grid-2">
        @for (f of fields; track f.key) {
          <label class="field">
            <span>{{ f.label | t }}</span>
            <div class="input-suffix">
              <input
                class="input"
                type="number"
                [attr.inputmode]="f.decimals ? 'decimal' : 'numeric'"
                [step]="f.decimals ? 1 / 10 ** f.decimals : 1"
                [name]="f.key"
                [(ngModel)]="d[f.key]"
                placeholder="—"
              />
              @if (f.unit) {
                <em>{{ f.unit | t }}</em>
              }
            </div>
          </label>
        }
      </div>

      <button type="button" class="btn" [disabled]="saving() || loading()" (click)="save()">
        {{ (saving() ? 'Enregistrement…' : 'Enregistrer') | t }}
      </button>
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
    .group {
      margin: 6px 4px 10px;
      font-size: 12px;
    }
  `,
})
export class WeighInSheet implements OnInit {
  readonly initialDate = input.required<string>();

  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);

  protected readonly fields = COMPOSITION_FIELDS;
  protected readonly today = todayIso();
  protected readonly date = signal('');
  protected text = '';
  protected d: Draft = { ...EMPTY };
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly parsing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly parseInfo = signal<string | null>(null);

  ngOnInit(): void {
    this.changeDate(this.initialDate());
  }

  /** Pré-remplit avec la pesée déjà enregistrée à cette date, s'il y en a une. */
  protected changeDate(date: string): void {
    if (!date) return;
    this.date.set(date);
    this.loading.set(true);
    this.api.getWeights(date, date).subscribe({
      next: list => {
        // Ignore une réponse arrivée après un autre changement de date.
        if (this.date() !== date) return;
        this.d = list[0] ? toDraft(list[0]) : { ...EMPTY };
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(describeError(err));
        this.loading.set(false);
      },
    });
  }

  protected analyse(): void {
    this.parsing.set(true);
    this.error.set(null);
    this.api.parseWeightText(this.text).subscribe({
      next: parsed => {
        this.parsing.set(false);
        const found: string[] = [];
        const next = { ...this.d };
        if (parsed.weightKg != null) {
          next.weightKg = parsed.weightKg;
          found.push(tr('poids'));
        }
        for (const f of COMPOSITION_FIELDS) {
          const v = parsed[f.key];
          if (v != null) {
            next[f.key] = v;
            found.push(tr(f.label).toLowerCase());
          }
        }
        this.d = next;
        this.parseInfo.set(
          found.length
            ? tr("Rempli : {list}. Vérifiez avant d'enregistrer.", { list: found.join(', ') })
            : tr('Aucune mesure reconnue. Le texte doit contenir des libellés comme « Poids », « IMC », « Masse grasse ».'),
        );
      },
      error: (err: HttpErrorResponse) => {
        this.parsing.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected save(): void {
    const value = (v: number | null) => (v == null || (v as unknown) === '' ? null : +v);
    const weightKg = value(this.d.weightKg);
    if (weightKg == null) {
      this.error.set(tr('Indiquez le poids.'));
      return;
    }
    const body: UpsertWeight = { weightKg };
    for (const f of COMPOSITION_FIELDS) {
      const v = value(this.d[f.key]);
      body[f.key] = v == null ? null : f.decimals ? v : Math.round(v);
    }

    this.saving.set(true);
    this.error.set(null);
    this.api.saveWeighIn(this.date(), body).subscribe({
      next: () => {
        this.store.bump();
        this.close();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(describeError(err));
      },
    });
  }

  protected close(): void {
    this.store.closeWeighIn();
  }
}

function toDraft(w: WeightLog): Draft {
  const draft = { ...EMPTY, weightKg: w.weightKg };
  for (const f of COMPOSITION_FIELDS) draft[f.key] = (w as BodyComposition)[f.key] ?? null;
  return draft;
}
