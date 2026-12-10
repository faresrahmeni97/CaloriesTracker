import { FxColors, Kit, TAU, clamp01, easeInCubic, easeOutCubic, noise3, rand, raySprite, rgba, spring } from './core';
import { Scene } from './scene';

const BURST = 2.45;

/** Grappe de bulles (en part du rayon de la grappe) : x, y, rayon. */
const CLUSTER: [number, number, number][] = [
  [0, 0, 0.27],
  [0.44, -0.2, 0.25],
  [0.1, -0.5, 0.23],
  [-0.36, -0.37, 0.24],
  [-0.52, 0.06, 0.23],
  [-0.3, 0.46, 0.25],
  [0.13, 0.52, 0.26],
  [0.52, 0.3, 0.23],
  [0.33, -0.64, 0.13],
  [-0.66, -0.22, 0.12],
  [0.42, 0.66, 0.12],
  [0.7, 0.02, 0.13],
];

interface Ring {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  grow: number;
  life: number;
  max: number;
  color: FxColors;
}

/**
 * Bulles de glace (Prisme) : une grappe de bulles de verre apparaît une à une, cerclée de reflets blancs,
 * des rayons de lumière filtrant entre elles ; elle gonfle doucement, puis éclate : chaque bulle file vers
 * l'écran et devient un anneau de couleur. Ensuite, quelques anneaux colorés flottent et remontent.
 */
export class BubblesScene implements Scene {
  readonly hitAt = BURST;
  readonly textAt = BURST + 0.1;
  private readonly rc: number;
  private readonly seeds = CLUSTER.map(() => rand(0, 100));
  private readonly rays = Array.from({ length: 38 }, () => ({ a: rand(0, TAU), len: rand(1.2, 2.3), w: rand(5, 15), ph: rand(0, TAU) }));
  private rings: Ring[] = [];
  private burst = false;
  private debt = 0;

  constructor(
    private readonly kit: Kit,
    private readonly stops: FxColors[],
  ) {
    this.rc = kit.s * 0.4;
    raySprite('#bcd8ff');
  }

  render(t: number, dt: number): void {
    const { ctx, cx, cy, s, k } = this.kit;
    const since = t - BURST;
    if (since >= 0 && !this.burst) {
      this.burst = true;
      this.explode(t);
    }
    const grow = 0.62 + 0.38 * easeOutCubic((t - 0.2) / 2.1);
    const glass = since < 0 ? 1 : 1 - clamp01(since / 0.22);
    const light = clamp01((t - 0.25) / 0.6) * glass;

    ctx.globalCompositeOperation = 'lighter';
    // Lueur bleue de fond.
    if (light > 0) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.95);
      g.addColorStop(0, rgba('#2a4f9e', 0.42 * light));
      g.addColorStop(0.5, rgba('#14306b', 0.2 * light));
      g.addColorStop(1, rgba('#0a1838', 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);

      // Rayons de lumière qui filtrent entre les bulles et tournent lentement.
      const ray = raySprite('#bcd8ff');
      for (const r of this.rays) {
        const a = r.a + t * 0.05;
        const len = this.rc * r.len * grow * (0.8 + 0.2 * Math.sin(t * 2 + r.ph));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.globalAlpha = 0.2 * light * (0.6 + 0.4 * Math.sin(t * 1.7 + r.ph));
        ctx.drawImage(ray, this.rc * 0.35 * grow, (-r.w * k) / 2, len, r.w * k);
        ctx.restore();
      }
    }

