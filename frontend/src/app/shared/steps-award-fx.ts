/**
 * Animation de l'objectif de pas, d'après celle de l'app Forme quand l'anneau Bouger se ferme (canvas 2D) :
 * l'anneau bleu ciel se trace pendant que le compteur de pas défile, sa tête incandescente sème des
 * étincelles ; à la fermeture il rebondit, une gerbe d'étincelles et une onde jaillissent, une comète
 * fait un tour d'honneur, puis la médaille arrive au centre (en CSS, voir steps-award.ts).
 * Ensuite l'anneau respire doucement et quelques paillettes s'en échappent.
 */

/** Dégradé de l'anneau : la couleur des pas vers le bleu ciel, et le blanc bleuté de la tête. */
export const STEPS_SKY = { color: '#00c7be', end: '#64d2ff', hot: '#e6f9ff' };
const SPARKS = ['#64d2ff', '#9ee6ff', '#5ff0e6', '#e6f9ff', '#ffffff'];

/** Repères temporels (s). */
const DRAW_FROM = 0.1;
const CLOSE = 1.45;
const LAP_TO = 2.3;
/** La médaille commence son entrée ; les textes arrivent juste après. */
export const MEDAL_AT = 1.7;
export const TEXT_AT = 2.5;

export interface StepsFxOptions {
  /** Taille CSS du canvas (carré), en px. */
  size: number;
  /** Pas du jour, affichés au centre pendant le tracé. */
  steps: number;
  /** « pas » dans la langue de l'utilisateur. */
  unit: string;
  format: (n: number) => string;
  /** Image fixe à cet instant (Réduire les animations). */
  stillAt?: number;
  /** Appelé quand l'anneau se ferme, pour un retour haptique. */
  onClose?: () => void;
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
  star: boolean;
  /** Freinage (par seconde). */
  drag: number;
}

