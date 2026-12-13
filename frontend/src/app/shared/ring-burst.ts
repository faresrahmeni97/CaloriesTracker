import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RingsStore } from '../core/rings-store';
import { Vfx } from './vfx';
import { TPipe } from '../core/i18n/i18n';
import { StepsAward } from './steps-award';
import { Medal } from './medal';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Plein écran « anneaux fermés ». Objectifs du jour : animation classique, chaque anneau dans sa couleur.
 * Défis : animation rare, les anneaux se dissolvent en filaments d'énergie puis se reforment dans un flash.
 * Objectif de pas : sa propre animation, l'anneau bleu ciel et sa médaille (StepsAward).
 * Passe avant la célébration des trophées. « Revoir » rejoue tout.
 */
@Component({
  selector: 'app-ring-burst',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal, StepsAward, TPipe],
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    @for (s of current(); track s.id) {
      @if (s.steps; as st) {
        <app-steps-award [steps]="st.value" [goal]="st.goal" [replay]="s.replay" />
      } @else {
        <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="rb-title" aria-describedby="rb-desc">
          <canvas #fx class="fx" aria-hidden="true"></canvas>
          <div #stage class="stage" [style.width.px]="size" [style.height.px]="size">
            @if (s.image) {
              @for (r of [round()]; track r) {
                <div class="portrait" [style.--lead]="lead()" [style.--at]="popAt()" aria-hidden="true">
                  <div class="aura"></div>
                  <img [src]="s.image" alt="" decoding="async" />
                </div>
              }
            }
            @if (s.medal; as m) {
              @for (r of [round()]; track r) {
                <div class="medal-halo" [style.--lead]="lead()" [style.--at]="popAt()" [style.--halo]="m.halo" aria-hidden="true"></div>
                <div class="medal" [style.--lead]="lead()" [style.--at]="popAt()" aria-hidden="true">
                  <div class="coin" [class.silver]="m.art.metal === 'silver'" [style.--d.px]="medalSize">
                    <app-medal [art]="m.art" [size]="medalSize" [shine]="true" />
                    <div class="back"></div>
                  </div>
                </div>
              }
            }
          </div>
          @for (r of [round()]; track r) {
            <div class="content" [style.--lead]="lead()" [style.--at]="textAt()">
              @if (s.eyebrow) {
                <div class="eyebrow">{{ s.eyebrow }}</div>
              }
              @if (s.chip; as c) {
                <div class="chip" [class.shimmer]="s.tier >= 2" [class.dark]="c.dark" [style.background]="c.background">{{ c.label }}</div>
              }
              <h2 id="rb-title">{{ s.title }}</h2>
              <p id="rb-desc" class="muted">{{ s.subtitle }}</p>
              <div class="actions">
                <button type="button" class="btn secondary" (click)="again()">{{ 'Revoir' | t }}</button>
                <button #ok type="button" class="btn" (click)="close()">{{ 'Continuer' | t }}</button>
              </div>
            </div>
          }
        </div>
      }
    }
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
      /* Fond opaque, sans backdrop-filter : rien à recomposer derrière le canvas à chaque image. */
      background: radial-gradient(circle at 50% 40%, #101014, #000 72%);
      animation: fade-in 0.4s var(--ease-out) both;
      overflow: hidden;
    }
    /* L'effet occupe tout l'écran (étincelles, explosions) ; la scène reste centrée sur .stage. */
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
    /* Illustration d'un trophée personnel : elle jaillit au choc, rebondit, puis flotte en battant comme un cœur. */
    .portrait {
      position: absolute;
      inset: 0 9% 18%;
      animation: portrait-in 0.9s cubic-bezier(0.2, 0.9, 0.25, 1.25) calc(var(--lead) + var(--at)) both;
    }
    .portrait img {
      position: relative;
      width: 100%;
      height: 100%;
      display: block;
      filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.55));
      animation: float 3.2s ease-in-out calc(var(--lead) + var(--at) + 0.9s) infinite;
    }
    .aura {
      position: absolute;
      inset: -6%;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(255, 63, 142, 0.55), rgba(255, 215, 106, 0.18) 45%, rgba(255, 63, 142, 0) 70%);
      animation: beat 1.6s ease-in-out calc(var(--lead) + var(--at)) infinite;
    }
    /* Médaille d'un trophée de poids : elle arrive de loin en tournoyant comme une pièce et se pose (voir StepsAward). */
    .medal,
    .medal-halo {
      position: absolute;
      left: 50%;
      top: 50%;
      translate: -50% -50%;
    }
    .medal {
      perspective: 700px;
      filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.6));
      /* Le fondu reste ici : une opacité animée sur la pièce aplatirait sa 3D (revers invisible). */
      animation: fade-in 0.2s linear calc(var(--lead) + var(--at)) both;
    }
    .coin {
      position: relative;
      transform-style: preserve-3d;
      animation: medal-in 1.5s cubic-bezier(0.2, 0.7, 0.2, 1) calc(var(--lead) + var(--at)) both;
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
    .silver .back {
      background:
        radial-gradient(circle at 50% 50%, transparent 58%, rgba(40, 40, 52, 0.4) 59%, transparent 61%),
        radial-gradient(circle at 32% 26%, #ffffff, #dcdce2 38%, #8c8c95 78%, #f6f6f9);
      box-shadow: inset 0 0 0 calc(var(--d) * 0.035) #9b9ba4;
    }
    .medal-halo {
      width: 70%;
      aspect-ratio: 1;
      border-radius: 50%;
      background: radial-gradient(circle, color-mix(in srgb, var(--halo) 60%, transparent), transparent 68%);
      animation: halo 1.6s var(--ease-out) calc(var(--lead) + var(--at) + 0.75s) both;
    }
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
        opacity: 0.55;
        transform: scale(1);
      }
    }
    @keyframes portrait-in {
      0% {
        opacity: 0;
        transform: scale(0.2) rotate(-14deg);
      }
      45% {
        opacity: 1;
      }
      70% {
        transform: scale(1.06) rotate(3deg);
      }
      100% {
        transform: scale(1) rotate(0deg);
      }
    }
    @keyframes float {
      0%,
      100% {
        transform: translateY(0) rotate(-1.5deg);
      }
      50% {
        transform: translateY(-8px) rotate(1.5deg);
      }
    }
    @keyframes beat {
      0%,
      100% {
        transform: scale(0.92);
        opacity: 0.7;
      }
      15% {
        transform: scale(1.06);
        opacity: 1;
      }
      30% {
        transform: scale(0.97);
      }
      45% {
        transform: scale(1.04);
        opacity: 0.9;
      }
    }
    .content {
      position: relative;
      max-width: 360px;
      width: 100%;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-top: -28px;
    }
    .chip {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 6px 12px;
      border-radius: 999px;
      color: #fff;
      background-size: 200% 100% !important;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--at)) both;
    }
    .eyebrow + .chip {
      margin-top: 8px;
    }
    .chip.dark {
      color: #1a1205;
    }
    .chip.shimmer {
      animation:
        rise 0.6s var(--spring) calc(var(--lead) + var(--at) + 0.0s) both,
        shimmer 2.4s linear calc(var(--lead) + var(--at) + 0.6s) infinite;
    }
    .eyebrow {
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--at) + 0.0s) both;
    }
    h2 {
      font-size: 30px;
      font-weight: 800;
      margin: 12px 0 4px;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--at) + 0.1s) both;
    }
    p {
      font-size: 17px;
      margin: 4px 0 22px;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--at) + 0.2s) both;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      width: 100%;
      animation: rise 0.6s var(--spring) calc(var(--lead) + var(--at) + 0.3s) both;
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
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
  `,
})
export class RingBurst {
  private readonly store = inject(RingsStore);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('fx');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly ok = viewChild<ElementRef<HTMLButtonElement>>('ok');
  private fx: Vfx | null = null;
  protected readonly size = Math.min(window.innerWidth, 440);

  /** Tableau d'un élément : le @for recrée le canvas à chaque animation de la file. */
  protected readonly current = computed(() => this.store.queue().slice(0, 1));
  /** Incrémenté par « Revoir » pour rejouer aussi l'apparition des textes. */
  protected readonly round = signal(0);
  /** Attente avant l'animation (voir plus bas), répercutée sur l'apparition des textes. */
  protected readonly lead = computed(() => (this.round() === 0 && !this.current()[0]?.replay ? '0.55s' : '0s'));
  /** Les textes arrivent au moment fort de l'effet (fermeture, éclatement). */
  protected readonly textAt = signal('1s');
  /** L'illustration ou la médaille arrive juste avant les textes, quand le motif central se défait. */
  protected readonly popAt = signal('1.75s');
  protected readonly medalSize = Math.round(this.size * 0.47);

  constructor() {
    effect(onCleanup => {
      const canvas = this.canvas()?.nativeElement;
      const stage = this.stage()?.nativeElement;
      const show = this.current()[0];
      if (!canvas || !stage || !show) return;
      untracked(() => this.round.set(0));
      const box = canvas.getBoundingClientRect();
      const at = stage.getBoundingClientRect();
      const fx = new Vfx(canvas, show.fx, {
        cx: at.left - box.left + at.width / 2,
        cy: at.top - box.top + at.height / 2,
        size: this.size,
        stillAt: reducedMotion() ? 4 : undefined,
        // Retour haptique là où le navigateur le permet (Android), après un geste de l'utilisateur.
        onHit: () => navigator.userActivation?.hasBeenActive && navigator.vibrate?.([30, 50, 60]),
      });
      this.fx = fx;
      untracked(() => {
        this.textAt.set(`${Math.max(0, fx.timing.textAt - 0.1)}s`);
        this.popAt.set(`${Math.max(0, fx.timing.textAt - 0.4)}s`);
      });
      // À l'ouverture de l'app, la page se charge encore derrière : on laisse le fond apparaître
      // et la page se poser avant de lancer l'animation, pour qu'aucune image ne saute.
      const timer = setTimeout(() => fx.play(), show.replay ? 0 : 550);
      onCleanup(() => {
        clearTimeout(timer);
        fx.destroy();
      });
    });

    effect(() => this.ok()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.fx?.destroy());
  }

  protected again(): void {
    this.fx?.play();
    this.round.update(r => r + 1);
  }

  protected close(): void {
    this.store.dismiss();
  }
}
