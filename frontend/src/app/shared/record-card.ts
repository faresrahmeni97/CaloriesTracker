import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PersonalRecord } from '../core/api/models';
import { TPipe, tr } from '../core/i18n/i18n';
import { formatShortDay, n0, n1 } from '../core/util/dates';
import { Flame } from './flame';

type RecordIcon = 'flame' | 'calendar' | 'rings' | 'scale' | 'down' | 'steps';

/** Apparence d'un record : couleur et pictogramme. */
const RECORD_STYLE: Record<string, { color: string; icon: RecordIcon }> = {
  'max-burn': { color: 'var(--c-burned)', icon: 'flame' },
  'best-week-burn': { color: 'var(--c-burned)', icon: 'flame' },
  'max-steps': { color: 'var(--c-steps)', icon: 'steps' },
  'best-week-steps': { color: 'var(--c-steps)', icon: 'steps' },
  'longest-steps-streak': { color: 'var(--c-steps)', icon: 'calendar' },
  'longest-streak': { color: '#64d2ff', icon: 'calendar' },
  'longest-perfect': { color: 'var(--c-protein-end)', icon: 'rings' },
  'lowest-weight': { color: '#c58cff', icon: 'scale' },
  'best-deficit': { color: 'var(--c-calories-end)', icon: 'down' },
};

/** Carte d'un record personnel (Trophées, Tendances). fresh : record établi sur la période affichée. */
@Component({
  selector: 'app-record-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Flame, TPipe],
  host: { role: 'listitem' },
  template: `
    @let r = record();
    <section class="card record" [class.empty]="r.value == null" [class.fresh]="fresh()" [style.--rc]="style().color">
      <div class="record-icon">
        @switch (style().icon) {
          @case ('flame') {
            <app-flame [intensity]="r.value == null ? 0 : 2.2" [size]="26" label="" aria-hidden="true" />
          }
          @case ('calendar') {
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
          }
          @case ('rings') {
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="12" r="2" /></svg>
          }
          @case ('scale') {
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z" /></svg>
          }
          @case ('steps') {
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <ellipse cx="8" cy="7.5" rx="2.8" ry="4" /><ellipse cx="8" cy="14.6" rx="2.2" ry="1.8" />
              <ellipse cx="16" cy="10.5" rx="2.8" ry="4" /><ellipse cx="16" cy="17.6" rx="2.2" ry="1.8" />
            </svg>
          }
          @case ('down') {
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6" /></svg>
          }
        }
        @if (fresh()) {
          <span class="pill">{{ 'Cette période' | t }}</span>
        }
      </div>
      <div class="eyebrow">{{ r.title }}</div>
      @if (r.value != null) {
        <div class="value-lg">{{ value() }}<span class="unit">{{ r.unit | t }}</span></div>
        <div class="muted small">{{ date() }}</div>
      } @else {
        <div class="value-lg dim">–</div>
        <div class="muted small">{{ 'Pas encore de record' | t }}</div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      scroll-snap-align: start;
    }
    .record {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: box-shadow 0.3s;
    }
    .record.fresh {
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--rc) 55%, transparent);
    }
    .value-lg {
      font-size: 28px;
    }
    .small {
      font-size: 13px;
    }
    .record.empty .eyebrow,
    .dim {
      opacity: 0.6;
    }
    .record-icon {
      height: 34px;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
      color: var(--rc);
    }
    .record-icon svg {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .pill {
      align-self: flex-start;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      padding: 3px 8px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--rc) 18%, transparent);
    }
  `,
})
export class RecordCard {
  readonly record = input.required<PersonalRecord>();
  readonly fresh = input(false);

  protected readonly style = computed(() => RECORD_STYLE[this.record().id] ?? { color: 'var(--text-2)', icon: 'rings' as const });
  protected readonly value = computed(() => {
    const r = this.record();
    return r.unit === 'kg' ? n1(r.value) : n0(r.value);
  });
  protected readonly date = computed(() => {
    const r = this.record();
    if (!r.date) return '';
    return r.id.startsWith('best-week') ? tr('Semaine du {date}', { date: formatShortDay(r.date) }) : formatShortDay(r.date);
  });
}
