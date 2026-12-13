import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DailyEntry } from '../../core/api/models';
import { TrackingApi } from '../../core/api/tracking-api';
import { TrackingStore } from '../../core/tracking-store';
import { ViewContext } from '../../core/view-context';
import { TPipe } from '../../core/i18n/i18n';
import { addDays, addMonths, formatLongDay, formatMonth, n0, toIso, todayIso, fromIso } from '../../core/util/dates';
import { ActivityRings } from '../../shared/activity-rings';
import { dayRings } from '../../shared/day-rings';
import { AccountSwitcher } from '../../shared/account-switcher';

/** Journal : tous les jours du mois (du plus récent au plus ancien), saisis ou non. */
@Component({
  selector: 'app-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActivityRings, TPipe, AccountSwitcher],
  template: `
    <main class="page">
      <header class="page-head">
        <h1 class="large-title">{{ 'Journal' | t }}</h1>
        <app-account-switcher />
      </header>

      <div class="nav">
        <button class="icon-btn" type="button" (click)="move(-1)" [attr.aria-label]="'Mois précédent' | t">‹</button>
        <span class="month">{{ monthLabel() }}</span>
        <button class="icon-btn" type="button" (click)="move(1)" [disabled]="isCurrentMonth()" [attr.aria-label]="'Mois suivant' | t">›</button>
      </div>

      <div class="grid-2 summary">
        <section class="card">
          <div class="eyebrow">{{ 'Jours saisis' | t }}</div>
          <div class="value-lg">{{ entries().length }}<span class="unit">/ {{ days().length }}</span></div>
        </section>
        <section class="card">
          <div class="eyebrow">{{ 'Moyenne' | t }}</div>
          <div class="value-lg">{{ avg() }}<span class="unit">kcal</span></div>
        </section>
      </div>

      <div class="list stagger">
        @for (d of days(); track d.date) {
          <button type="button" class="list-row" (click)="open(d.date)">
            <app-activity-rings [data]="d.rings" [size]="40" [thickness]="0.14" />
            <div class="txt">
              <div class="date">{{ d.label }}</div>
              @if (d.entry; as e) {
                <div class="muted line">
                  <b class="kcal" [class.over]="d.over">{{ fmt(e.caloriesEaten) }}</b> kcal · {{ fmt(e.caloriesBurned) }} {{ 'actives' | t }} ·
                  {{ fmt(e.proteinG) }} {{ 'g prot.' | t }}
                  @if (e.steps != null) {
                    · {{ fmt(e.steps) }} {{ 'pas' | t }}
                  }
                </div>
              } @else {
                <div class="muted line">{{ 'Aucune saisie' | t }}</div>
              }
            </div>
            <span class="chev" aria-hidden="true">›</span>
          </button>
        }
      </div>
    </main>
  `,
  styles: `
    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 10px 0 14px;
    }
    .month {
      font-weight: 600;
    }
    .summary {
      margin-bottom: 16px;
    }
    .txt {
      flex: 1;
      min-width: 0;
    }
    .date {
      font-size: 16px;
      font-weight: 500;
    }
    .line {
      font-size: 13px;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .kcal {
      color: var(--text);
    }
    .kcal.over::after {
      content: ' !';
      color: var(--bad);
    }
    .chev {
      color: var(--text-3);
      font-size: 22px;
    }
  `,
})
export class History {
  private readonly view = inject(ViewContext);
  private readonly router = inject(Router);
  private readonly api = inject(TrackingApi);
  private readonly store = inject(TrackingStore);

  private readonly today = todayIso();
  protected readonly monthStart = signal(toIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  protected readonly entries = signal<DailyEntry[]>([]);

  protected readonly monthLabel = computed(() => formatMonth(this.monthStart()));
  protected readonly isCurrentMonth = computed(() => this.monthStart() >= this.today.slice(0, 8) + '01');

  private readonly monthEnd = computed(() => {
    const d = fromIso(this.monthStart());
    return toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  });

  protected readonly days = computed(() => {
    const byDate = new Map(this.entries().map(e => [e.date, e]));
    const goals = this.store.goals();
    const last = this.monthEnd() < this.today ? this.monthEnd() : this.today;
    const out = [];
    for (let d = last; d >= this.monthStart(); d = addDays(d, -1)) {
      const entry = byDate.get(d) ?? null;
      out.push({
        date: d,
        label: formatLongDay(d),
        entry,
        rings: dayRings(entry, goals),
        over: !!entry && !!goals && entry.caloriesEaten > goals.dailyCaloriesMax,
      });
    }
    return out;
  });

  protected readonly avg = computed(() => {
    const e = this.entries();
    return e.length ? n0(e.reduce((s, x) => s + x.caloriesEaten, 0) / e.length) : '–';
  });

  protected fmt = n0;

  constructor() {
    this.store.loadGoals();
    effect(onCleanup => {
      const from = this.monthStart();
      const to = this.monthEnd();
      this.store.revision();
      const sub = this.api.getEntries(from, to).subscribe(e => this.entries.set(e));
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected move(dir: -1 | 1): void {
    this.monthStart.set(addMonths(this.monthStart(), dir));
  }

  protected open(date: string): void {
    this.store.selectedDate.set(date);
    if (this.view.canWrite()) this.store.openEditor(date);
    else this.router.navigateByUrl('/summary');
  }
}
