import { FxColors, Kit, Particle, StreakBatch, TAU, TOP, blit, clamp01, easeInOutCubic, glowSprite, particle, pick, rand, rgba, stepParticles } from './core';
import { Scene } from './scene';

const FROM = 0.3;
const DRAW = 0.95;

/**
 * Cierge magique (objectif de pas) : la tête trace l'anneau en crachant une gerbe d'étincelles qui
 * retombent sous leur poids ; une fois fermé, le disque s'assombrit de sa couleur et l'anneau continue
 * de lâcher des étincelles tout autour, en pluie.
 */
export class SparklerScene implements Scene {
  readonly hitAt = FROM + DRAW;
  readonly textAt = FROM + DRAW + 0.1;
  private sparks: Particle[] = [];
  private readonly batch = new StreakBatch();
  private readonly r: number;
  private readonly palette: string[];
  private burst = false;
  private debt = 0;

  constructor(
    private readonly kit: Kit,
    private readonly fx: FxColors,
  ) {
    this.r = kit.s * 0.3;
    this.palette = [fx.hot, fx.hot, fx.color, fx.color, '#ffffff'];
    [glowSprite(fx.color), glowSprite(fx.hot, 0.35)];
  }

  render(t: number, dt: number): void {
    const { ctx, cx, cy, k } = this.kit;
    const { fx, r } = this;
    ctx.globalCompositeOperation = 'lighter';
    const u = clamp01((t - FROM) / DRAW);
    const head = TOP + TAU * easeInOutCubic(u);
    const since = t - this.hitAt;
    if (since >= 0 && !this.burst) {
      this.burst = true;
      for (let i = 0; i < 260; i++) this.spark(rand(0, TAU), rand(60, 340), 1);
    }
    const flash = since >= 0 ? Math.exp(-since * 3.5) : 0;

    // Disque teinté qui s'installe à la fermeture.
    const disc = clamp01(since / 0.5);
    if (disc > 0) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgba(fx.glow, 0.05 * disc));
      g.addColorStop(0.85, rgba(fx.glow, 0.11 * disc));
      g.addColorStop(1, rgba(fx.glow, 0.2 * disc));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }

    // Anneau : halo, couleur, cœur blanc.
    if (u > 0) {
      ctx.lineCap = 'round';
      for (const [w, a, c] of [
        [30 * k, 0.1, fx.glow],
        [12 * k, 0.3, fx.color],
        [6 * k, 0.8, fx.color],
        [2.4 * k, 1, fx.hot],
      ] as const) {
        ctx.globalAlpha = Math.min(1, a * (1 + flash));
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(cx, cy, r, TOP, head);
        ctx.stroke();
      }
    }

    // Gerbe : à la tête pendant le tracé, puis tout autour de l'anneau.
    if (u > 0 && u < 1) {
      this.debt += dt * 2600;
      const hx = cx + r * Math.cos(head);
      const hy = cy + r * Math.sin(head);
      blit(ctx, glowSprite(fx.color), hx, hy, 60 * k, 0.6);
      blit(ctx, glowSprite(fx.hot, 0.35), hx, hy, 22 * k, 1);
      while (this.debt >= 1) {
        this.debt -= 1;
        this.spark(head - rand(0, 0.06), rand(80, 420), 0);
      }
    } else if (since >= 0) {
      this.debt += dt * (700 + 1500 * Math.exp(-since * 1.4));
      const around = head + since * TAU * 0.85;
      while (this.debt >= 1) {
        this.debt -= 1;
        this.spark(Math.random() < 0.6 ? around - rand(0, 1.6) : rand(0, TAU), rand(40, 280), 0.5);
      }
    }

    this.sparks = stepParticles(this.sparks, dt);
    for (const p of this.sparks) this.batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    this.batch.flush(ctx, Math.max(0.8, 1.2 * k));
  }

  /** Une étincelle à l'angle a : vers l'arrière et vers l'extérieur, puis elle retombe. */
  private spark(a: number, speed: number, outward: number): void {
    const { cx, cy, k } = this.kit;
    const tangent = a - Math.PI / 2;
    const dir = Math.atan2(Math.sin(tangent) * (1 - outward) + Math.sin(a) * (0.6 + outward), Math.cos(tangent) * (1 - outward) + Math.cos(a) * (0.6 + outward)) + rand(-0.8, 0.8);
    const v = speed * k;
    this.sparks.push(
      particle({
        x: cx + (this.r + rand(-2, 2)) * Math.cos(a),
        y: cy + (this.r + rand(-2, 2)) * Math.sin(a),
        vx: Math.cos(dir) * v,
        vy: Math.sin(dir) * v,
        drag: 0.9,
        gravity: 520 * k,
        max: rand(0.4, 1.2),
        size: 0.045,
        color: pick(this.palette),
      }),
    );
  }
}
