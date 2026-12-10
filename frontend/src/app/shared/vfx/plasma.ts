import { FxColors, Kit, TAU, TOP, easeOutCubic, mix, noise3, paletteAt, rand, rgba } from './core';
import { Scene } from './scene';

interface Bolt {
  pts: number[];
  life: number;
  max: number;
  color: string;
}

const START = TOP + 0.55;

/**
 * Plasma (aurore boréale) : un enchevêtrement de filaments naît en haut à droite, s'étire autour du
 * cercle et se resserre en un anneau de plasma où les fils qui se croisent virent au blanc. Puis des
 * éclairs zèbrent l'écran depuis l'anneau, ou le traversent.
 */
export class PlasmaScene implements Scene {
  readonly hitAt = 1.15;
  readonly textAt = 1.2;
  private readonly loops: { sx: number; sy: number; off: number; delay: number; dir: number; fx: FxColors }[];
  private readonly r: number;
  private bolts: Bolt[] = [];
  private nextBolt = 1.35;
  private zap = 0;

  constructor(
    private readonly kit: Kit,
    private readonly stops: FxColors[],
    private readonly power = 2,
  ) {
    this.r = kit.s * 0.3;
    this.loops = Array.from({ length: 34 }, (_, i) => ({
      sx: rand(0, 100),
      sy: rand(0, 100),
      off: rand(-0.022, 0.022) * kit.s,
      delay: rand(0, 0.16),
      dir: i % 5 === 0 ? -1 : 1,
      fx: paletteAt(stops, i / 33),
    }));
  }

  render(t: number, dt: number): void {
    const { ctx, cx, cy, s, k } = this.kit;
    ctx.globalCompositeOperation = 'lighter';
    const formed = easeOutCubic((t - 0.3) / 0.9);
    this.zap = Math.max(0, this.zap - dt * 5);
    const main = this.stops[0];

    // Lueur de fond, qui s'intensifie quand l'anneau se forme et à chaque éclair.
    if (formed > 0) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.9);
      g.addColorStop(0, rgba(main.glow, 0.05));
      g.addColorStop(0.35, rgba(main.glow, 0.16 * formed + 0.08 * this.zap));
      g.addColorStop(1, rgba(main.glow, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
      ctx.lineCap = 'round';
      ctx.strokeStyle = main.glow;
      for (const [w, a] of [
        [s * 0.1, 0.07],
        [s * 0.045, 0.12],
      ] as const) {
        ctx.globalAlpha = a * formed * (1 + this.zap);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(cx, cy, this.r, 0, TAU);
        ctx.stroke();
      }
    }

    // Filaments : chaque boucle ondule selon un bruit qui coule dans le temps.
    const STEP = TAU / 72;
    const A = s * 0.034;
    for (const loop of this.loops) {
      const grow = easeOutCubic((t - 0.3 - loop.delay) / 0.8);
      if (grow <= 0) continue;
      const len = TAU * grow;
      const from = START - len * 0.12;
      const chaos = 1 + 1.6 * (1 - grow) + 0.5 * this.zap;
      ctx.beginPath();
      for (let a = 0; a <= len + 1e-6; a += STEP) {
        const ang = from + a * loop.dir;
        const n = noise3(Math.cos(ang) * 1.3 + loop.sx, Math.sin(ang) * 1.3 + loop.sy, t * 0.9) +
          0.45 * noise3(Math.cos(ang) * 3.1 + loop.sy, Math.sin(ang) * 3.1 + loop.sx, t * 1.7);
        const rr = this.r + loop.off + A * chaos * n;
        const x = cx + rr * Math.cos(ang);
        const y = cy + rr * Math.sin(ang);
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = mix(loop.fx.color, loop.fx.hot, 0.3);
      ctx.lineWidth = Math.max(0.9, 1.25 * k);
      ctx.globalAlpha = 0.34 * Math.min(1, grow * 2);
      ctx.stroke();
    }

    // Éclairs.
    if (t >= this.nextBolt) {
      this.spawnBolt();
      this.nextBolt = t + rand(0.1, 0.42) * (3 / (this.power + 1));
    }
    const alive: Bolt[] = [];
    for (const b of this.bolts) {
      b.life += dt;
      if (b.life >= b.max) continue;
      alive.push(b);
      const a = (1 - b.life / b.max) * rand(0.55, 1);
      ctx.beginPath();
      ctx.moveTo(b.pts[0], b.pts[1]);
      for (let i = 2; i < b.pts.length; i += 2) ctx.lineTo(b.pts[i], b.pts[i + 1]);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.22 * a;
      ctx.lineWidth = 6 * k;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.9 * a;
      ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.stroke();
    }
    this.bolts = alive;
  }

  /** Un éclair part de l'anneau vers le bord de l'écran, ou le traverse ; parfois avec une branche. */
  private spawnBolt(): void {
    const { cx, cy, w, h } = this.kit;
    const a = rand(0, TAU);
    const x0 = cx + this.r * Math.cos(a);
    const y0 = cy + this.r * Math.sin(a);
    let x1: number;
    let y1: number;
    if (Math.random() < 0.35) {
      const b = a + Math.PI + rand(-0.9, 0.9);
      x1 = cx + this.r * Math.cos(b);
      y1 = cy + this.r * Math.sin(b);
    } else {
      const far = Math.hypot(w, h) * rand(0.45, 0.8);
      const b = a + rand(-0.35, 0.35);
      x1 = cx + far * Math.cos(b);
      y1 = cy + far * Math.sin(b);
    }
    const fx = paletteAt(this.stops, Math.random());
    const main = jagged(x0, y0, x1, y1, 6);
    this.bolts.push({ pts: main, life: 0, max: rand(0.16, 0.3), color: fx.glow });
    if (Math.random() < 0.5) {
      const i = 2 * Math.floor(rand(0.3, 0.7) * (main.length / 2));
      const bx = main[i];
      const by = main[i + 1];
      const ang = Math.atan2(y1 - y0, x1 - x0) + rand(-0.9, 0.9);
      const len = Math.hypot(x1 - x0, y1 - y0) * rand(0.2, 0.4);
      this.bolts.push({ pts: jagged(bx, by, bx + len * Math.cos(ang), by + len * Math.sin(ang), 4), life: 0, max: rand(0.1, 0.2), color: fx.glow });
    }
    this.zap = 1;
  }
}

/** Tracé en zigzag par déplacement du point milieu, comme une décharge électrique. */
function jagged(x0: number, y0: number, x1: number, y1: number, depth: number): number[] {
  let pts = [x0, y0, x1, y1];
  let amp = Math.hypot(x1 - x0, y1 - y0) * 0.2;
  for (let d = 0; d < depth; d++) {
    const next: number[] = [];
    for (let i = 0; i < pts.length - 2; i += 2) {
      const ax = pts[i];
      const ay = pts[i + 1];
      const bx = pts[i + 2];
      const by = pts[i + 3];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const off = rand(-amp, amp);
      next.push(ax, ay, (ax + bx) / 2 + (-(by - ay) / len) * off, (ay + by) / 2 + ((bx - ax) / len) * off);
    }
    next.push(pts[pts.length - 2], pts[pts.length - 1]);
    pts = next;
    amp *= 0.52;
  }
  return pts;
}
