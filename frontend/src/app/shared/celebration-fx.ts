import { AchievementCategory } from '../core/api/models';

/**
 * Décor animé de la célébration d'un trophée, propre à chaque famille (canvas 2D plein écran) :
 *
 * steps        deux marcheurs laissent des empreintes lumineuses qui montent jusqu'à la médaille ;
 * activity     un brasier au bas de l'écran, des braises qui montent, la chaleur qui pulse ;
 * nutrition    les trois anneaux (calories, protéines, fibres) se ferment autour de la médaille et
 *              lâchent feuilles et gouttes ;
 * weight       la légèreté : des bulles irisées montent et éclatent ;
 * consistency  un calendrier de pastilles s'allume jour après jour autour de la médaille, puis une onde.
 *
 * Partout, une fine poussière d'or scintille.
 */
export type CelebrationKind = Exclude<AchievementCategory, 'challenge'>;

export interface CelebrationFxOptions {
  /** Centre et rayon de la médaille, en px CSS dans le canvas. */
  medal: () => { x: number; y: number; r: number };
  /** Image fixe (Réduire les animations). */
  still?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  shape: 'dot' | 'leaf' | 'drop' | 'bubble' | 'ember';
  rot: number;
  vr: number;
  wobble: number;
  glow: boolean;
}

interface Print {
  x: number;
  y: number;
  angle: number;
  left: boolean;
  born: number;
}

