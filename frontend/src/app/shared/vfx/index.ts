import { FxColors, Kit } from './core';
import { BubblesScene } from './bubbles';
import { EclipseScene } from './eclipse';
import { FireworksScene } from './fireworks';
import { PlasmaScene } from './plasma';
import { Scene } from './scene';
import { SilkScene } from './silk';
import { SmokeScene } from './smoke';
import { SparklerScene } from './sparkler';
import { StarScene } from './star';

export type { FxColors } from './core';

/**
 * Les effets de célébration, d'après les animations « anneaux fermés » et récompenses de l'Apple Watch :
 * silk      fils de soie torsadés tracés par une comète (objectifs du jour) ;
 * ribbon    grosse comète et large ruban qui se défait en fils (records de pas) ;
 * smoke     anneau de fumée qui se dissipe (semaines) ;
 * plasma    anneau de plasma et éclairs ;
 * bubbles   grappe de bulles de glace qui éclate en anneaux de couleur (Prisme) ;
 * eclipse   couronne d'étincelles autour d'un disque sombre, qui explose (Supernova, Constellation) ;
 * fire      la même en feu, avec des braises qui montent ;
 * star      étoile d'or dessinée au cierge magique, qui s'effrite (Journée complète) ;
 * sparkler  anneau tracé au cierge magique, étincelles qui retombent (objectif de pas) ;
 * fireworks feu d'artifice dont la gerbe centrale écrit un chiffre, ciel étoilé et pluie d'or (trophées de poids) ;
 * love      le même avec un grand cœur de feu et des cœurs qui montent (17K de Wijden).
 */
export type VfxStyle = 'silk' | 'ribbon' | 'smoke' | 'plasma' | 'bubbles' | 'eclipse' | 'fire' | 'star' | 'sparkler' | 'fireworks' | 'love';

export interface VfxSpec {
  style: VfxStyle;
  /** silk : une couleur par anneau ; autres effets : palette répartie sur la forme. */
  colors: FxColors[];
  /** Intensité, de 1 (rare) à 4 (mythique). */
  power?: number;
  /** fireworks : texte écrit par la gerbe centrale (« −5 », « 69 kg »). */
  text?: string;
}

export interface VfxOptions {
  /** Centre de la scène (px CSS, dans le canvas) et taille du carré où loge la forme. */
  cx: number;
  cy: number;
  size: number;
  /** Image fixe à cet instant (Réduire les animations). */
  stillAt?: number;
  /** Au choc (fermeture, éclatement) : retour haptique. */
  onHit?: () => void;
  /** Dessin par-dessus la scène (compteur de pas…). */
  overlay?: (ctx: CanvasRenderingContext2D, t: number) => void;
}

export function createScene(kit: Kit, spec: VfxSpec): Scene {
  const power = spec.power ?? 2;
  switch (spec.style) {
    case 'silk':
      return new SilkScene(kit, spec.colors);
    case 'ribbon':
      return new SilkScene(kit, spec.colors, true);
    case 'smoke':
      return new SmokeScene(kit, spec.colors);
    case 'plasma':
      return new PlasmaScene(kit, spec.colors, power);
    case 'bubbles':
      return new BubblesScene(kit, spec.colors);
    case 'eclipse':
      return new EclipseScene(kit, spec.colors, power);
    case 'fire':
      return new EclipseScene(kit, spec.colors, power, true);
    case 'star':
      return new StarScene(kit, spec.colors);
    case 'sparkler':
      return new SparklerScene(kit, spec.colors[0]);
    case 'fireworks':
      return new FireworksScene(kit, spec.colors, power, { text: spec.text });
    case 'love':
      return new FireworksScene(kit, spec.colors, power, { love: true });
  }
}

/**
 * Joue un effet sur un canvas plein écran. Le canvas suit la taille de son conteneur ; la scène est
 * dessinée autour de (cx, cy), à l'échelle de size, et déborde librement (étincelles, explosions).
 */
export class Vfx {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dpr: number;
  private readonly w: number;
  private readonly h: number;
  private scene!: Scene;
  private raf = 0;
  private t0 = 0;
  private prev = 0;
  private hit = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly spec: VfxSpec,
    private readonly options: VfxOptions,
  ) {
    const rect = canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width));
    this.h = Math.max(1, Math.round(rect.height));
    // Au-delà de 2, l'œil ne voit plus la différence mais le GPU, si : on plafonne.
    this.dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4e6 / (this.w * this.h)));
    canvas.width = Math.round(this.w * this.dpr);
    canvas.height = Math.round(this.h * this.dpr);
    this.ctx = canvas.getContext('2d')!;
    this.reset();
  }

  get timing(): { hitAt: number; textAt: number } {
    return { hitAt: this.scene.hitAt, textAt: this.scene.textAt };
  }

  private reset(): void {
    const { cx, cy, size } = this.options;
    const kit: Kit = { ctx: this.ctx, w: this.w, h: this.h, cx, cy, s: size, k: size / 400, dpr: this.dpr };
    this.scene = createScene(kit, this.spec);
    this.hit = false;
  }

  /** Lance (ou relance) l'effet depuis le début. */
  play(): void {
    cancelAnimationFrame(this.raf);
    if (this.t0 || this.hit) this.reset();
    const still = this.options.stillAt;
    if (still != null) {
      // Image fixe : on fait vivre la scène jusqu'à l'instant voulu, sans afficher les étapes.
      const dt = 1 / 20;
      for (let t = 0; t < still; t += dt) this.frame(t, dt);
      return;
    }
    this.t0 = this.prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.prev) / 1000);
      this.prev = now;
      this.frame((now - this.t0) / 1000, dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  private frame(t: number, dt: number): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);
    this.scene.render(t, dt);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.options.overlay?.(ctx, t);
    if (!this.hit && t >= this.scene.hitAt) {
      this.hit = true;
      if (this.options.stillAt == null) this.options.onHit?.();
    }
  }
}
