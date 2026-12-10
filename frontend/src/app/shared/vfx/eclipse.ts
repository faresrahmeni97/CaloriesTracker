import {
  FxColors, Kit, Particle, StreakBatch, TAU, blit, clamp01, easeOutCubic, glowSprite, mix, particle, pick, rand, rgba, stepParticles,
} from './core';
import { Scene } from './scene';

const POP = 2.35;

/**
 * Éclipse (Supernova, Feu, Constellation) : un éclat au centre s'ouvre en un disque sombre cerclé de lumière,
 * d'où jaillit une couronne d'étincelles fines comme des cheveux ; elle grandit, puis tout explose vers
 * l'écran en traînées. Restent des poussières qui scintillent (ou des braises qui montent, pour le feu).
 */
export class EclipseScene implements Scene {
  readonly hitAt = POP;
  readonly textAt = POP + 0.15;
  private sparks: Particle[] = [];
  private dust: Particle[] = [];
  private readonly batch = new StreakBatch();
  private readonly palette: string[];
  private readonly rim: string;
  private readonly glow: string;
  private readonly disc: string;
  private readonly r: number;
  private popped = false;
  private debt = 0;
  private dustDebt = 0;

  constructor(
    private readonly kit: Kit,
    stops: FxColors[],
    private readonly power = 3,
    private readonly embers = false,
  ) {
    this.r = kit.s * 0.21;
    // Surtout du blanc, des pointes de couleur : c'est ce qui donne l'éclat de la couronne.
    this.palette = ['#ffffff', '#ffffff', ...stops.map(s => s.hot), ...stops.map(s => s.color)];
    this.rim = mix('#ffffff', stops[0].hot, 0.4);
    this.glow = stops[0].glow;
    this.disc = mix('#07090c', stops[0].glow, 0.07);
    glowSprite(this.rim, 0.25);
    for (const c of this.palette) glowSprite(c, 0.3);
  }

  private radius(t: number): number {
    if (t < 0.3) return 0;
    return this.r * (0.3 + 0.7 * easeOutCubic((t - 0.3) / 0.45)) * (1 + 0.16 * clamp01((t - 0.75) / (POP - 0.75)));
  }

  render(t: number, dt: number): void {
    const { ctx, cx, cy, k, s } = this.kit;
    ctx.globalCompositeOperation = 'lighter';
    const rr = this.radius(t);
    const since = t - POP;
    if (since >= 0 && !this.popped) {
      this.popped = true;
      this.pop(rr);
    }
    // Après l'explosion, le disque s'ouvre et s'efface.
    const open = since > 0 ? easeOutCubic(since / 0.5) : 0;
    const discR = rr * (1 + open * 5);
    const discA = 1 - clamp01(since / 0.45);

    // Éclat initial.
    const flash = t < 0.9 ? Math.sin(Math.PI * clamp01((t - 0.2) / 0.7)) : 0;
    if (flash > 0) blit(ctx, glowSprite(this.rim, 0.25), cx, cy, s * 0.55 * flash, flash);

    // Couronne : un halo large autour du disque.
    if (rr > 0 && discA > 0) {
      const g = ctx.createRadialGradient(cx, cy, rr * 0.9, cx, cy, rr * 2.6);
      g.addColorStop(0, rgba(this.rim, 0.55 * discA));
      g.addColorStop(0.12, rgba(this.glow, 0.4 * discA));
      g.addColorStop(0.4, rgba(this.glow, 0.12 * discA));
      g.addColorStop(1, rgba(this.glow, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr * 2.6, cy - rr * 2.6, rr * 5.2, rr * 5.2);
    }

    // Émission des étincelles depuis le bord du disque.
    if (rr > 0 && since < 0) {
      const ramp = clamp01((t - 0.35) / 0.4);
      this.debt += dt * (2200 + 500 * this.power) * ramp;
      while (this.debt >= 1) {
        this.debt -= 1;
        const a = rand(0, TAU);
        const dir = a + rand(-0.22, 0.22);
        const v = rand(40, 300) * k * (Math.random() < 0.12 ? 1.8 : 1);
        this.sparks.push(
          particle({
            x: cx + (rr + rand(-1, 3)) * Math.cos(a),
            y: cy + (rr + rand(-1, 3)) * Math.sin(a),
            vx: Math.cos(dir) * v,
            vy: Math.sin(dir) * v,
            drag: 1.3,
            max: rand(0.25, 0.9),
            size: 0.11,
            color: pick(this.palette),
          }),
        );
      }
    }

    this.sparks = stepParticles(this.sparks, dt);
    for (const p of this.sparks) {
      const a = 1 - p.life / p.max;
      // La traînée suit la vitesse : longue quand ça fuse, courte quand ça ralentit.
      this.batch.add(p.color, a, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    }
    this.batch.flush(ctx, Math.max(0.7, 0.95 * k));

    // Disque sombre et cerclage lumineux.
    if (rr > 0 && discA > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.96 * discA;
      ctx.fillStyle = this.disc;
      ctx.beginPath();
      ctx.arc(cx, cy, discR, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, al, c] of [
        [26 * k, 0.1, this.glow],
        [9 * k, 0.32, this.glow],
        [2.2 * k, 0.95, this.rim],
      ] as const) {
        ctx.globalAlpha = al * discA;
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(cx, cy, discR, 0, TAU);
        ctx.stroke();
      }
    }

    this.ambient(t, dt);
  }

  /** L'explosion : toutes les étincelles sont projetées vers l'écran, et une nuée jaillit du disque. */
  private pop(rr: number): void {
    const { cx, cy, k } = this.kit;
    for (const p of this.sparks) {
      const a = Math.atan2(p.y - cy, p.x - cx);
      p.vx += Math.cos(a) * 520 * k;
      p.vy += Math.sin(a) * 520 * k;
      p.max = p.life + rand(0.5, 1.2);
      p.drag = 2.2;
      p.size = 0.06;
    }
    const n = 1400 + 300 * this.power;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const d = rr * Math.sqrt(Math.random()) * 1.2;
      const v = rand(250, 1500) * k;
      this.sparks.push(
        particle({
          x: cx + d * Math.cos(a),
          y: cy + d * Math.sin(a),
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          drag: 2.4,
          max: rand(0.8, 2),
          size: 0.055,
          color: pick(this.palette),
        }),
      );
    }
  }

  /** Après l'explosion : poussières qui scintillent, ou braises qui montent. */
  private ambient(t: number, dt: number): void {
    const { ctx, w, h, k } = this.kit;
    if (t > POP + 0.6) {
      this.dustDebt += dt * 26;
      while (this.dustDebt >= 1) {
        this.dustDebt -= 1;
        this.dust.push(
          particle({
            x: rand(0, w),
            y: rand(0, h),
            vx: rand(-6, 6) * k,
            vy: this.embers ? rand(-40, -14) * k : rand(-6, 6) * k,
            max: rand(1.2, 2.6),
            size: rand(2, 5) * k,
            color: pick(this.palette),
          }),
        );
      }
    }
    this.dust = stepParticles(this.dust, dt);
    for (const p of this.dust) {
      const a = Math.sin((Math.PI * p.life) / p.max) * (0.5 + 0.5 * Math.sin(p.tw + p.life * 7));
      blit(ctx, glowSprite(p.color, 0.3), p.x, p.y, p.size * 2.5, a * 0.9);
    }
  }
}
