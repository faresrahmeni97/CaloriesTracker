import {
  FxColors, Kit, PUFF_VARIANTS, TAU, TOP, blit, clamp01, easeOutCubic, glowSprite, mix, noise3, paletteAt, puffSprite, rand,
} from './core';
import { Scene } from './scene';

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  /** Longueur de la mèche (sa largeur en fait la moitié). */
  size: number;
  alpha: number;
  life: number;
  max: number;
  sprite: HTMLCanvasElement;
  /** Bouffée d'entretien (après coup) : apparaît et disparaît en douceur. */
  idle: boolean;
  /** Reflet clair (fusion additive). */
  bright: boolean;
  /** Tourbillon du champ de bruit, recalculé une image sur deux. */
  cx: number;
  cy: number;
}

const START = TOP + 0.45;
const FROM = 0.12;
const DRAW = 0.9;

/**
 * Fumée (défis de la semaine) : une tête incandescente fait le tour en semant des volutes de fumée qui
 * s'enroulent sur elles-mêmes (champ de bruit sans divergence, comme un fluide), puis l'anneau de
 * fumée se dissipe lentement. Ensuite, de fines volutes l'entretiennent, plus discrètes.
 */
export class SmokeScene implements Scene {
  readonly hitAt = FROM + DRAW;
  readonly textAt = FROM + DRAW + 0.15;
  private puffs: Puff[] = [];
  private last = START;
  private readonly r: number;
  private readonly band: number;
  private readonly tones: { soft: HTMLCanvasElement[]; bright: HTMLCanvasElement[]; fx: FxColors }[];
  private debt = 0;
  private frameNo = 0;

  constructor(
    private readonly kit: Kit,
    stops: FxColors[],
  ) {
    this.r = kit.s * 0.3;
    this.band = kit.s * 0.06;
    // Quatre teintes réparties autour de l'anneau ; lutins préparés d'avance pour ne pas saccader.
    this.tones = [0, 0.33, 0.66, 1].map(f => {
      const fx = paletteAt(stops, f);
      const v = Array.from({ length: PUFF_VARIANTS }, (_, i) => i);
      glowSprite(fx.color);
      glowSprite(fx.hot, 0.3);
      return { fx, soft: v.map(i => puffSprite(fx.color, i)), bright: v.map(i => puffSprite(mix(fx.color, fx.hot, 0.55), i)) };
    });
  }

  private tone(a: number) {
    const f = (((a - START) % TAU) + TAU) % TAU / TAU;
    return this.tones[Math.min(3, Math.floor(f * 4))];
  }

