import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Contrôle segmenté iOS avec pastille qui glisse. */
@Component({
  selector: 'app-segmented-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" role="tablist" [style.--n]="options().length">
      <span class="thumb" [style.transform]="'translateX(' + index() * 100 + '%)'"></span>
      @for (o of options(); track o.value) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="o.value === value()"
          [class.active]="o.value === value()"
          (click)="value.set(o.value)"
        >
          {{ o.label }}
        </button>
      }
    </div>
  `,
  styles: `
    .seg {
      position: relative;
      display: grid;
      grid-template-columns: repeat(var(--n), 1fr);
      background: rgba(118, 118, 128, 0.24);
      border-radius: 9px;
      padding: 2px;
    }
    .thumb {
      position: absolute;
      top: 2px;
      bottom: 2px;
      left: 2px;
      width: calc((100% - 4px) / var(--n));
      background: #636366;
      border-radius: 7px;
      box-shadow:
        0 3px 8px rgba(0, 0, 0, 0.12),
        0 3px 1px rgba(0, 0, 0, 0.04);
      transition: transform 0.35s cubic-bezier(0.32, 0.72, 0, 1);
    }
    button {
      position: relative;
      z-index: 1;
      appearance: none;
      background: none;
      border: 0;
      padding: 7px 4px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      color: var(--text);
      transition: font-weight 0.2s;
    }
    button.active {
      font-weight: 600;
    }
  `,
})
export class SegmentedControl<T extends string> {
  readonly options = input.required<SegmentOption<T>[]>();
  readonly value = model.required<T>();

  protected readonly index = computed(() =>
    Math.max(
      0,
      this.options().findIndex(o => o.value === this.value()),
    ),
  );
}
