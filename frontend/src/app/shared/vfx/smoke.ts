import { FxColors, Kit, TAU, TOP, blit, clamp01, easeOutCubic, glowSprite, paletteAt, rand, rgb, smoothstep } from './core';
import { Fluid } from './fluid';
import { Scene } from './scene';

const START = TOP + 0.45;
const FROM = 0.12;
const DRAW = 0.9;
/** Grille des vitesses (la fumée vit sur une grille deux fois plus fine). */
const N = 128;
const M = N * 2;
/** Côté de la zone simulée, en part de la taille de la scène. */
const SPAN = 1.15;

/**
 * Fumée (défis de la semaine) : une tête incandescente fait le tour et entraîne derrière elle un vrai
 * fluide (voir fluid.ts) ; la fumée s'enroule en volutes, s'effiloche en filaments, puis se dissipe
 * lentement. Ensuite, quelques bouffées l'entretiennent, plus discrètes.
 */
export class SmokeScene implements Scene {
  readonly hitAt = FROM + DRAW;
  readonly textAt = FROM + DRAW + 0.15;
  private readonly fluid = new Fluid(N, M);
  private readonly cell: number;
  private readonly ring: number;
  private last = START;
  private debt = 0;
  /** Temps à simuler en attente, et simulation une image sur deux sur les appareils lents. */
  private pending = 0;
  private slow = false;
  private frameNo = 0;
  /** Coût moyen d'un pas de simulation (ms), mesuré après les premiers pas (le moteur JS chauffe). */
  private cost = 0;
  private steps = 0;
  private readonly image: ImageData;
  private readonly canvas = document.createElement('canvas');
  private readonly glow = document.createElement('canvas');
  /** Teinte de chaque pixel selon son angle (couleur, puis blanc chaud), calculée une fois. */
  private readonly tone: Uint8ClampedArray;
  /** Opacité et part de blanc selon la densité (table, pour ne pas calculer d'exponentielle par pixel). */
  private readonly alphaLut = new Float32Array(301);
  private readonly hotLut = new Float32Array(301);