    if (glass > 0) this.drawCluster(t, grow, glass);
    this.drawRings(t, dt);
  }

  /** Les bulles : verre sombre, liseré clair, reflet vif côté extérieur et franges irisées. */
  private drawCluster(t: number, grow: number, glass: number): void {
    const { ctx, cx, cy, k } = this.kit;
    const shapes: { path: Path2D; x: number; y: number; r: number; dir: number; a: number }[] = [];
    CLUSTER.forEach(([ux, uy, ur], i) => {
      const at = t - (0.18 + i * 0.045);
      if (at <= 0) return;
      const pop = easeOutCubic(at / 0.35) + 0.22 * spring(at, 14, 5);
      const x = cx + ux * this.rc * grow + Math.sin(t * 1.3 + i) * 1.5 * k;
      const y = cy + uy * this.rc * grow + Math.cos(t * 1.1 + i * 2) * 1.5 * k;
      const r = ur * this.rc * grow * pop;
      if (r <= 0.5) return;
      const path = new Path2D();
      const seed = this.seeds[i];
      for (let j = 0; j <= 40; j++) {
        const a = (j / 40) * TAU;
        const rr = r * (1 + 0.07 * noise3(Math.cos(a) + seed, Math.sin(a), t * 0.8));
        const px = x + rr * Math.cos(a);
        const py = y + rr * Math.sin(a);
        if (j === 0) path.moveTo(px, py);
        else path.lineTo(px, py);
      }
      path.closePath();
      shapes.push({ path, x, y, r, dir: ux || uy ? Math.atan2(uy, ux) : -2.2, a: clamp01(at / 0.2) });
    });

    // Le verre d'abord (opaque), puis toute la lumière par-dessus : les bords se croisent en blanc.
    ctx.globalCompositeOperation = 'source-over';
    for (const b of shapes) {
      const g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
      g.addColorStop(0, 'rgba(10, 20, 44, 0.96)');
      g.addColorStop(0.72, 'rgba(20, 38, 76, 0.96)');
      g.addColorStop(0.92, 'rgba(70, 104, 170, 0.96)');
      g.addColorStop(1, 'rgba(150, 185, 240, 0.96)');
      ctx.globalAlpha = glass * b.a;
      ctx.fillStyle = g;
      ctx.fill(b.path);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const b of shapes) {
      const a = glass * b.a;
      ctx.lineWidth = 1.4 * k;
      ctx.strokeStyle = '#cfe4ff';
      ctx.globalAlpha = 0.5 * a;
      ctx.stroke(b.path);
      // Franges irisées.
      ctx.save();
      ctx.translate(1.2 * k, 0);
      ctx.strokeStyle = '#ff7ad9';
      ctx.globalAlpha = 0.18 * a;
      ctx.stroke(b.path);
      ctx.translate(-2.4 * k, 0);
      ctx.strokeStyle = '#5ff0ff';
      ctx.stroke(b.path);
      ctx.restore();
      // Reflet principal côté extérieur, et un plus discret à l'opposé.
      ctx.lineCap = 'round';
      for (const [from, span, w, al, c] of [
        [b.dir - 1.1, 2.2, 12 * k, 0.2, '#7fb8ff'],
        [b.dir - 0.9, 1.8, 5 * k, 0.35, '#cfe4ff'],
        [b.dir - 0.7, 1.4, 2.6 * k, 0.95, '#ffffff'],
        [b.dir + Math.PI - 0.4, 0.8, 2 * k, 0.35, '#dfeeff'],
      ] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.globalAlpha = al * a;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.97, from, from + span);
        ctx.stroke();
      }
    }
  }

  /** L'éclatement : chaque bulle devient un anneau de couleur qui file vers l'écran ; d'autres suivent. */
  private explode(t: number): void {
    const { cx, cy, k } = this.kit;
    const grow = 0.62 + 0.38 * easeOutCubic((t - 0.2) / 2.1);
    CLUSTER.forEach(([ux, uy, ur], i) => {
      const dir = ux || uy ? Math.atan2(uy, ux) : rand(0, TAU);
      const v = rand(90, 220) * k * (0.6 + Math.hypot(ux, uy));
      this.rings.push({
        x: cx + ux * this.rc * grow,
        y: cy + uy * this.rc * grow,
        vx: Math.cos(dir) * v,
        vy: Math.sin(dir) * v,
        r: ur * this.rc * grow,
        grow: rand(1.4, 2),
        life: 0,
        max: rand(1.4, 2),
        color: this.stops[i % this.stops.length],
      });
    });
    for (let i = 0; i < 10; i++) {
      const dir = rand(0, TAU);
      const v = rand(160, 320) * k;
      this.rings.push({
        x: cx,
        y: cy,
        vx: Math.cos(dir) * v,
        vy: Math.sin(dir) * v,
        r: rand(0.08, 0.16) * this.rc,
        grow: rand(1.6, 2.4),
        life: 0,
        max: rand(1.2, 1.8),
        color: this.stops[i % this.stops.length],
      });
    }
  }

  private drawRings(t: number, dt: number): void {
    const { ctx, w, h, k } = this.kit;
    // Après coup, des anneaux colorés montent doucement du bas de l'écran.
    if (t > BURST + 1.2) {
      this.debt += dt * 1.6;
      while (this.debt >= 1) {
        this.debt -= 1;
        this.rings.push({
          x: rand(0.1, 0.9) * w,
          y: h * rand(0.7, 1.05),
          vx: rand(-8, 8) * k,
          vy: rand(-40, -20) * k,
          r: rand(14, 34) * k,
          grow: 0.15,
          life: 0,
          max: rand(3, 5),
          color: this.stops[Math.floor(Math.random() * this.stops.length)],
        });
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    const alive: Ring[] = [];
    for (const r of this.rings) {
      r.life += dt;
      if (r.life >= r.max) continue;
      alive.push(r);
      const u = r.life / r.max;
      // Vers l'écran : de plus en plus gros et de plus en plus vite.
      const z = 1 + r.grow * easeInCubic(u) * 3 + r.grow * u;
      r.x += r.vx * dt * z * 0.6;
      r.y += r.vy * dt * z * 0.6;
      const rad = r.r * z;
      const a = Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.2)) * (r.grow < 0.5 ? 0.7 : 1);
      ctx.lineWidth = rad * 0.35;
      ctx.strokeStyle = r.color.glow;
      ctx.globalAlpha = 0.16 * a;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.5, rad * 0.09);
      ctx.strokeStyle = r.color.color;
      ctx.globalAlpha = 0.9 * a;
      ctx.stroke();
      ctx.lineWidth = Math.max(1, rad * 0.03);
      ctx.strokeStyle = r.color.hot;
      ctx.globalAlpha = 0.7 * a;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, -2.4, -0.9);
      ctx.stroke();
    }
    this.rings = alive;
  }
}