const TAU = Math.PI * 2;
const TOP = -Math.PI / 2;
const FONT = "ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export class StepsAwardFx {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly size: number;
  private readonly r: number;
  private readonly w: number;
  private particles: Particle[] = [];
  private raf = 0;
  private t0 = 0;
  private prev = 0;
  private closed = false;
  /** Paillettes d'ambiance encore dues (fractions). */
  private twinkleDebt = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly options: StepsFxOptions,
  ) {
    const size = (this.size = options.size);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.setTransform(dpr, 0, 0, dpr, (size * dpr) / 2, (size * dpr) / 2);
    this.w = size * 0.085;
    this.r = size * 0.33;
  }

  /** Rayon intérieur de l'anneau (px CSS), pour y loger la médaille. */
  get innerRadius(): number {
    return this.r - this.w / 2;
  }

  /** Lance (ou relance) l'animation depuis le début. */
  play(): void {
    cancelAnimationFrame(this.raf);
    this.particles = [];
    this.closed = false;
    if (this.options.stillAt != null) {
      this.render(this.options.stillAt, 0, true);
      return;
    }
    this.t0 = this.prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.prev) / 1000);
      this.prev = now;
      this.render((now - this.t0) / 1000, dt, false);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  private render(t: number, dt: number, still: boolean): void {
    const ctx = this.ctx;
    const half = this.size / 2;
    ctx.clearRect(-half, -half, this.size, this.size);

    const progress = still ? 1 : easeInOutCubic(clamp01((t - DRAW_FROM) / (CLOSE - DRAW_FROM)));
    if (!still && !this.closed && t >= CLOSE) {
      this.closed = true;
      this.burst();
      this.options.onClose?.();
    }

    // Rebond de fermeture : un ressort amorti.
    const since = t - CLOSE;
    const pop = still || since < 0 ? 0 : Math.exp(-6 * since) * Math.sin(12 * since);
    ctx.save();
    ctx.scale(1 + 0.12 * pop, 1 + 0.12 * pop);

    this.drawRing(progress, t, still);
    if (!still) {
      this.drawHead(progress, t, dt);
      this.drawLap(t);
    }
    ctx.restore();

    if (!still) {
      this.drawFlash(t);
      this.drawCounter(t);
      this.ambient(t, dt);
      this.stepParticles(dt);
    }
  }

  /** Piste, arc en dégradé, et halo qui respire une fois l'anneau fermé. */
  private drawRing(progress: number, t: number, still: boolean): void {
    const { ctx, r, w } = this;
    ctx.lineCap = 'round';

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(0, 199, 190, 0.2)';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    if (progress <= 0.002) return;

    const end = TOP + progress * TAU;
    const gradient = this.arcGradient(progress);

    // Halo : plus fort à la fermeture, puis une lente respiration.
    const breath = still ? 0.35 : t < CLOSE ? 0.25 * progress : 0.3 + 0.12 * Math.sin((t - CLOSE) * 2.4) + 0.5 * Math.exp(-(t - CLOSE) * 2.5);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = breath;
    ctx.shadowColor = STEPS_SKY.end;
    ctx.shadowBlur = w * 1.6;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = w * 1.05;
    ctx.beginPath();
    ctx.arc(0, 0, r, TOP, end);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, TOP, end);
    ctx.stroke();

    // Extrémité : capuchon rond ombré qui passe par-dessus le départ, comme sur les anneaux Activité.
    const hx = r * Math.cos(end);
    const hy = r * Math.sin(end);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = w * 0.35;
    ctx.shadowOffsetX = Math.cos(end + Math.PI / 2) * w * 0.12;
    ctx.shadowOffsetY = Math.sin(end + Math.PI / 2) * w * 0.12;
    ctx.fillStyle = STEPS_SKY.end;
    ctx.beginPath();
    ctx.arc(hx, hy, w / 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private arcGradient(progress: number): CanvasGradient | string {
    if (!('createConicGradient' in this.ctx)) return STEPS_SKY.end;
    const g = this.ctx.createConicGradient(TOP, 0, 0);
    g.addColorStop(0, STEPS_SKY.color);
    g.addColorStop(Math.max(0.01, Math.min(1, progress)), STEPS_SKY.end);
    if (progress < 1) g.addColorStop(1, STEPS_SKY.end);
    return g;
  }

  /** Tête incandescente pendant le tracé, qui sème des étincelles dans son sillage. */
  private drawHead(progress: number, t: number, dt: number): void {
    if (t < DRAW_FROM || t > CLOSE + 0.15 || progress <= 0.002) return;
    const { ctx, r, w } = this;
    const a = TOP + progress * TAU;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    const fade = t > CLOSE ? 1 - (t - CLOSE) / 0.15 : Math.min(1, (t - DRAW_FROM) / 0.2);

    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, w * 1.6);
    glow.addColorStop(0, 'rgba(230, 249, 255, 0.95)');
    glow.addColorStop(0.35, 'rgba(100, 210, 255, 0.55)');
    glow.addColorStop(1, 'rgba(100, 210, 255, 0)');
    ctx.globalAlpha = fade;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, w * 1.6, 0, TAU);
    ctx.fill();

    // Plus la tête va vite (milieu du tracé), plus elle sème.
    const speed = Math.sin(Math.PI * clamp01((t - DRAW_FROM) / (CLOSE - DRAW_FROM)));
    const count = Math.round(dt * 160 * (0.3 + speed));
    const k = this.size / 400;
    for (let i = 0; i < count; i++) {
      const back = a - Math.PI / 2 + rand(-0.5, 0.5);
      const v = rand(20, 90) * k;
      this.particles.push({
        x: x + rand(-w, w) * 0.35,
        y: y + rand(-w, w) * 0.35,
        vx: Math.cos(back) * v,
        vy: Math.sin(back) * v,
        life: 0,
        max: rand(0.3, 0.7),
        size: rand(0.8, 2) * k,
        color: pick(SPARKS),
        star: false,
        drag: 3,
      });
    }
  }

  /** Gerbe de fermeture : des étincelles partent de tout l'anneau, vers l'extérieur surtout. */
  private burst(): void {
    const { r, w } = this;
    const k = this.size / 400;
    for (let i = 0; i < 200; i++) {
      const a = rand(0, TAU);
      const rr = r + rand(-w / 2, w / 2);
      const outward = Math.random() < 0.82 ? 1 : -0.45;
      const v = rand(60, 360) * k * outward;
      const tangent = rand(-50, 50) * k;
      this.particles.push({
        x: rr * Math.cos(a),
        y: rr * Math.sin(a),
        vx: Math.cos(a) * v - Math.sin(a) * tangent,
        vy: Math.sin(a) * v + Math.cos(a) * tangent,
        life: 0,
        max: rand(0.6, 1.5),
        size: rand(1, 2.6) * k,
        color: pick(SPARKS),
        star: Math.random() < 0.25,
        drag: rand(1.8, 3),
      });
    }
  }

  /** Éclair blanc bleuté et onde de choc à la fermeture. */
  private drawFlash(t: number): void {
    const since = t - CLOSE;
    if (since < 0 || since > 0.9) return;
    const { ctx, r, w } = this;
    ctx.globalCompositeOperation = 'lighter';

    const flash = Math.exp(-since * 7);
    const glow = ctx.createRadialGradient(0, 0, r - w * 2, 0, 0, r + w * 3);
    glow.addColorStop(0, 'rgba(100, 210, 255, 0)');
    glow.addColorStop(0.5, `rgba(230, 249, 255, ${0.55 * flash})`);
    glow.addColorStop(1, 'rgba(100, 210, 255, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + w * 3, 0, TAU);
    ctx.fill();

    const k = easeOutCubic(since / 0.9);
    ctx.globalAlpha = (1 - k) * 0.7;
    ctx.strokeStyle = STEPS_SKY.end;
    ctx.lineWidth = w * 0.5 * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + k * this.size * 0.2, 0, TAU);
    ctx.stroke();
  }

  /** Tour d'honneur : une comète blanche file autour de l'anneau fermé en ralentissant. */
  private drawLap(t: number): void {
    if (t < CLOSE || t > LAP_TO) return;
    const { ctx, r, w } = this;
    const k = (t - CLOSE) / (LAP_TO - CLOSE);
    const head = TOP + TAU * easeOutCubic(k);
    const fade = Math.sin(Math.PI * Math.min(1, k * 1.15));
    const TAIL = 26;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = TAIL; i > 0; i--) {
      const f = 1 - i / TAIL;
      ctx.globalAlpha = fade * f * f * 0.9;
      ctx.strokeStyle = i < 4 ? STEPS_SKY.hot : STEPS_SKY.end;
      ctx.lineWidth = w * (0.25 + 0.4 * f);
      ctx.beginPath();
      ctx.arc(0, 0, r, head - i * 0.045, head - (i - 1) * 0.045);
      ctx.stroke();
    }
  }

  /** Compteur de pas au centre pendant le tracé ; il s'efface quand la médaille arrive. */
  private drawCounter(t: number): void {
    const out = clamp01((t - (MEDAL_AT - 0.2)) / 0.25);
    if (out >= 1) return;
    const ctx = this.ctx;
    const value = this.options.steps * easeOutCubic(clamp01((t - DRAW_FROM) / (CLOSE - DRAW_FROM)));
    const alpha = Math.min(1, t / 0.25) * (1 - out);
    const scale = 1 - 0.25 * out;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(this.size * 0.1)}px ${FONT}`;
    ctx.fillText(this.options.format(Math.round(value)), 0, -this.size * 0.012);
    ctx.fillStyle = STEPS_SKY.end;
    ctx.font = `700 ${Math.round(this.size * 0.036)}px ${FONT}`;
    ctx.fillText(this.options.unit.toUpperCase(), 0, this.size * 0.07);
    ctx.restore();
  }

  /** Après le tour d'honneur, quelques paillettes s'échappent de l'anneau. */
  private ambient(t: number, dt: number): void {
    if (t < LAP_TO) return;
    const { r, w } = this;
    const k = this.size / 400;
    this.twinkleDebt += dt * 7;
    while (this.twinkleDebt >= 1) {
      this.twinkleDebt -= 1;
      const a = rand(0, TAU);
      const rr = r + rand(-w, w * 1.5);
      const v = rand(6, 20) * k;
      this.particles.push({
        x: rr * Math.cos(a),
        y: rr * Math.sin(a),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 6 * k,
        life: 0,
        max: rand(0.9, 1.8),
        size: rand(1.2, 2.4) * k,
        color: pick(SPARKS),
        star: Math.random() < 0.6,
        drag: 0.5,
      });
    }
  }

  private stepParticles(dt: number): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.life / p.max;
      // Les paillettes s'allument puis s'éteignent ; les étincelles faiblissent en continu.
      ctx.globalAlpha = p.star ? Math.sin(Math.PI * k) : 1 - k * k;
      ctx.fillStyle = p.color;
      if (p.star) this.star(p.x, p.y, p.size * 2.6 * (0.6 + 0.4 * Math.sin(Math.PI * k)));
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - 0.5 * k), 0, TAU);
        ctx.fill();
      }
      alive.push(p);
    }
    this.particles = alive;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Étoile à quatre branches effilées. */
  private star(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    const n = s * 0.18;
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x + n, y - n, x + s, y);
    ctx.quadraticCurveTo(x + n, y + n, x, y + s);
    ctx.quadraticCurveTo(x - n, y + n, x - s, y);
    ctx.quadraticCurveTo(x - n, y - n, x, y - s);
    ctx.fill();
  }
}