  render(t: number, dt: number): void {
    const { ctx, cx, cy, k } = this.kit;
    const u = clamp01((t - FROM) / DRAW);
    const head = START + TAU * easeOutCubic(u * 0.85 + u * u * 0.15);
    if (t >= FROM && u < 1) this.emit(this.last, head);
    this.last = head;
    if (t > this.hitAt + 0.5) this.idle(dt);

    const f = 7 / this.kit.s;
    const dpr = this.kit.dpr;
    const odd = this.frameNo++ & 1;
    const alive: Puff[] = [];
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      // Champ de rotationnel : les volutes tournent sur elles-mêmes sans se tasser.
      // Il varie lentement : une moitié des volutes le recalcule à chaque image, l'autre à la suivante.
      if ((i & 1) === odd || p.life === dt) {
        const x = (p.x - cx) * f;
        const y = (p.y - cy) * f;
        const z = t * 0.35;
        const e = 0.05;
        p.cx = (noise3(x, y + e, z) - noise3(x, y - e, z)) / (2 * e);
        p.cy = -(noise3(x + e, y, z) - noise3(x - e, y, z)) / (2 * e);
      }
      const swirl = 15 * k;
      const d = Math.exp(-1.6 * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += (p.vx + p.cx * swirl) * dt;
      p.y += (p.vy + p.cy * swirl) * dt;
      p.rot += p.spin * dt;
      const lk = p.life / p.max;
      const a = p.idle ? Math.sin(Math.PI * lk) : clamp01(p.life / 0.1) * (1 - clamp01((lk - 0.45) / 0.55));
      const size = p.size * (1 + 0.45 * easeOutCubic(lk));
      if (a * p.alpha > 0.004) {
        // Corps de la fumée en fusion normale (elle sature dans sa couleur, sans virer au blanc),
        // reflets clairs en fusion additive.
        ctx.globalCompositeOperation = p.bright ? 'lighter' : 'source-over';
        const c = Math.cos(p.rot) * dpr;
        const s = Math.sin(p.rot) * dpr;
        ctx.setTransform(c, s, -s, c, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = a * p.alpha;
        ctx.drawImage(p.sprite, -size / 2, -size / 4, size, size / 2);
      }
      alive.push(p);
    }
    this.puffs = alive;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    // Tête incandescente pendant le tracé.
    const fade = u < 1 ? clamp01((t - FROM) / 0.1) : 1 - clamp01((t - this.hitAt) / 0.25);
    if (fade > 0) {
      const tone = this.tone(head).fx;
      for (let s = 7; s >= 0; s--) {
        const a = head - s * 0.05;
        const g = 1 - s / 8;
        const x = cx + this.r * Math.cos(a);
        const y = cy + this.r * Math.sin(a);
        blit(ctx, glowSprite(tone.color), x, y, this.band * 3.4 * (0.5 + 0.5 * g), 0.4 * g * fade);
        blit(ctx, glowSprite(tone.hot, 0.3), x, y, this.band * 1.9 * g, 0.85 * g * fade);
      }
    }
  }

  /** Sème des volutes tout le long de l'arc parcouru depuis l'image précédente (pas de trous à vitesse élevée). */
  private emit(from: number, to: number): void {
    const { cx, cy, k, s } = this.kit;
    const step = 0.03;
    for (let a = from; a < to; a += step) {
      const tone = this.tone(a);
      for (let layer = 0; layer < 2; layer++) {
        const bright = layer === 1;
        const rr = this.r + rand(-this.band, this.band) * (bright ? 0.5 : 1);
        const out = rand(-6, 13) * k;
        this.puffs.push({
          x: cx + rr * Math.cos(a),
          y: cy + rr * Math.sin(a),
          vx: Math.cos(a) * out,
          vy: Math.sin(a) * out,
          // Dans le sens de la course, un peu de travers : la fumée file derrière la tête.
          rot: a + Math.PI / 2 + rand(-0.7, 0.7),
          spin: rand(-0.9, 0.9),
          size: s * (bright ? rand(0.1, 0.16) : rand(0.16, 0.26)),
          alpha: bright ? 0.16 : 0.34,
          life: 0,
          max: rand(2.4, 3.3),
          sprite: (bright ? tone.bright : tone.soft)[Math.floor(Math.random() * PUFF_VARIANTS)],
          idle: false,
          bright,
          cx: 0,
          cy: 0,
        });
      }
    }
  }

  /** Après la dissipation, l'anneau reste habité de volutes plus légères. */
  private idle(dt: number): void {
    const { cx, cy, k, s } = this.kit;
    this.debt += dt * 34;
    while (this.debt >= 1) {
      this.debt -= 1;
      const a = rand(0, TAU);
      const rr = this.r + rand(-this.band, this.band);
      const tone = this.tone(a);
      const out = rand(-6, 12) * k;
      this.puffs.push({
        x: cx + rr * Math.cos(a),
        y: cy + rr * Math.sin(a),
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        rot: a + Math.PI / 2 + rand(-0.8, 0.8),
        spin: rand(-0.6, 0.6),
        size: s * rand(0.16, 0.24),
        alpha: 0.18,
        life: 0,
        max: rand(2, 3),
        sprite: tone.soft[Math.floor(Math.random() * PUFF_VARIANTS)],
        idle: true,
        bright: false,
        cx: 0,
        cy: 0,
      });
    }
  }
}
