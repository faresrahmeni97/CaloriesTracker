import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';

/**
 * Feuille modale iOS en Liquid Glass (variante dense, lisible pour du texte) : flotte au-dessus du bas
 * de l'écran, se pose avec un léger écrasement liquide, fond assombri, fermeture au clic dehors / Échap.
 */
@Component({
  selector: 'app-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="backdrop" animate.enter="fade-in" animate.leave="fade-out" (click)="closed.emit()"></div>
    <section class="sheet glass strong" role="dialog" aria-modal="true" [attr.aria-label]="title()" animate.enter="sheet-in" animate.leave="sheet-out">
      <div class="grabber"></div>
      <header>
        <button type="button" class="btn ghost" (click)="closed.emit()">{{ cancelLabel() || ('Annuler' | t) }}</button>
        <h2>{{ title() }}</h2>
        <span class="spacer"><ng-content select="[sheet-action]" /></span>
      </header>
      <div class="body"><ng-content /></div>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(2px);
    }
    .sheet {
      position: relative;
      width: calc(100% - 16px);
      max-width: 720px;
      max-height: calc(94dvh - env(safe-area-inset-bottom));
      margin-bottom: calc(env(safe-area-inset-bottom) + 8px);
      border-radius: 30px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow:
        inset 0 1px 0 var(--glass-highlight),
        0 -10px 40px rgba(0, 0, 0, 0.55);
    }
    .grabber {
      width: 36px;
      height: 5px;
      border-radius: 3px;
      background: rgba(235, 235, 245, 0.3);
      margin: 6px auto 0;
    }
    header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      padding: 4px 12px 8px;
    }
    header .btn.ghost {
      justify-self: start;
    }
    h2 {
      font-size: 17px;
      font-weight: 600;
      margin: 0;
    }
    .spacer {
      justify-self: end;
    }
    .body {
      overflow-y: auto;
      padding: 8px 16px calc(env(safe-area-inset-bottom) + 24px);
    }
    .fade-in {
      animation: fade 0.3s ease both;
    }
    .fade-out {
      animation: fade 0.25s ease reverse both;
    }
    .sheet-in {
      animation: up-liquid 0.62s cubic-bezier(0.32, 0.72, 0, 1) both;
    }
    .sheet-out {
      animation: up 0.3s cubic-bezier(0.32, 0.72, 0, 1) reverse both;
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes up {
      from {
        transform: translateY(100%);
      }
    }
    /* Monte, dépasse un peu en s'élargissant, puis se pose : la surface semble liquide. */
    @keyframes up-liquid {
      0% {
        transform: translateY(100%) scaleX(0.92);
      }
      65% {
        transform: translateY(-1.5%) scaleX(1.015);
      }
      100% {
        transform: none;
      }
    }
  `,
})
export class Sheet {
  readonly title = input('');
  readonly cancelLabel = input('');
  readonly closed = output<void>();
}
