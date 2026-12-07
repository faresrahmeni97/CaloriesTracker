import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { AchievementsStore, Celebrated } from '../core/achievements-store';
import { RingsStore } from '../core/rings-store';
import { Achievement } from '../core/api/models';
import { badgeArt } from './badge-art';
import { CelebrationFx, CelebrationKind } from './celebration-fx';
import { Medal } from './medal';
import { TPipe } from '../core/i18n/i18n';

/** Surtout des paillettes d'or, quelques éclats de couleur. */
const CONFETTI_COLORS = ['#ffe9a3', '#ffd23f', '#e0a526', '#fff6d6', '#f5c242', '#fa114f', '#c99a2e', '#3fd0ff'];

/** Moment où le texte apparaît, une fois la médaille arrivée (s). */
const TEXT_AT: Record<CelebrationKind, number> = {
  steps: 2.5,
  activity: 1.5,
  nutrition: 1.7,
  weight: 1.5,
  consistency: 1.95,
};

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Le moment fort : un trophée tout juste gagné, avec une mise en scène propre à sa famille
 * (empreintes pour les pas, brasier pour l'activité, anneaux pour la nutrition, bulles pour le poids,
 * calendrier pour la régularité). Un trophée à la fois ; « Continuer » ou Échap passe au suivant.
 */
