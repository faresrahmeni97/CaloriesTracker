import { FxColors, Kit, Particle, StreakBatch, TAU, blit, clamp01, easeOutCubic, glowSprite, mix, particle, pick, rand, starSprite, stepParticles } from './core';
import { Scene } from './scene';

/** Gerbe : pivoine (boule pleine), anneau, ou cœur. */
type Shape = 'peony' | 'ring' | 'heart';

interface Rocket {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Départ et explosion (s). */
  from: number;
  at: number;
  shape: Shape;
  colors: string[];
  scale: number;
  done: boolean;
}

interface Flash {
  x: number;
  y: number;
  size: number;
  color: string;
  life: number;
}

interface Heart {
  x: number;
  y: number;
  vy: number;
  size: number;
  sway: number;
  phase: number;
  spin: number;
  life: number;
  max: number;
  color: string;
}

interface Twinkle {
  x: number;
  y: number;
  size: number;
  from: number;
  speed: number;
  phase: number;
  color: string;
}

/** Contour d'un cœur, de 0 (pointe) à 1 (bord des lobes) ; y vers le bas, centré. */
function heartPoint(a: number): [number, number] {
  const x = 16 * Math.sin(a) ** 3;
  const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
  return [x / 17, (y + 2.5) / 17];
}

const heartCache = new Map<string, HTMLCanvasElement>();

/** Cœur bombé : dégradé de sa couleur, liseré plus sombre et reflet blanc, comme un autocollant. */
export function heartSprite(color: string): HTMLCanvasElement {
  let c = heartCache.get(color);
  if (c) return c;
  const S = 64;
  c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const [x, y] = heartPoint((i / 64) * TAU);
    if (i) ctx.lineTo(S / 2 + x * S * 0.44, S / 2 + y * S * 0.44);
    else ctx.moveTo(S / 2 + x * S * 0.44, S / 2 + y * S * 0.44);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, S * 0.1, S * 0.3, S * 0.95);
  g.addColorStop(0, mix(color, '#ffffff', 0.45));
  g.addColorStop(0.55, color);
  g.addColorStop(1, mix(color, '#5a0020', 0.35));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = S * 0.035;
  ctx.strokeStyle = mix(color, '#3a0014', 0.45);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(S * 0.32, S * 0.33, S * 0.09, S * 0.05, -0.7, 0, TAU);
  ctx.fill();
  heartCache.set(color, c);
  return c;
}

/**
 * Feu d'artifice d'amour (trophée personnel 17K de Wijden) : trois fusées montent et éclatent, puis un
 * grand cœur de feu s'ouvre au centre dans un flash (le portrait de RingBurst saute devant quand il se défait) ; ensuite le bouquet continue, des cœurs montent du
 * bas de l'écran en se balançant, le ciel se couvre d'étoiles qui scintillent et une pluie d'or retombe.
 */
export class FireworksScene implements Scene {
  readonly hitAt = 1.05;
  readonly textAt = 2.15;
  private readonly rockets: Rocket[] = [];
  private sparks: Particle[] = [];
  private glitter: Particle[] = [];
  private trail: Particle[] = [];
  private flashes: Flash[] = [];
  private hearts: Heart[] = [];
  private readonly stars: Twinkle[] = [];
  private readonly batch = new StreakBatch();
  private readonly colors: string[];
  private readonly pinks: string[];
  private nextShow: number;
  private heartDebt = 0;
  private glitterDebt = 0;

  constructor(
    private readonly kit: Kit,
    stops: FxColors[],
  ) {
    const { cx, cy, s, w, h } = kit;
    this.colors = [...stops.map(c => c.color), ...stops.map(c => c.hot)];
    this.pinks = ['#ff3f8e', '#ff6fae', '#ff2d55', '#ff8fc4', '#ffb3d9', '#e8174f'];
    [...this.colors, ...stops.map(c => c.glow), '#ffffff'].forEach(c => glowSprite(c, 0.3));
    this.pinks.forEach(heartSprite);

    // Ouverture : trois fusées, puis le grand cœur au centre au moment du choc.
    const bottom = h + 20;
    const launch = (x1: number, y1: number, from: number, at: number, shape: Shape, colors: string[], scale = 1) =>
      this.rockets.push({ x0: x1 + rand(-30, 30) * kit.k, y0: bottom, x1, y1, from, at, shape, colors, scale, done: false });
    launch(cx - s * 0.32, cy - s * 0.42, 0.05, 0.6, 'peony', [stops[0].color, stops[0].hot], 1.1);
    launch(cx + s * 0.34, cy - s * 0.3, 0.15, 0.72, 'peony', [stops[1 % stops.length].color, '#ffffff'], 1.1);
    launch(cx, cy - s * 0.62, 0.2, 0.84, 'ring', [stops[2 % stops.length].color, stops[0].hot], 1);
    launch(cx, cy, 0.4, this.hitAt, 'heart', this.pinks.slice(0, 4), 1.6);
    this.nextShow = 1.6;

    // Le ciel étoilé : les étoiles s'allument une à une après le cœur.
    const n = Math.round(Math.min(70, (w * h) / 9000));
    for (let i = 0; i < n; i++)
      this.stars.push({
        x: rand(0, w),
        y: rand(0, h * 0.92),
        size: rand(8, 22) * kit.k,
        from: this.hitAt + rand(0, 2.2),
        speed: rand(1.5, 3.5),
        phase: rand(0, TAU),
        color: pick(['#fff4c2', '#ffd76a', '#ffffff', '#ffc2e6']),
      });
  }