  constructor(
    private readonly kit: Kit,
    private readonly stops: FxColors[],
  ) {
    this.cell = (kit.s * SPAN) / N;
    this.ring = (kit.s * 0.3) / this.cell;
    // La fumée ne s'éloigne guère de l'anneau : inutile de calculer au centre ni dans les coins.
    this.fluid.region(this.ring - 16, this.ring + 27);
    this.canvas.width = this.canvas.height = M;
    this.glow.width = this.glow.height = M / 4;
    this.image = this.canvas.getContext('2d')!.createImageData(M, M);
    this.tone = new Uint8ClampedArray(M * M * 6);
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        const a = Math.atan2(j - M / 2, i - M / 2);
        const c = paletteAt(stops, around(a));
        const [r, g, b] = rgb(c.color);
        const [hr, hg, hb] = rgb(c.hot);
        this.tone.set([r, g, b, hr, hg, hb], (j * M + i) * 6);
      }
    }
    for (let q = 0; q <= 300; q++) {
      const d = q / 100;
      // Courbe contrastée (sans saturer) : les filaments se détachent des creux plus sombres.
      this.alphaLut[q] = clamp01(d / 0.9) ** 1.15;
      // Couleur saturée ; le blanc chaud n'apparaît que là où la fumée est très épaisse.
      this.hotLut[q] = smoothstep(1.2, 2.6, d) * 0.55;
    }
    for (const s of stops) [glowSprite(s.color), glowSprite(s.hot, 0.3)];
  }

  render(t: number, dt: number): void {
    const u = clamp01((t - FROM) / DRAW);
    const head = START + TAU * easeOutCubic(u * 0.85 + u * u * 0.15);
    if (t >= FROM && u < 1) this.trail(this.last, head);
    this.last = head;
    if (dt > 0) {
      this.stir(t, dt);
      this.pending += dt;
      // Sur un appareil lent, la fumée (qui bouge lentement) est simulée une image sur deux, à pas doublé ;
      // la tête et l'affichage restent à pleine cadence.
      if (!this.slow || this.frameNo++ % 2 === 0) {
        // Pleine densité pendant le tracé, puis la fumée se dissipe ; un peu reste, entretenu.
        const fade = t < this.hitAt + 1 ? 0.05 : 1.25;
        const t0 = performance.now();
        this.fluid.step(Math.min(this.pending, 1 / 20), 14, 1.1, fade);
        this.pending = 0;
        const spent = performance.now() - t0;
        if (++this.steps > 6) {
          this.cost = this.cost ? this.cost * 0.8 + spent * 0.2 : spent;
          this.slow = this.slow ? this.cost > 2.5 : this.cost > 4;
        }
      }
    }
    this.draw();

    // Tête incandescente pendant le tracé.
    const { ctx, cx, cy } = this.kit;
    const fade = u < 1 ? clamp01((t - FROM) / 0.1) : 1 - clamp01((t - this.hitAt) / 0.3);
    if (fade > 0) {
      ctx.globalCompositeOperation = 'lighter';
      const r = this.ring * this.cell;
      const tone = paletteAt(this.stops, around(head));
      for (let s = 7; s >= 0; s--) {
        const a = head - s * 0.05;
        const g = 1 - s / 8;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        blit(ctx, glowSprite(tone.color), x, y, this.kit.s * 0.2 * (0.5 + 0.5 * g), 0.4 * g * fade);
        blit(ctx, glowSprite(tone.hot, 0.3), x, y, this.kit.s * 0.11 * g, 0.85 * g * fade);
      }
    }
  }

  /** La tête dépose de la fumée et entraîne le fluide dans sa course, tout le long de l'arc parcouru. */
  private trail(from: number, to: number): void {
    const c = N / 2;
    const step = 0.8 / this.ring;
    for (let a = from; a < to; a += step) {
      const x = c + this.ring * Math.cos(a);
      const y = c + this.ring * Math.sin(a);
      // Sens de la course (horaire) et normale vers l'extérieur.
      const tx = -Math.sin(a);
      const ty = Math.cos(a);
      // Beaucoup de petits dépôts d'intensité inégale sur toute la largeur de la bande : le courant les étire
      // ensuite en filaments, d'où l'aspect fibreux de la vraie fumée.
      for (let b = 0; b < 7; b++) {
        const o = rand(-6, 6);
        this.fluid.inject(x + Math.cos(a) * o + rand(-0.6, 0.6), y + Math.sin(a) * o + rand(-0.6, 0.6), rand(1, 2.4), rand(0.06, 0.26) * (1 - Math.abs(o) / 9));
      }
      // Entraînée par la tête, et bousculée en travers : de petits remous, pas de grandes boucles.
      const along = rand(8, 16);
      this.fluid.push(x, y, 3, tx * along, ty * along);
      const o = rand(-3, 3);
      const out = rand(-30, 30);
      this.fluid.push(x + Math.cos(a) * o, y + Math.sin(a) * o, 1.6, Math.cos(a) * out - tx * out * 0.3, Math.sin(a) * out - ty * out * 0.3);
    }
  }

  /** Remous : de petites poussées au hasard le long de l'anneau font naître des volutes ; après coup, de la fumée fraîche. */
  private stir(t: number, dt: number): void {
    const c = N / 2;
    // Turbulence fine : beaucoup de petites poussées dans la bande, et un léger gonflement vers l'extérieur.
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU);
      const r = this.ring + rand(-8, 10);
      const ang = rand(0, TAU);
      const f = rand(10, 32);
      const out = 5;
      this.fluid.push(c + r * Math.cos(a), c + r * Math.sin(a), rand(1.4, 2.6), Math.cos(ang) * f + Math.cos(a) * out, Math.sin(ang) * f + Math.sin(a) * out);
    }
    if (t > this.hitAt + 1.2) {
      this.debt += dt * 40;
      while (this.debt >= 1) {
        this.debt -= 1;
        const a = rand(0, TAU);
        const r = this.ring + rand(-2, 2);
        this.fluid.inject(c + r * Math.cos(a), c + r * Math.sin(a), rand(1, 2.2), rand(0.06, 0.16));
      }
    }
  }

  /** Densité → image (teinte de l'anneau, blanc chaud là où la fumée est épaisse), puis une lueur douce. */
  private draw(): void {
    const { ctx, cx, cy, s } = this.kit;
    const d = this.fluid.d;
    const px = this.image.data;
    const tone = this.tone;
    const dense = this.fluid.dense;
    for (let c = 0; c < dense.length; c++) {
      const k = dense[c];
      const q = Math.min(300, (d[k] * 100) | 0);
      const o = k * 4;
      if (q === 0) {
        px[o + 3] = 0;
        continue;
      }
      const h = this.hotLut[q];
      const t6 = k * 6;
      px[o] = tone[t6] + (tone[t6 + 3] - tone[t6]) * h;
      px[o + 1] = tone[t6 + 1] + (tone[t6 + 4] - tone[t6 + 1]) * h;
      px[o + 2] = tone[t6 + 2] + (tone[t6 + 5] - tone[t6 + 2]) * h;
      px[o + 3] = this.alphaLut[q] * 255;
    }
    this.canvas.getContext('2d')!.putImageData(this.image, 0, 0);
    const g = this.glow.getContext('2d')!;
    g.imageSmoothingQuality = 'low';
    g.clearRect(0, 0, M / 4, M / 4);
    g.drawImage(this.canvas, 0, 0, M / 4, M / 4);

    const L = s * SPAN;
    // Lissage bilinéaire simple : à cet agrandissement (×1,7) il ne se distingue pas du lissage « high »,
    // bien plus coûteux à chaque image.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.canvas, cx - L / 2, cy - L / 2, L, L);
    // Lueur : la même fumée, très floue (réduite puis agrandie), en fusion additive.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(this.glow, cx - L / 2, cy - L / 2, L, L);
    ctx.globalAlpha = 1;
  }
}

/** Position dans la palette selon l'angle : aller puis retour autour de l'anneau, sans couture au départ. */
function around(a: number): number {
  const f = ((((a - START) % TAU) + TAU) % TAU) / TAU;
  return 1 - Math.abs(2 * f - 1);
}