const TAU = Math.PI * 2;
const GOLD = ['#fff1b8', '#ffd76a', '#e8b23a'];
const EMBERS = ['#fff1c4', '#ffd23f', '#ff9f0a', '#ff5a1f'];
const LEAVES = ['#7ddc00', '#b8ff1f', '#34c759', '#a6ff00'];
const NUTRIENTS = [
  { color: '#ff2a68', hot: '#ffd6e3' },
  { color: '#b8ff1f', hot: '#f3ffd0' },
  { color: '#2ee8ff', hot: '#d6fbff' },
];
const STREAK = 14;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export class CelebrationFx {
  private readonly ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private prints: Print[] = [];
  private raf = 0;
  private t0 = 0;
  private prev = 0;
  private w = 0;
  private h = 0;
  private fired = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly kind: CelebrationKind,
    private readonly options: CelebrationFxOptions,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  play(): void {
    cancelAnimationFrame(this.raf);
    this.particles = [];
    this.prints = [];
    this.fired.clear();
    if (this.options.still) {
      this.frame(2.4, 0, true);
      return;
    }
    this.t0 = this.prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.prev) / 1000);
      this.prev = now;
      this.frame((now - this.t0) / 1000, dt, false);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  /** Déclenche une fois un événement de la chronologie. */
  private once(key: string, t: number, at: number): boolean {
    if (t < at || this.fired.has(key)) return false;
    this.fired.add(key);
    return true;
  }

  private frame(t: number, dt: number, still: boolean): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.w, this.h);
    const m = this.options.medal();

    switch (this.kind) {
      case 'steps':
        this.steps(t, m, still);
        break;
      case 'activity':
        this.activity(t, dt, m, still);
        break;
      case 'nutrition':
        this.nutrition(t, m, still);
        break;
      case 'weight':
        this.weight(t, dt, m, still);
        break;
      case 'consistency':
        this.consistency(t, m, still);
        break;
    }

    // Poussière d'or, pour toutes les familles.
    if (!still && Math.random() < dt * 14) {
      const a = rand(0, TAU);
      const d = rand(m.r * 1.1, m.r * 2.4);
      this.spawn({ x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vx: rand(-6, 6), vy: rand(-22, -6), life: rand(1.2, 2.6), size: rand(0.8, 2), color: pick(GOLD), shape: 'dot', glow: true });
    }
    this.stepParticles(t, dt);
  }

  // ── Pas : empreintes ─────────────────────────────────────────────────────

  private steps(t: number, m: { x: number; y: number; r: number }, still: boolean): void {
    const ctx = this.ctx;
    const count = 9;
    // Deux trajets en courbe, depuis les coins bas de l'écran jusque sous la médaille.
    for (const side of [-1, 1]) {
      const p0 = { x: m.x + side * this.w * 0.42, y: this.h + 30 };
      const p1 = { x: m.x + side * this.w * 0.46, y: m.y + m.r * 1.6 };
      const p2 = { x: m.x + side * m.r * 0.35, y: m.y + m.r * 1.18 };
      for (let i = 0; i < count; i++) {
        const at = 0.12 + i * 0.17 + (side > 0 ? 0.08 : 0);
        if (!still && !this.once(`print${side}${i}`, t, at)) continue;
        if (still && i < count - 4) continue;
        const u = i / (count - 1);
        const x = (1 - u) ** 2 * p0.x + 2 * (1 - u) * u * p1.x + u * u * p2.x;
        const y = (1 - u) ** 2 * p0.y + 2 * (1 - u) * u * p1.y + u * u * p2.y;
        const tx = 2 * (1 - u) * (p1.x - p0.x) + 2 * u * (p2.x - p1.x);
        const ty = 2 * (1 - u) * (p1.y - p0.y) + 2 * u * (p2.y - p1.y);
        const angle = Math.atan2(ty, tx) + Math.PI / 2;
        const left = i % 2 === 0;
        const off = (left ? -1 : 1) * 9;
        const px = x + Math.cos(angle) * off;
        const py = y + Math.sin(angle) * off;
        this.prints.push({ x: px, y: py, angle, left, born: still ? t - 0.3 : t });
        for (let k = 0; k < 5; k++) {
          this.spawn({ x: px, y: py, vx: rand(-30, 30), vy: rand(-40, -5), life: rand(0.4, 0.9), size: rand(0.8, 1.8), color: '#1ff2df', shape: 'dot', glow: true });
        }
      }
    }

    // Arrivée : une couronne d'étincelles turquoise et or autour de la médaille.
    if (this.once('arrive', t, 1.75)) this.ring(m, 46, ['#1ff2df', '#ccfff9', ...GOLD], 140, 360);

    ctx.globalCompositeOperation = 'lighter';
    this.prints = this.prints.filter(p => t - p.born < 2.2);
    for (const p of this.prints) {
      const age = t - p.born;
      const a = still ? 0.8 : Math.min(1, age * 6) * clamp01(1 - (age - 1.2) / 1);
      this.foot(p, a);
    }
  }

  private foot(p: Print, alpha: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle + (p.left ? -0.12 : 0.12));
    ctx.scale(p.left ? -1 : 1, 1);
    for (const [blur, a] of [
      [2.2, 0.18],
      [1, 0.9],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.fillStyle = blur > 1 ? '#00b3a6' : '#7dffe6';
      ctx.beginPath();
      ctx.ellipse(0, -5, 4.6 * blur, 7 * blur, 0.12, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0.6, 7, 3.6 * blur, 3.2 * blur, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ── Activité : brasier et braises ───────────────────────────────────────

  private activity(t: number, dt: number, m: { x: number; y: number; r: number }, still: boolean): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';

    // Foyer au bas de l'écran, qui respire.
    const pulse = 0.85 + 0.15 * Math.sin(t * 5.3) * Math.sin(t * 2.1);
    const base = ctx.createRadialGradient(m.x, this.h + 40, 0, m.x, this.h + 40, this.h * 0.55 * pulse);
    base.addColorStop(0, 'rgba(255,190,60,0.55)');
    base.addColorStop(0.35, 'rgba(255,100,20,0.28)');
    base.addColorStop(1, 'rgba(255,40,0,0)');
    ctx.globalAlpha = still ? 1 : clamp01(t * 2);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, this.w, this.h);

    // Chaleur autour de la médaille.
    const heat = ctx.createRadialGradient(m.x, m.y, m.r * 0.8, m.x, m.y, m.r * 1.9);
    heat.addColorStop(0, `rgba(255,140,30,${0.3 * pulse})`);
    heat.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = heat;
    ctx.fillRect(m.x - m.r * 2, m.y - m.r * 2, m.r * 4, m.r * 4);

    // Braises qui montent en ondulant.
    const rate = still ? 0 : 70;
    for (let i = 0; i < Math.round(rate * dt + Math.random() * 0.5); i++) {
      this.spawn({ x: m.x + rand(-0.5, 0.5) * this.w * (0.4 + Math.random() * 0.6), y: this.h + 10, vx: rand(-15, 15), vy: rand(-280, -120), life: rand(1.6, 3.2), size: rand(1, 3.2), color: pick(EMBERS), shape: 'ember', glow: true, wobble: rand(1, 3) });
    }
    if (still && !this.particles.length) {
      for (let i = 0; i < 60; i++) this.spawn({ x: rand(0, this.w), y: rand(this.h * 0.3, this.h), vx: 0, vy: 0, life: 1, size: rand(1, 3), color: pick(EMBERS), shape: 'ember', glow: true });
    }
    if (this.once('flare', t, 0.65)) this.ring(m, 60, EMBERS, 120, 420);
  }

  // ── Nutrition : les trois anneaux se ferment ────────────────────────────

  private nutrition(t: number, m: { x: number; y: number; r: number }, still: boolean): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    NUTRIENTS.forEach((n, i) => {
      const r = m.r * (1.2 + i * 0.13);
      const p = still ? 1 : easeOutCubic(clamp01((t - 0.2 - i * 0.18) / 0.9));
      ctx.lineWidth = 9;
      ctx.strokeStyle = n.color;
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, 0, TAU);
      ctx.stroke();
      if (p <= 0) return;
      const start = -Math.PI / 2;
      const end = start + TAU * p;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, start, end);
      ctx.stroke();
      // Corps de l'anneau sans fusion additive : chaque couleur reste pure (pas de vert qui tire au jaune).
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, start, end);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      if (p < 1) {
        const hx = m.x + r * Math.cos(end);
        const hy = m.y + r * Math.sin(end);
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
        g.addColorStop(0, rgba(n.hot, 0.9));
        g.addColorStop(1, rgba(n.hot, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(hx - 16, hy - 16, 32, 32);
      }
      // Fermeture : feuilles et gouttes jaillissent du haut de l'anneau.
      if (this.once(`close${i}`, t, 1.1 + i * 0.18)) {
        for (let k = 0; k < 16; k++) {
          const leaf = k % 3 !== 0;
          this.spawn({ x: m.x + rand(-6, 6), y: m.y - r, vx: rand(-160, 160), vy: rand(-220, -60), life: rand(1.6, 2.8), size: leaf ? rand(4, 7) : rand(2, 3.5), color: leaf ? pick(LEAVES) : n.color, shape: leaf ? 'leaf' : 'drop', glow: !leaf, vr: rand(-6, 6) });
        }
      }
    });
  }

  // ── Poids : bulles légères ──────────────────────────────────────────────

  private weight(t: number, dt: number, m: { x: number; y: number; r: number }, still: boolean): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(m.x, m.y, m.r * 0.6, m.x, m.y, m.r * 2);
    glow.addColorStop(0, 'rgba(180,110,255,0.22)');
    glow.addColorStop(1, 'rgba(120,80,255,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = glow;
    ctx.fillRect(m.x - m.r * 2, m.y - m.r * 2, m.r * 4, m.r * 4);

    const rate = still ? 0 : 16;
    for (let i = 0; i < Math.round(rate * dt + Math.random() * 0.5); i++) {
      this.spawn({ x: rand(0, this.w), y: this.h + 20, vx: 0, vy: rand(-120, -45), life: rand(4, 8), size: rand(4, 16), color: pick(['#e0a3ff', '#ff9fd0', '#a8d8ff']), shape: 'bubble', glow: false, wobble: rand(0.6, 1.6) });
    }
    if (still && !this.particles.length) {
      for (let i = 0; i < 26; i++) this.spawn({ x: rand(0, this.w), y: rand(0, this.h), vx: 0, vy: 0, life: 5, size: rand(4, 16), color: pick(['#e0a3ff', '#ff9fd0', '#a8d8ff']), shape: 'bubble', glow: false });
    }
    // La médaille s'élève : une gerbe de bulles s'échappe de dessous.
    if (this.once('lift', t, 0.25)) {
      for (let k = 0; k < 22; k++) {
        this.spawn({ x: m.x + rand(-m.r, m.r), y: m.y + m.r * rand(0.6, 1.3), vx: rand(-20, 20), vy: rand(-160, -70), life: rand(1.5, 3), size: rand(3, 10), color: pick(['#e0a3ff', '#ff9fd0']), shape: 'bubble', glow: false, wobble: rand(1, 2) });
      }
    }
  }

  // ── Régularité : les jours s'allument ───────────────────────────────────

  private consistency(t: number, m: { x: number; y: number; r: number }, still: boolean): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    const r = m.r * 1.42;
    const done = 0.25 + STREAK * 0.075;
    for (let i = 0; i < STREAK; i++) {
      const a = -Math.PI / 2 + (i / STREAK) * TAU;
      const x = m.x + r * Math.cos(a);
      const y = m.y + r * Math.sin(a);
      const at = 0.25 + i * 0.075;
      const lit = still || t >= at;
      // Après le tour complet, une lumière court de pastille en pastille : la série continue.
      const chase = t > done + 0.4 ? 0.5 + 0.5 * Math.cos((t - done) * 4 - i * 0.6) : 1;
      const color = `hsl(${200 + (i / STREAK) * 50} 100% 65%)`;
      ctx.globalAlpha = lit ? 0.25 * chase : 0.08;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, lit ? 12 : 6, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = lit ? 0.55 + 0.45 * chase : 0.25;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.fill();
      if (lit && this.once(`day${i}`, t, at) && !still) {
        for (let k = 0; k < 6; k++) this.spawn({ x, y, vx: rand(-60, 60), vy: rand(-60, 60), life: rand(0.3, 0.7), size: rand(0.8, 1.8), color, shape: 'dot', glow: true });
      }
    }
    // Série complète : onde bleue et gerbe d'étincelles.
    const wave = (t - done) / 0.8;
    if (!still && wave > 0 && wave < 1) {
      ctx.strokeStyle = '#7ec4ff';
      ctx.globalAlpha = 0.7 * (1 - wave);
      ctx.lineWidth = 5 * (1 - wave) + 1;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r * (1 + 1.4 * easeOutCubic(wave)), 0, TAU);
      ctx.stroke();
    }
    if (this.once('streak', t, done)) this.ring(m, 50, ['#7ec4ff', '#a8a4ff', ...GOLD], 140, 380);
  }

  // ── Particules ──────────────────────────────────────────────────────────

  /** Gerbe en couronne autour de la médaille. */
  private ring(m: { x: number; y: number; r: number }, count: number, colors: string[], vMin: number, vMax: number): void {
    for (let k = 0; k < count; k++) {
      const a = rand(0, TAU);
      const v = rand(vMin, vMax);
      this.spawn({ x: m.x + Math.cos(a) * m.r, y: m.y + Math.sin(a) * m.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.6, 1.5), size: rand(1, 2.6), color: pick(colors), shape: 'dot', glow: true });
    }
  }

  private spawn(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'vx' | 'vy' | 'life' | 'size' | 'color' | 'shape' | 'glow'>): void {
    if (this.particles.length > 700) return;
    this.particles.push({ max: p.life, rot: rand(0, TAU), vr: 0, wobble: 0, ...p });
  }

  private stepParticles(t: number, dt: number): void {
    const ctx = this.ctx;
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0 || p.y < -40) continue;
      alive.push(p);
      if (p.shape === 'dot') {
        const drag = Math.exp(-2.2 * dt);
        p.vx *= drag;
        p.vy *= drag;
      } else if (p.shape === 'leaf' || p.shape === 'drop') {
        p.vy += 260 * dt;
        p.vx *= Math.exp(-1.2 * dt);
        p.rot += p.vr * dt;
      } else {
        // Braises et bulles : montée qui ondule.
        p.x += Math.sin(t * p.wobble * 2 + p.rot) * 18 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const fade = clamp01(p.life / Math.min(p.max, 0.8));
      ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
      switch (p.shape) {
        case 'dot':
        case 'ember': {
          const flicker = p.shape === 'ember' ? 0.6 + 0.4 * Math.sin(t * 20 + p.rot * 7) : 0.6 + 0.4 * Math.sin(t * 12 + p.rot * 5);
          ctx.globalAlpha = fade * flicker;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.fill();
          if (p.shape === 'ember') {
            ctx.globalAlpha = fade * 0.18;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 3, 0, TAU);
            ctx.fill();
          }
          break;
        }
        case 'leaf':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = fade * 0.95;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,60,0,0.5)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.stroke();
          ctx.restore();
          break;
        case 'drop':
          ctx.globalAlpha = fade;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.fill();
          break;
        case 'bubble': {
          ctx.globalAlpha = Math.min(1, fade * 1.5) * 0.85;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.fillStyle = rgba(p.color, 0.08);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.35, p.y - p.size * 0.35, Math.max(0.8, p.size * 0.18), 0, TAU);
          ctx.fill();
          break;
        }
      }
    }
    this.particles = alive;
  }
}
