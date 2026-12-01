import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { AchievementsStore } from '../core/achievements-store';
import { RingsStore } from '../core/rings-store';
import { Achievement } from '../core/api/models';
import { badgeArt } from './badge-art';
import { Medal } from './medal';

/** Surtout des paillettes d'or, quelques éclats de couleur. */
const CONFETTI_COLORS = ['#ffe9a3', '#ffd23f', '#e0a526', '#fff6d6', '#f5c242', '#fa114f', '#c99a2e', '#3fd0ff'];

/**
 * Le moment fort : un trophée tout juste gagné arrive en tournant sur lui-même, sous une pluie de confettis.
 * Un trophée à la fois ; « Continuer » ou Échap passe au suivant.
 */
@Component({
  selector: 'app-celebration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal],
  host: { '(document:keydown.escape)': 'next()' },
  template: `
    @for (b of current(); track b.id + b.count) {
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="cel-title" aria-describedby="cel-desc">
        <div class="confetti" aria-hidden="true">
          @for (c of confetti; track $index) {
            <i
              [style.left.%]="c.left"
              [style.top.px]="c.top"
              [style.background]="c.color"
              [style.width.px]="c.w"
              [style.animation-delay.s]="c.delay"
              [style.animation-duration.s]="c.dur"
              [style.--spin.deg]="c.spin"
            ></i>
          }
        </div>

        <div class="content">
          <div class="eyebrow tag">{{ b.count > 1 ? 'Trophée regagné' : 'Nouveau trophée' }}</div>
          <div class="stage">
            <div class="halo" [style.background]="halo(b)"></div>
            <app-medal class="spin-in" [art]="art(b)" [size]="196" [shine]="true" [tilt]="true" />
          </div>
          <h2 id="cel-title">{{ b.title }}</h2>
          @if (b.count > 1) {
            <div class="count">Obtenu {{ b.count }} fois</div>
          }
          <p id="cel-desc" class="muted">{{ b.description }}</p>
          <button #ok type="button" class="btn" (click)="next()">{{ remaining() > 0 ? 'Suivant' : 'Continuer' }}</button>
          @if (remaining() > 0) {
            <p class="muted small">Encore {{ remaining() }} {{ remaining() > 1 ? 'trophées' : 'trophée' }}</p>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .overlay {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 24px;
      background: radial-gradient(circle at 50% 38%, rgba(40, 40, 44, 0.92), rgba(0, 0, 0, 0.96) 70%);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      animation: overlay-in 0.35s var(--ease-out) both;
      overflow: hidden;
    }
    .content {
      position: relative;
      max-width: 360px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .tag {
      color: var(--c-burned);
      animation: text-in 0.5s var(--spring) 0.9s both;
    }
    .stage {
      position: relative;
      margin: 18px 0 10px;
      perspective: 700px;
    }
    .halo {
      position: absolute;
      inset: -40px;
      border-radius: 50%;
      filter: blur(30px);
      opacity: 0.55;
      animation: halo 2.4s ease-in-out 1s infinite alternate;
    }
    .spin-in {
      position: relative;
      animation: medal-in 1.5s cubic-bezier(0.16, 0.9, 0.3, 1.04) both;
    }
    h2 {
      font-size: 28px;
      font-weight: 700;
      margin: 8px 0 4px;
      animation: text-in 0.5s var(--spring) 1s both;
    }
    .count {
      font-family: var(--font-rounded);
      font-weight: 700;
      color: var(--c-burned);
      animation: text-in 0.5s var(--spring) 1.05s both;
    }
    p {
      font-size: 17px;
      margin: 8px 0 22px;
      animation: text-in 0.5s var(--spring) 1.1s both;
    }
    .btn {
      max-width: 280px;
      animation: text-in 0.5s var(--spring) 1.2s both;
    }
    .small {
      font-size: 13px;
      margin-top: 12px;
    }
    .confetti i {
      position: absolute;
      height: 12px;
      border-radius: 2px;
      opacity: 0.95;
      animation: fall 3s cubic-bezier(0.3, 0.6, 0.6, 1) both;
    }
    @keyframes overlay-in {
      from {
        opacity: 0;
      }
    }
    @keyframes medal-in {
      0% {
        opacity: 0;
        transform: rotateY(-620deg) scale(0.25);
      }
      40% {
        opacity: 1;
      }
      100% {
        transform: rotateY(0deg) scale(1);
      }
    }
    @keyframes text-in {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
    }
    @keyframes halo {
      from {
        transform: scale(0.9);
        opacity: 0.4;
      }
      to {
        transform: scale(1.05);
        opacity: 0.65;
      }
    }
    /* Les paillettes pivotent sur elles-mêmes en tombant : elles accrochent la lumière par éclats. */
    @keyframes fall {
      0% {
        transform: translateY(0) rotate(0deg) rotateX(0deg);
        filter: brightness(1);
      }
      25% {
        filter: brightness(1.6);
      }
      50% {
        filter: brightness(0.8);
      }
      75% {
        filter: brightness(1.5);
      }
      100% {
        transform: translateY(calc(110vh + 280px)) rotate(var(--spin, 540deg)) rotateX(1080deg);
        opacity: 0.9;
        filter: brightness(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .confetti {
        display: none;
      }
    }
  `,
})
export class Celebration {
  private readonly store = inject(AchievementsStore);
  private readonly ok = viewChild<ElementRef<HTMLButtonElement>>('ok');

  private readonly rings = inject(RingsStore);

  /**
   * Tableau d'un élément : le @for recrée la médaille (et rejoue l'animation) à chaque trophée.
   * Les anneaux passent d'abord : les trophées attendent la fin de leur animation.
   */
  protected readonly current = computed(() => (this.rings.queue().length ? [] : this.store.celebrations().slice(0, 1)));
  protected readonly remaining = computed(() => Math.max(0, this.store.celebrations().length - 1));

  protected readonly confetti = Array.from({ length: 42 }, (_, i) => ({
    left: (i * 29) % 100,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    w: 6 + (i % 3) * 2,
    top: -20 - ((i * 61) % 260),
    delay: ((i * 7) % 24) / 10,
    dur: 2.6 + ((i * 13) % 12) / 10,
    spin: 360 + ((i * 47) % 360),
  }));

  constructor() {
    effect(() => {
      const button = this.ok();
      if (!button) return;
      button.nativeElement.focus();
      // Retour haptique là où le navigateur le permet (Android), après un geste de l'utilisateur.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([25, 60, 35]);
    });
  }

  protected art = (b: Achievement) => badgeArt(b);
  protected halo = (b: Achievement) => {
    const a = badgeArt(b);
    return `radial-gradient(circle, ${a.from}, ${a.to} 45%, transparent 70%)`;
  };

  protected next(): void {
    this.store.dismissCelebration();
  }
}