  render(t: number, dt: number): void {
    const { ctx, k, w, h } = this.kit;

    // Bouquet continu après le cœur : dense pendant quelques secondes, puis une gerbe de temps en temps.
    if (t >= this.nextShow) {
      this.randomRocket(t);
      this.nextShow = t + (t < 6 ? rand(0.3, 0.6) : rand(0.9, 1.6));
    }

    ctx.globalCompositeOperation = 'lighter';

    // Étoiles du ciel, sous tout le reste.
    for (const st of this.stars) {
      const u = t - st.from;
      if (u <= 0) continue;
      const tw = 0.55 + 0.45 * Math.sin(st.phase + t * st.speed);
      const pop = easeOutCubic(u / 0.4) * (1 + 0.6 * Math.exp(-u * 6));
      blit(ctx, starSprite(st.color), st.x, st.y, st.size * pop * (0.7 + 0.3 * tw), tw);
    }

    // Fusées : la tête monte en ralentissant et laisse une traînée d'étincelles.
    for (const r of this.rockets) {
      if (r.done || t < r.from) continue;
      if (t >= r.at) {
        r.done = true;
        this.explode(r);
        continue;
      }
      const u = easeOutCubic((t - r.from) / (r.at - r.from));
      const x = r.x0 + (r.x1 - r.x0) * u + Math.sin(t * 30 + r.from * 9) * 1.2 * k;
      const y = r.y0 + (r.y1 - r.y0) * u;
      blit(ctx, glowSprite(r.colors[0], 0.3), x, y, 22 * k, 0.9);
      const m = Math.floor(dt * 90 + Math.random());
      for (let i = 0; i < m; i++)
        this.trail.push(particle({ x, y, vx: rand(-14, 14) * k, vy: rand(10, 50) * k, drag: 2, gravity: 60 * k, max: rand(0.25, 0.55), size: 0.04, color: pick(['#ffe9a3', '#ffd76a', '#ffffff']) }));
    }

    // Flashes d'explosion.
    this.flashes = this.flashes.filter(f => (f.life += dt) < 0.6);
    for (const f of this.flashes) blit(ctx, glowSprite(f.color, 0.3), f.x, f.y, f.size * (1 + f.life), 0.9 * Math.exp(-f.life * 7));

    // Étincelles en traînée, un tracé par couleur ; une petite lueur sur les plus vives.
    this.sparks = stepParticles(this.sparks, dt);
    this.trail = stepParticles(this.trail, dt);
    for (const p of this.sparks) {
      const age = p.life / p.max;
      // Les gerbes crépitent en finissant.
      const flicker = age > 0.55 ? 0.35 + 0.65 * Math.abs(Math.sin(p.tw + p.life * 28)) : 1;
      const a = (1 - age ** 2) * flicker;
      this.batch.add(p.color, a, p.x, p.y, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      if (age < 0.45) blit(ctx, glowSprite(p.color, 0.3), p.x, p.y, p.size * 9, a * 0.55);
    }
    for (const p of this.trail) this.batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    this.batch.flush(ctx, Math.max(1, 1.8 * k));

    // Pluie d'or : paillettes qui tombent doucement en tournoyant.
    if (t > this.hitAt) {
      this.glitterDebt += dt * (t < 5 ? 40 : 14);
      while (this.glitterDebt >= 1) {
        this.glitterDebt -= 1;
        this.glitter.push(particle({ x: rand(0, w), y: rand(-20, h * 0.3), vx: rand(-8, 8) * k, vy: rand(20, 55) * k, max: rand(2, 4), size: rand(4, 9) * k, color: pick(['#ffd76a', '#fff4c2', '#ffb3d9']) }));
      }
    }
    this.glitter = stepParticles(this.glitter, dt);
    for (const p of this.glitter) {
      const a = Math.sin((Math.PI * p.life) / p.max) * (0.45 + 0.55 * Math.abs(Math.sin(p.tw + p.life * 5)));
      blit(ctx, starSprite(p.color), p.x + Math.sin(p.tw + p.life * 2) * 8 * k, p.y, p.size * 2.2, a);
    }

    // Cœurs qui montent du bas de l'écran, peints par-dessus (pas en fusion additive : ils restent pleins).
    if (t > this.hitAt) {
      this.heartDebt += dt * (t < 4.5 ? 9 : 3.5);
      while (this.heartDebt >= 1) {
        this.heartDebt -= 1;
        this.hearts.push({
          x: rand(0, w),
          y: h + 30 * k,
          vy: -rand(110, 210) * k,
          size: rand(16, 40) * k,
          sway: rand(14, 34) * k,
          phase: rand(0, TAU),
          spin: rand(-0.4, 0.4),
          life: 0,
          max: rand(3.5, 6),
          color: pick(this.pinks),
        });
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    this.hearts = this.hearts.filter(hh => (hh.life += dt) < hh.max && hh.y > -60);
    for (const hh of this.hearts) {
      hh.y += hh.vy * dt;
      const x = hh.x + Math.sin(hh.phase + hh.life * 2.2) * hh.sway;
      const a = clamp01(hh.life / 0.3) * clamp01((hh.max - hh.life) / 0.8);
      const beat = 1 + 0.08 * Math.max(0, Math.sin(hh.life * 7 + hh.phase)) ** 4;
      ctx.save();
      ctx.translate(x, hh.y);
      ctx.rotate(Math.sin(hh.phase + hh.life * 1.6) * 0.25 + hh.spin);
      ctx.globalAlpha = a * 0.92;
      const size = hh.size * beat;
      ctx.drawImage(heartSprite(hh.color), -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  /** Une gerbe au hasard dans le haut de l'écran ; un cœur de temps en temps. */
  private randomRocket(t: number): void {
    const { w, h, k } = this.kit;
    const x1 = rand(w * 0.12, w * 0.88);
    const y1 = rand(h * 0.08, h * 0.5);
    const roll = Math.random();
    const shape: Shape = roll < 0.3 ? 'heart' : roll < 0.5 ? 'ring' : 'peony';
    const colors = shape === 'heart' ? [pick(this.pinks), '#ffd6ea'] : [pick(this.colors), pick(this.colors), '#ffffff'];
    this.rockets.push({ x0: x1 + rand(-40, 40) * k, y0: h + 20, x1, y1, from: t, at: t + rand(0.5, 0.75), shape, colors, scale: rand(0.8, 1.2), done: false });
  }

  private explode(r: Rocket): void {
    const { k, s } = this.kit;
    const big = r.shape === 'heart' && r.scale > 1.2;
    this.flashes.push({ x: r.x1, y: r.y1, size: (big ? 260 : 130) * k * r.scale, color: r.colors[0], life: 0 });
    this.flashes.push({ x: r.x1, y: r.y1, size: (big ? 120 : 60) * k * r.scale, color: '#ffffff', life: 0 });
    // Distance parcourue ≈ vitesse / freinage : on vise un rayon final.
    const R = (big ? s * 0.5 : s * 0.3) * r.scale;
    const drag = big ? 2.6 : 1.9;
    const add = (vx: number, vy: number, color: string, max: number, gravity: number) =>
      this.sparks.push(particle({ x: r.x1, y: r.y1, vx, vy, drag, gravity, max, size: rand(1.6, 2.6) * k, color }));

    if (r.shape === 'heart') {
      const n = big ? 220 : 90;
      for (let i = 0; i < n; i++) {
        const [hx, hy] = heartPoint((i / n) * TAU + rand(-0.01, 0.01));
        const v = R * drag * rand(0.96, 1.04);
        add(hx * v, hy * v, r.colors[i % r.colors.length], big ? rand(2.2, 2.9) : rand(1.4, 1.9), (big ? 16 : 40) * k);
      }
      // Le cœur est rempli d'une poussière plus fine.
      for (let i = 0; i < n / 2; i++) {
        const [hx, hy] = heartPoint(rand(0, TAU));
        const v = R * drag * rand(0.2, 0.8);
        add(hx * v, hy * v, '#ffd6ea', rand(1, 1.8), 30 * k);
      }
      return;
    }
    const n = r.shape === 'ring' ? 70 : 140;
    for (let i = 0; i < n; i++) {
      const a = r.shape === 'ring' ? (i / n) * TAU : rand(0, TAU);
      const v = R * drag * (r.shape === 'ring' ? rand(0.97, 1.03) : Math.sqrt(rand(0.15, 1)));
      add(Math.cos(a) * v, Math.sin(a) * v, r.colors[i % r.colors.length], rand(1.2, 1.9), 55 * k);
    }
  }
}
