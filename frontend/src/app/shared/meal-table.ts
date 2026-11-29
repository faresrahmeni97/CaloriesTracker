import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { parseDescription } from '../core/util/meal-parser';

/** Rendu lisible de la description (tableau markdown de Claude ou texte libre). */
@Component({
  selector: 'app-meal-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (block of blocks(); track $index) {
      @if (block.type === 'table') {
        <div class="scroll">
          <table>
            @if (block.columns.length) {
              <thead>
                <tr>
                  @for (c of block.columns; track $index) {
                    <th>{{ c }}</th>
                  }
                </tr>
              </thead>
            }
            <tbody>
              @for (r of block.rows; track $index) {
                <tr [class]="r.kind">
                  @if (r.kind === 'section') {
                    <td [attr.colspan]="block.columns.length || r.cells.length">{{ r.cells[0] }}</td>
                  } @else {
                    @for (c of r.cells; track $index) {
                      <td>{{ c }}</td>
                    }
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="text">{{ block.text }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 14px;
    }
    .scroll {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      font-size: 12px;
      color: var(--text-2);
      font-weight: 500;
      text-align: right;
      padding: 6px 6px 8px;
    }
    td {
      padding: 6px;
      text-align: right;
      white-space: nowrap;
    }
    th:first-child,
    td:first-child {
      text-align: left;
      white-space: normal;
    }
    tr.section td {
      color: var(--text-2);
      font-size: 13px;
      padding-top: 14px;
    }
    tr.subtotal td,
    tr.total td {
      font-weight: 700;
      border-top: 0.5px solid var(--separator);
    }
    tr.total td {
      padding-top: 10px;
    }
    .text {
      white-space: pre-wrap;
      color: var(--text-2);
      margin: 10px 0 0;
      line-height: 1.45;
    }
  `,
})
export class MealTable {
  readonly text = input<string | null>(null);
  protected readonly blocks = computed(() => parseDescription(this.text()));
}