@Component({
  selector: 'app-celebration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Medal, TPipe],
  host: { '(document:keydown.escape)': 'next()', '(window:resize)': 'fx?.resize()' },
  template: `
    @for (b of current(); track b.id + b.count + (b.replay ? '-r' : '')) {
      <div class="overlay" [class]="'overlay k-' + (kind(b) ?? 'default')" role="dialog" aria-modal="true" aria-labelledby="cel-title" aria-describedby="cel-desc">
        <canvas #fx class="fx" aria-hidden="true"></canvas>
        @if (!kind(b)) {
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
        }

        <div class="content" [style.--at.s]="textAt(b)">
          <div class="eyebrow tag">{{ (b.replay ? 'Trophée' : b.count > 1 ? 'Trophée regagné' : 'Nouveau trophée') | t }}</div>
          <div #stage class="stage">
            <div class="halo" [style.background]="halo(b)"></div>
            <app-medal class="enter" [art]="art(b)" [size]="196" [shine]="true" [tilt]="true" />
          </div>
          <h2 id="cel-title">{{ b.title }}</h2>
          @if (b.count > 1) {
            <div class="count">{{ 'Obtenu {n} fois' | t: { n: b.count } }}</div>
          }
          <p id="cel-desc" class="muted">{{ b.description }}</p>
          <button #ok type="button" class="btn" (click)="next()">{{ (remaining() > 0 ? 'Suivant' : 'Continuer') | t }}</button>
          @if (remaining() > 0) {
            <p class="muted small">{{ (remaining() > 1 ? 'Encore {n} trophées' : 'Encore {n} trophée') | t: { n: remaining() } }}</p>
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
      /* Fond opaque : la page derrière ne distrait pas, et rien à recomposer sous le canvas. */
      background: radial-gradient(circle at 50% 38%, #1d1d21, #000 70%);
      animation: overlay-in 0.35s var(--ease-out) both;
      overflow: hidden;
    }
    .fx {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .content {
      position: relative;
      max-width: 360px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      --at: 0.9s;
    }
    .tag {
      color: var(--c-burned);
      animation: text-in 0.5s var(--spring) var(--at) both;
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
      animation:
        fade-in 0.6s ease-out var(--halo-at, 0.4s) both,
        halo 2.4s ease-in-out 1s infinite alternate;
    }
    .enter {
      position: relative;
      animation: medal-in 1.5s cubic-bezier(0.16, 0.9, 0.3, 1.04) both;
    }
    h2 {
      font-size: 28px;
      font-weight: 700;
      margin: 8px 0 4px;
      animation: text-in 0.5s var(--spring) calc(var(--at) + 0.1s) both;
    }
    .count {
      font-family: var(--font-rounded);
      font-weight: 700;
      color: var(--c-burned);
      animation: text-in 0.5s var(--spring) calc(var(--at) + 0.15s) both;
    }
    p {
      font-size: 17px;
      margin: 8px 0 22px;
      animation: text-in 0.5s var(--spring) calc(var(--at) + 0.2s) both;
    }
    .btn {
      max-width: 280px;
      animation: text-in 0.5s var(--spring) calc(var(--at) + 0.3s) both;
    }
    .small {
      font-size: 13px;
      margin-top: 12px;
    }

    /* ── Entrées de la médaille, une par famille ── */

    /* Pas : elle arrive en marchant, à petits bonds, au bout des empreintes. */
    .k-steps .enter {
      animation: walk-in 1.3s cubic-bezier(0.3, 0.7, 0.3, 1) 1.25s both;
    }
    .k-steps .halo {
      --halo-at: 1.6s;
    }
    /* Activité : elle surgit du brasier, chauffée à blanc, puis refroidit. */
    .k-activity .enter {
      animation: rise-fire 1.3s cubic-bezier(0.2, 0.9, 0.3, 1.05) 0.35s both;
    }
    /* Nutrition : elle tourne sur elle-même pendant que les anneaux se ferment autour. */
    .k-nutrition .enter {
      animation: medal-in 1.6s cubic-bezier(0.16, 0.9, 0.3, 1.04) 0.15s both;
    }
    /* Les anneaux et le calendrier entourent la médaille : on leur laisse de la place. */
    .k-nutrition .stage,
    .k-consistency .stage {
      margin: 64px 0 56px;
    }
    /* Poids : elle s'élève, légère, puis flotte. */
    .k-weight .enter {
      animation:
        float-up 1.5s cubic-bezier(0.2, 0.8, 0.3, 1) both,
        bob 3.2s ease-in-out 1.5s infinite alternate;
    }
    /* Régularité : quand le dernier jour s'allume, elle tombe comme un tampon et fait trembler l'écran. */
    .k-consistency .enter {
      animation: stamp 0.6s cubic-bezier(0.5, 0, 0.6, 1.4) 1.3s both;
    }
    .k-consistency .content {
      animation: shake 0.4s ease-out 1.75s;
    }
    .k-consistency .halo {
      --halo-at: 1.6s;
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
    @keyframes fade-in {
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
    @keyframes walk-in {
      0% {
        opacity: 0;
        transform: translate(0, 90px) scale(0.55) rotate(-10deg);
      }
      20% {
        opacity: 1;
        transform: translate(0, 52px) scale(0.68) rotate(8deg);
      }
      40% {
        transform: translate(0, 46px) scale(0.78) rotate(-7deg);
      }
      60% {
        transform: translate(0, 14px) scale(0.9) rotate(6deg);
      }
      80% {
        transform: translate(0, 8px) scale(0.97) rotate(-3deg);
      }
      100% {
        transform: translate(0, 0) scale(1) rotate(0deg);
      }
    }
    @keyframes rise-fire {
      0% {
        opacity: 0;
        transform: translateY(170px) scale(0.5);
        filter: brightness(2.6) saturate(1.6);
      }
      55% {
        opacity: 1;
        transform: translateY(-14px) scale(1.06);
        filter: brightness(1.8) saturate(1.3);
      }
      100% {
        transform: translateY(0) scale(1);
        filter: brightness(1) saturate(1);
      }
    }
    @keyframes float-up {
      0% {
        opacity: 0;
        transform: translateY(220px) scale(0.85);
      }
      70% {
        opacity: 1;
        transform: translateY(-16px) scale(1);
      }
      100% {
        transform: translateY(-8px);
      }
    }
    @keyframes bob {
      from {
        transform: translateY(-8px) rotate(-1.5deg);
      }
      to {
        transform: translateY(6px) rotate(1.5deg);
      }
    }
    @keyframes stamp {
      0% {
        opacity: 0;
        transform: scale(2.5);
      }
      60% {
        opacity: 1;
        transform: scale(0.9);
      }
      82% {
        transform: scale(1.05);
      }
      100% {
        transform: scale(1);
      }
    }
    @keyframes shake {
      0%,
      100% {
        transform: translate(0, 0);
      }
      20% {
        transform: translate(-6px, 3px);
      }
      40% {
        transform: translate(5px, -3px);
      }
      60% {
        transform: translate(-3px, 2px);
      }
      80% {
        transform: translate(2px, -1px);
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
  private readonly rings = inject(RingsStore);
  private readonly ok = viewChild<ElementRef<HTMLButtonElement>>('ok');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('fx');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  protected fx: CelebrationFx | null = null;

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

    // Décor animé de la famille du trophée affiché.
    effect(onCleanup => {
      const canvas = this.canvas()?.nativeElement;
      const stage = this.stage()?.nativeElement;
      const badge = this.current()[0];
      const kind = badge && this.kind(badge);
      if (!canvas || !stage || !kind) return;
      const fx = new CelebrationFx(canvas, kind, {
        // Position finale de la médaille : le conteneur ne bouge pas, seule la médaille entre en scène.
        medal: () => {
          const r = stage.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
        },
        still: reducedMotion(),
      });
      fx.play();
      this.fx = fx;
      onCleanup(() => fx.destroy());
    });
    inject(DestroyRef).onDestroy(() => this.fx?.destroy());
  }

  protected kind(b: Achievement): CelebrationKind | null {
    return b.category === 'challenge' ? null : b.category;
  }

  protected textAt(b: Celebrated): number {
    const kind = this.kind(b);
    return kind ? TEXT_AT[kind] : 0.9;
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
