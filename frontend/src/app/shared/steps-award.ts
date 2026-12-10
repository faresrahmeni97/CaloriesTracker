import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RingsStore } from '../core/rings-store';
import { TPipe, tr } from '../core/i18n/i18n';
import { n0 } from '../core/util/dates';
import { stepsGoalArt } from './badge-art';
import { Medal } from './medal';
import { CLASSIC } from './ring-variants';
import { Vfx } from './vfx';

/** La médaille commence son entrée (juste après la fermeture de l'anneau) ; les textes arrivent ensuite. */
const MEDAL_AT = 1.55;
const TEXT_AT = 2.35;
const FONT = "ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif";

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Plein écran « objectif de pas atteint », dans l'esprit des animations de l'Apple Watch : l'anneau bleu ciel
 * est tracé au cierge magique pendant que le compteur défile, les étincelles retombent en pluie, puis la
 * médaille arrive en tournoyant et se pose avec un reflet. Affiché par RingBurst à la place des anneaux classiques quand l'objectif de pas est atteint.
 */
@Component({
  selector: 'app-steps-award',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal, TPipe],
  template: `
    <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="sa-title" aria-describedby="sa-desc">
      @for (r of [round()]; track r) {
        <canvas #fx class="fx" aria-hidden="true"></canvas>
        <div #stage class="stage" [style.width.px]="size" [style.height.px]="size" [style.--lead]="lead()" [style.--medal-at]="medalAt">
          <div class="halo" aria-hidden="true"></div>
          <div class="medal" aria-hidden="true">
            <div class="coin" [style.--d.px]="medalSize">
              <app-medal [art]="art()" [size]="medalSize" [shine]="true" />
              <div class="back"></div>
            </div>
          </div>
        </div>
        <div class="content" [style.--lead]="lead()" [style.--text-at]="textAt">
          <div class="eyebrow">{{ (replay() ? 'Revoir' : 'Récompense') | t }}</div>
          <h2 id="sa-title">{{ 'Objectif de pas atteint' | t }}</h2>
          <p id="sa-desc" class="muted">{{ 'Vous avez marché {n} pas.' | t: { n: fmt(steps()) } }}</p>
          <div class="actions">
            <button type="button" class="btn secondary" (click)="again()">{{ 'Revoir' | t }}</button>
            <button #ok type="button" class="btn" (click)="close()">{{ 'Continuer' | t }}</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .overlay {
      position: fixed;
      inset: 0;
      z-index: 110;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px 20px calc(24px + env(safe-area-inset-bottom));
      background: radial-gradient(circle at 50% 40%, #07141c, #000 72%);
      animation: fade-in 0.4s var(--ease-out) both;
      overflow: hidden;
    }
    .fx {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    .stage {
      position: relative;
      flex: none;
      margin-top: -24px;
    }
    .medal,
    .halo {
      position: absolute;
      left: 50%;
      top: 50%;
      translate: -50% -50%;
    }
    .medal {
      perspective: 700px;
      filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.6));
      /* Le fondu reste ici : une opacité animée sur la pièce aplatirait sa 3D (revers invisible). */
      animation: fade-in 0.2s linear calc(var(--lead) + var(--medal-at)) both;
    }
    /* Une pièce : la médaille devant, un revers d'or derrière, pour qu'on ne la voie jamais à l'envers. */
    .coin {
      position: relative;
      transform-style: preserve-3d;
      animation: medal-in 1.5s cubic-bezier(0.2, 0.7, 0.2, 1) calc(var(--lead) + var(--medal-at)) both;
    }
    .coin app-medal {
      display: block;
      backface-visibility: hidden;
    }
    .back {
      position: absolute;
      inset: calc(var(--d) * 0.03);
      border-radius: 50%;
      transform: rotateY(180deg);
      backface-visibility: hidden;
      background:
        radial-gradient(circle at 50% 50%, transparent 58%, rgba(80, 50, 0, 0.45) 59%, transparent 61%),
        radial-gradient(circle at 32% 26%, #fff6cf, #eac65c 38%, #a2711a 78%, #f3d681);
      box-shadow: inset 0 0 0 calc(var(--d) * 0.035) #c9971c;
    }
    /* Lueur bleu ciel qui s'allume quand la médaille se pose. */
    .halo {
      width: 62%;
      aspect-ratio: 1;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(100, 210, 255, 0.5), rgba(100, 210, 255, 0) 68%);
      animation: halo 1.6s var(--ease-out) calc(var(--lead) + var(--medal-at) + 0.75s) both;
    }
    .content {
      position: relative;
      max-width: 360px;
      width: 100%;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-top: -20px;
    }
    .eyebrow {
      color: #64d2ff;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--text-at)) both;
    }
    h2 {
      font-size: 30px;
      font-weight: 800;
      margin: 10px 0 4px;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--text-at) + 0.1s) both;
    }
    p {
      font-size: 17px;
      margin: 4px 0 22px;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--text-at) + 0.2s) both;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      width: 100%;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--text-at) + 0.3s) both;
    }
    /* La médaille arrive de loin en tournoyant, ralentit, dépasse un peu et se pose. */
    @keyframes medal-in {
      0% {
        transform: scale(0.15) rotateY(-1080deg);
      }
      62% {
        transform: scale(1.1) rotateY(-25deg);
      }
      80% {
        transform: scale(0.97) rotateY(10deg);
      }
      100% {
        transform: scale(1) rotateY(0deg);
      }
    }
    @keyframes halo {
      0% {
        opacity: 0;
        transform: scale(0.6);
      }
      30% {
        opacity: 1;
        transform: scale(1.15);
      }
      100% {
        opacity: 0.45;
        transform: scale(1);
      }
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(14px) scale(0.96);
      }
    }
  `,
})
export class StepsAward {
  readonly steps = input.required<number>();
  readonly goal = input.required<number>();
  readonly replay = input(false);

