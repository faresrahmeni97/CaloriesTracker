import {
  FxColors, Kit, Particle, TAU, TOP, blit, easeInOutCubic, glowSprite, mix, noise3, particle, pick, rand, smoothstep, stepParticles,
} from './core';
import { Scene } from './scene';

interface Stroke {
  /** Points échantillonnés (x, y) et longueur cumulée. */
  xs: number[];
  ys: number[];
  len: number[];
  from: number;
  to: number;
  seed: number;
}

/**
 * Étoile (Journée complète en or, cinq objectifs = cinq branches ; Semaine étoilée en bleu ciel) : trois cierges magiques dessinent le
 * contour en même temps, puis deux traits la barrent, comme un dessin à la lumière ; les fils d'or
 * tremblent. Ensuite l'étoile s'effrite en poussière d'or, et garde un éclat qui scintille.
 */
export class StarScene implements Scene {
  readonly hitAt = 1.02;
  readonly textAt = 1.1;
  private readonly strokes: Stroke[];
  private dust: Particle[] = [];
  private sparks: Particle[] = [];
  private readonly golds: string[];
  private readonly fx: FxColors;
  private debt = 0;

  constructor(
    private readonly kit: Kit,
    stops: FxColors[],
  ) {
    const { cx, cy, s } = kit;
    const R = s * 0.37;
    const v = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? R * 0.44 : R;
      const a = TOP + (i * Math.PI) / 5;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a) + s * 0.02] as const;
    });
    const path = (ids: number[], from: number, to: number) => sample(ids.map(i => v[i % 10]), from, to);
    this.strokes = [
      path([0, 1, 2, 3, 4], 0.12, 0.72),
      path([4, 5, 6, 7], 0.12, 0.72),
      path([7, 8, 9, 10], 0.12, 0.72),
      path([9, 4], 0.55, 0.95),
      path([0, 5], 0.6, 1.0),
    ];
    // Les couleurs de l'étoile viennent de sa palette : or pour la Journée complète, bleu ciel pour la Semaine étoilée.
    this.fx = stops[0];
    this.golds = [...stops.map(c => c.color), ...stops.map(c => c.hot), mix(stops[0].hot, '#ffffff', 0.5)];
    [glowSprite(this.fx.color), glowSprite(this.fx.hot, 0.3), ...this.golds.map(c => glowSprite(c, 0.35))];
  }

  render(t: number, dt: number): void {
    const { ctx, k } = this.kit;
    ctx.globalCompositeOperation = 'lighter';
    // L'étoile s'effrite puis garde un éclat ; ses fils tremblent de plus en plus.
    const crumble = smoothstep(1.7, 3.3, t);
    const alpha = 1 - 0.72 * crumble;
    const amp = (3 + 7 * crumble) * k;

    for (const st of this.strokes) {
      const p = easeInOutCubic((t - st.from) / (st.to - st.from));
      if (p <= 0) continue;
      const total = st.len[st.len.length - 1] * p;
      let end = st.len.findIndex(l => l > total);
      if (end < 0) end = st.len.length;

      // Halo le long du trait.
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = this.fx.glow;
      ctx.lineWidth = 12 * k;
      ctx.globalAlpha = 0.2 * alpha;
      ctx.beginPath();
      for (let i = 0; i < end; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, st.xs[i], st.ys[i]);
      ctx.stroke();

      // Trois fils de lumière qui ondulent autour du tracé.
      for (let f = 0; f < 3; f++) {
        ctx.beginPath();
        for (let i = 0; i < end; i++) {
          const nx = i + 1 < st.xs.length ? st.ys[i + 1] - st.ys[i] : 0;
          const ny = i + 1 < st.xs.length ? st.xs[i] - st.xs[i + 1] : 0;
          const nl = Math.hypot(nx, ny) || 1;
          const o = amp * noise3(st.len[i] * 0.035 + st.seed + f * 13, t * 1.4, f);
          const x = st.xs[i] + (nx / nl) * o;
          const y = st.ys[i] + (ny / nl) * o;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = this.golds[f % this.golds.length];
        ctx.lineWidth = Math.max(1, (f === 2 ? 1.3 : 2) * k);
        ctx.globalAlpha = (f === 2 ? 0.9 : 0.7) * alpha;
        ctx.stroke();
      }

      // Tête du cierge magique et ses étincelles.
      if (p < 1 && end > 0) {
        const hx = st.xs[end - 1];
        const hy = st.ys[end - 1];
        blit(ctx, glowSprite(this.fx.color), hx, hy, 34 * k, 0.6);
        blit(ctx, glowSprite(this.fx.hot, 0.3), hx, hy, 14 * k, 1);
        const n = Math.floor(dt * 260 + Math.random());
        for (let i = 0; i < n; i++) {
          const a = rand(0, TAU);
          const v = rand(30, 140) * k;
          this.sparks.push(particle({ x: hx, y: hy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.5, gravity: 140 * k, max: rand(0.25, 0.6), size: 0.03, color: pick(this.golds) }));
        }
      }
    }

    // Poussière qui se détache du tracé (beaucoup pendant l'effritement, un peu ensuite).
    if (t > 1.6) {
      const rate = 30 + 520 * (crumble > 0 && crumble < 1 ? 1 - crumble * 0.7 : 0) + (t > 3.3 ? 70 : 0);
      this.debt += dt * rate;
      while (this.debt >= 1) {
        this.debt -= 1;
        const st = pick(this.strokes);
        const i = Math.floor(Math.random() * st.xs.length);
        this.dust.push(
          particle({
            x: st.xs[i] + rand(-amp, amp),
            y: st.ys[i] + rand(-amp, amp),
            vx: rand(-14, 14) * k,
            vy: rand(-10, 18) * k,
            drag: 0.8,
            max: rand(0.6, 1.6),
            size: rand(3, 7) * k,
            color: pick(this.golds),
          }),
        );
      }
    }

    this.sparks = stepParticles(this.sparks, dt);
    ctx.lineWidth = Math.max(0.8, 1.1 * k);
    for (const p of this.sparks) {
      ctx.globalAlpha = 1 - p.life / p.max;
      ctx.strokeStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * p.size, p.y - p.vy * p.size);
      ctx.stroke();
    }
    this.dust = stepParticles(this.dust, dt);
    for (const p of this.dust) {
      const a = Math.sin((Math.PI * p.life) / p.max) * (0.55 + 0.45 * Math.sin(p.tw + p.life * 9));
      blit(ctx, glowSprite(p.color, 0.35), p.x, p.y, p.size * 2, a);
    }
  }
}

/** Échantillonne une ligne brisée tous les ~4 px. */
function sample(pts: (readonly [number, number])[], from: number, to: number): Stroke {
  const xs: number[] = [];
  const ys: number[] = [];
  const len: number[] = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 4));
    for (let j = i ? 1 : 0; j <= n; j++) {
      const u = j / n;
      xs.push(x0 + (x1 - x0) * u);
      ys.push(y0 + (y1 - y0) * u);
      len.push(acc + d * u);
    }
    acc += d;
  }
  return { xs, ys, len, from, to, seed: rand(0, 100) };
}
