import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DailyEntry, Stats } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { AuthService } from '../../core/auth/auth.service';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import {
  addDays,
  formatLongDay,
  formatWeekdayLetter,
  n0,
  n1,
  startOfWeek,
  todayIso,
} from '../../core/util/dates';
import { ActivityRings } from '../../shared/activity-rings';
import { CountUp } from '../../shared/count-up';
import { dayRings } from '../../shared/day-rings';
import { MealTable } from '../../shared/meal-table';

interface MacroBar {
  key: string;
  label: string;
  color: string;
  value: number;
  goal: number | null;
  kind: 'min' | 'max';
}

@Component({
  selector: 'app-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActivityRings, CountUp, MealTable, RouterLink],
  template: `
    <main class="page">
      <header class="top">
        <div>
          <div class="eyebrow">{{ longDate() }}</div>
          <h1 class="large-title">Résumé</h1>
        </div>
        <a routerLink="/profile" class="avatar" aria-label="Profil">{{ initial() }}</a>
      </header>

      <!-- Bande de la semaine avec mini-anneaux -->
      <section class="week">
        <button class="icon-btn" type="button" (click)="shiftWeek(-7)" aria-label="Semaine précédente">‹</button>
        <div class="days">
          @for (d of weekDays(); track d.date) {
            <button
              type="button"
              class="day pressable"
              [class.selected]="d.date === store.selectedDate()"
              [class.future]="d.future"
              [disabled]="d.future"
              (click)="store.selectedDate.set(d.date)"
              [attr.aria-label]="d.label"
            >
              <span class="letter" [class.today]="d.date === today">{{ d.letter }}</span>
              <app-activity-rings [data]="d.rings" [size]="34" [thickness]="0.15" />
            </button>
          }
        </div>
        <button class="icon-btn" type="button" (click)="shiftWeek(7)" [disabled]="isCurrentWeek()" aria-label="Semaine suivante">›</button>
      </section>

      @if (loading() && !entry()) {
        <div class="card skeleton"></div>
      } @else {
        <div class="stagger">
          <!-- Anneaux du jour -->
          <section class="card rings-card" [class.pressable]="canWrite()" (click)="edit()">
            @if (!entry()) {
              <div class="empty">
                <app-activity-rings [data]="rings()" [size]="150" />
                <div>
                  <div class="value-lg">Aucune saisie</div>
                  @if (canWrite()) {
                    <p class="muted">Collez le résumé de Claude ou saisissez vos totaux.</p>
                    <button class="btn" type="button">Saisir la journée</button>
                  } @else {
                    <p class="muted">Rien n'a été saisi ce jour-là.</p>
                  }
                </div>
              </div>
            } @else {
              <app-activity-rings [data]="rings()" [size]="168" />
              <ul class="legend">
                @for (r of ringRows(); track r.key) {
                  <li>
                    <div class="eyebrow"><i class="swatch" [style.background]="r.color"></i>{{ r.label }}</div>
                    <div class="value-lg">
                      <app-count-up [value]="r.value" />/{{ r.goalText }}<span class="unit">{{ r.unit }}</span>
                    </div>
                    <div class="status" [class.bad]="r.bad" [class.ok]="r.ok">{{ r.status }}</div>
                  </li>
                }
              </ul>
            }
          </section>

          @if (entry(); as e) {
            <div class="grid-2 kpis">
              <section class="card">
                <div class="eyebrow"><i class="swatch" style="background: var(--c-burned)"></i>Actives brûlées</div>
                <div class="value-lg"><app-count-up [value]="e.caloriesBurned" /><span class="unit">kcal</span></div>
                <div class="meter"><span [style.width.%]="pct(e.caloriesBurned, goals()?.activeCaloriesGoal)" style="background: var(--c-burned)"></span></div>
                <div class="muted small">Objectif {{ fmt0(goals()?.activeCaloriesGoal) }} kcal</div>
              </section>
              <section class="card">
                <div class="eyebrow">Bilan net</div>
                <div class="value-lg"><app-count-up [value]="e.caloriesEaten - e.caloriesBurned" /><span class="unit">kcal</span></div>
                <div class="muted small">Mangées − actives</div>
              </section>
              @if (deficit() != null) {
                <section class="card">
                  <div class="eyebrow">Déficit estimé</div>
                  <div class="value-lg"><app-count-up [value]="deficit()" [signed]="true" /><span class="unit">kcal</span></div>
                  <div class="muted small">≈ {{ fmt1((deficit() ?? 0) / 7.7) }} g de graisse</div>
                </section>
              }
              <section class="card">
                <div class="eyebrow">Série</div>
                <div class="value-lg"><app-count-up [value]="stats()?.currentStreakDays ?? 0" /><span class="unit">jours</span></div>
                <div class="muted small">Jours saisis d'affilée</div>
              </section>
              @if (stats()?.weight; as w) {
                <section class="card pressable" routerLink="/trends">
                  <div class="eyebrow">Poids</div>
                  <div class="value-lg"><app-count-up [value]="w.currentKg" [decimals]="1" /><span class="unit">kg</span></div>
                  <div class="muted small">{{ fmtSigned(w.changeSinceStartKg) }} kg depuis le début</div>
                </section>
              }
            </div>

            <h2 class="section-title">Nutriments</h2>
            <section class="card macros">
              @for (m of macros(); track m.key) {
                <div class="macro">
                  <div class="row">
                    <span><i class="swatch" [style.background]="m.color"></i>{{ m.label }}</span>
                    <span>
                      <b>{{ fmt1(m.value) }}</b>
                      @if (m.goal) {
                        <span class="muted"> / {{ m.goal }} g {{ m.kind === 'min' ? 'min' : 'max' }}</span>
                      } @else {
                        <span class="muted"> g</span>
                      }
                    </span>
                  </div>
                  <div class="meter">
                    <span [style.width.%]="pct(m.value, m.goal ?? maxMacro())" [style.background]="m.color"></span>
                  </div>
                </div>
              }
            </section>

            <h2 class="section-title">
              Repas
              @if (canWrite()) {
                <button class="btn ghost" type="button" (click)="edit()">Modifier</button>
              }
            </h2>
            <section class="card">
              @if (e.description) {
                <app-meal-table [text]="e.description" />
              } @else {
                <p class="muted">Pas de détail pour cette journée.</p>
              }
            </section>
          }
        </div>
      }
    </main>
  `,
  styles: `
    .top {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
    }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: linear-gradient(135deg, #5e5ce6, #bf5af2);
      color: #fff;
      font-weight: 700;
      margin-bottom: 10px;
    }
    .week {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 12px 0 16px;
    }
    .days {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(7, 1fr);
    }
    .day {
      appearance: none;
      background: none;
      border: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 6px 0;
      border-radius: 12px;
      transition: background 0.25s;
    }
    .day.selected {
      background: var(--surface);
    }
    .day.future {
      opacity: 0.3;
    }
    .letter {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-2);
      width: 22px;
      height: 22px;
      line-height: 22px;
      border-radius: 50%;
    }
    .letter.today {
      background: var(--c-calories);
      color: #fff;
    }
    .rings-card {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
      min-width: 0;
    }
    .status {
      font-size: 13px;
      color: var(--text-2);
    }
    .status.bad::before,
    .status.ok::before {
      display: inline-block;
      width: 14px;
      font-weight: 700;
    }
    .status.bad::before {
      content: '!';
      color: var(--bad);
    }
    .status.ok::before {
      content: '✓';
      color: var(--ok);
    }
    .empty {
      display: flex;
      align-items: center;
      gap: 20px;
      width: 100%;
    }
    .empty .btn {
      width: auto;
      margin-top: 4px;
    }
    .kpis {
      margin-top: 12px;
    }
    .small {
      font-size: 13px;
      margin-top: 4px;
    }
    .meter {
      height: 6px;
      border-radius: 3px;
      background: var(--surface-2);
      overflow: hidden;
      margin-top: 8px;
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: 3px;
      transition: width 1s var(--spring);
    }
    .macros {
      display: grid;
      gap: 14px;
    }
    .macro .row {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
    }
    .skeleton {
      height: 210px;
      animation: pulse 1.2s ease-in-out infinite alternate;
    }
    @keyframes pulse {
      to {
        opacity: 0.5;
      }
    }
    @media (max-width: 380px) {
      .rings-card,
      .empty {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
})
export class Summary {
  private readonly api = inject(TrackingApi);
  private readonly auth = inject(AuthService);
  protected readonly store = inject(TrackingStore);
  protected readonly canWrite = inject(ViewContext).canWrite;

  protected readonly today = todayIso();
  protected readonly weekStart = signal(startOfWeek(this.store.selectedDate()));
  protected readonly weekEntries = signal<DailyEntry[]>([]);
  protected readonly stats = signal<Stats | null>(null);
  protected readonly loading = signal(true);

  protected readonly goals = this.store.goals;
  protected readonly initial = computed(() => (this.auth.user()?.displayName ?? '?').charAt(0).toUpperCase());
  protected readonly longDate = computed(() => formatLongDay(this.store.selectedDate()).toUpperCase());
  protected readonly isCurrentWeek = computed(() => this.weekStart() === startOfWeek(this.today));

  protected readonly entry = computed(
    () => this.weekEntries().find(e => e.date === this.store.selectedDate()) ?? null,
  );
  protected readonly rings = computed(() => dayRings(this.entry(), this.goals()));

  protected readonly weekDays = computed(() => {
    const byDate = new Map(this.weekEntries().map(e => [e.date, e]));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(this.weekStart(), i);
      return {
        date,
        letter: formatWeekdayLetter(date),
        label: formatLongDay(date),
        future: date > this.today,
        rings: dayRings(byDate.get(date), this.goals()),
      };
    });
  });

  protected readonly ringRows = computed(() => {
    const e = this.entry();
    const g = this.goals();
    if (!e || !g) return [];
    const kcalLeft = g.dailyCaloriesMax - e.caloriesEaten;
    const protLeft = g.proteinMinG - e.proteinG;
    const fibLeft = g.fiberMinG - e.fiberG;
    return [
      {
        key: 'kcal', label: 'Calories', color: 'var(--c-calories)', unit: 'kcal',
        value: e.caloriesEaten, goalText: n0(g.dailyCaloriesMax),
        status: kcalLeft >= 0 ? `Reste ${n0(kcalLeft)} kcal` : `Dépassement de ${n0(-kcalLeft)} kcal`,
        bad: kcalLeft < 0, ok: kcalLeft >= 0,
      },
      {
        key: 'prot', label: 'Protéines', color: 'var(--c-protein)', unit: 'g',
        value: e.proteinG, goalText: n0(g.proteinMinG),
        status: protLeft > 0 ? `Manque ${n1(protLeft)} g` : 'Objectif atteint',
        bad: false, ok: protLeft <= 0,
      },
      {
        key: 'fib', label: 'Fibres', color: 'var(--c-fiber)', unit: 'g',
        value: e.fiberG, goalText: n0(g.fiberMinG),
        status: fibLeft > 0 ? `Manque ${n1(fibLeft)} g` : 'Objectif atteint',
        bad: false, ok: fibLeft <= 0,
      },
    ];
  });

  protected readonly macros = computed<MacroBar[]>(() => {
    const e = this.entry();
    const g = this.goals();
    if (!e) return [];
    return [
      { key: 'p', label: 'Protéines', color: 'var(--c-protein)', value: e.proteinG, goal: g?.proteinMinG ?? null, kind: 'min' },
      { key: 'c', label: 'Glucides', color: 'var(--c-carbs)', value: e.carbsG, goal: g?.carbsMaxG ?? null, kind: 'max' },
      { key: 'l', label: 'Lipides', color: 'var(--c-fat)', value: e.fatG, goal: g?.fatMaxG ?? null, kind: 'max' },
      { key: 'f', label: 'Fibres', color: 'var(--c-fiber)', value: e.fiberG, goal: g?.fiberMinG ?? null, kind: 'min' },
    ];
  });

  protected readonly maxMacro = computed(() => Math.max(1, ...this.macros().map(m => m.value)));

  protected readonly deficit = computed(() => {
    const e = this.entry();
    const m = this.goals()?.maintenanceCalories;
    return e && m ? m + e.caloriesBurned - e.caloriesEaten : null;
  });

  protected fmt0 = n0;
  protected fmt1 = n1;
  protected fmtSigned = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${n1(Math.abs(v))}`);
  protected pct = (v: number, goal: number | null | undefined) => (goal ? Math.min(100, (v / goal) * 100) : 0);

  constructor() {
    this.store.loadGoals();

    // Recharge à chaque changement de semaine ou après une saisie.
    effect(onCleanup => {
      const from = this.weekStart();
      this.store.revision();
      this.loading.set(true);
      const sub = forkJoin({
        entries: this.api.getEntries(from, addDays(from, 6)),
        stats: this.api.getStats('week', from, this.today),
      }).subscribe({
        next: ({ entries, stats }) => {
          this.weekEntries.set(entries);
          this.stats.set(stats);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
      onCleanup(() => sub.unsubscribe());
    });

    // Garde la bande de semaine alignée sur le jour sélectionné.
    effect(() => {
      const ws = startOfWeek(this.store.selectedDate());
      if (ws !== this.weekStart()) this.weekStart.set(ws);
    });
  }

  protected shiftWeek(days: number): void {
    const next = addDays(this.store.selectedDate(), days);
    this.store.selectedDate.set(next > this.today ? this.today : next);
  }

  protected edit(): void {
    this.store.openEditor(this.store.selectedDate());
  }
}