  private readonly store = inject(RingsStore);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('fx');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly ok = viewChild<ElementRef<HTMLButtonElement>>('ok');
  private fx: Vfx | null = null;

  protected readonly art = computed(() => stepsGoalArt(this.goal()));
  protected readonly size = Math.min(window.innerWidth, 440);
  /** La médaille tient dans l'anneau (rayon 0,3 × la taille de la scène). */
  protected readonly medalSize = Math.round(this.size * 0.47);
  protected readonly medalAt = `${MEDAL_AT}s`;
  protected readonly textAt = `${TEXT_AT}s`;
  /** Incrémenté par « Revoir » : le @for recrée la scène et rejoue les animations CSS. */
  protected readonly round = signal(0);
  /** À l'ouverture, on laisse la page se poser derrière avant de lancer l'animation (comme RingBurst). */
  protected readonly lead = computed(() => (this.round() === 0 && !this.replay() ? '0.55s' : '0s'));
  protected readonly fmt = n0;

  constructor() {
    effect(onCleanup => {
      const canvas = this.canvas()?.nativeElement;
      const stage = this.stage()?.nativeElement;
      if (!canvas || !stage) return;
      const lead = untracked(() => (this.round() === 0 && !this.replay() ? 550 : 0));
      const box = canvas.getBoundingClientRect();
      const at = stage.getBoundingClientRect();
      const cx = at.left - box.left + at.width / 2;
      const cy = at.top - box.top + at.height / 2;
      const fx = new Vfx(
        canvas,
        { style: 'sparkler', colors: [CLASSIC.steps] },
        {
          cx,
          cy,
          size: this.size,
          stillAt: reducedMotion() ? 4 : undefined,
          onHit: () => navigator.userActivation?.hasBeenActive && navigator.vibrate?.([20, 40, 40]),
          overlay: (ctx, t) => this.counter(ctx, t, cx, cy, untracked(this.steps)),
        },
      );
      this.fx = fx;
      const timer = setTimeout(() => fx.play(), lead);
      onCleanup(() => {
        clearTimeout(timer);
        fx.destroy();
      });
    });

    effect(() => this.ok()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.fx?.destroy());
  }

  /** Compteur de pas au centre pendant le tracé ; il s'efface quand la médaille arrive. */
  private counter(ctx: CanvasRenderingContext2D, t: number, cx: number, cy: number, steps: number): void {
    const out = Math.min(1, Math.max(0, (t - (MEDAL_AT - 0.2)) / 0.25));
    if (out >= 1) return;
    const u = Math.min(1, Math.max(0, (t - 0.3) / 0.95));
    const value = steps * (1 - (1 - u) ** 3);
    const s = this.size;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1 - 0.25 * out, 1 - 0.25 * out);
    ctx.globalAlpha = Math.min(1, t / 0.25) * (1 - out);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(s * 0.1)}px ${FONT}`;
    ctx.fillText(n0(Math.round(value)), 0, -s * 0.012);
    ctx.fillStyle = CLASSIC.steps.color;
    ctx.font = `700 ${Math.round(s * 0.036)}px ${FONT}`;
    ctx.fillText(tr('pas').toUpperCase(), 0, s * 0.07);
    ctx.restore();
  }

  protected again(): void {
    this.round.update(r => r + 1);
  }

  protected close(): void {
    this.store.dismiss();
  }
}
