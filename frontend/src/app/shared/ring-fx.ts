import { FxColors } from './ring-variants';

/**
 * Moteur de l'animation « anneaux fermés » (canvas 2D, fusion additive). Deux rythmes :
 *
 * classique (objectifs du jour, ~2 s) : les anneaux se tracent, une gerbe d'étincelles jaillit à la
 *   fermeture, ils tournent en s'effilochant à peine, puis un petit éclat.
 * rare (défis, ~3,6 s) : les anneaux se dissolvent entièrement en filaments d'énergie qui tourbillonnent,
 *   une brèche s'ouvre et les extrémités se recourbent ; tout se resserre dans un flash et une onde de choc.
 * Ensuite, les anneaux reformés scintillent doucement.
 *
 * Chaque anneau devient un ruban de filaments : une « colonne vertébrale » commune (somme de sinus de
 * fréquences entières, donc périodique, sans couture), plus une variation fine par filament. Le ruban
 * se pince et s'élargit le long du cercle, comme de la soie qui vrille. En mode « lighter », les
 * filaments qui se croisent tirent vers le blanc : c'est l'aspect incandescent.
 */
export interface FxSpec {
  rings: FxColors[];
  prism?: boolean;
  nova?: boolean;
  /** Les étincelles montent comme d'un feu. */
  fire?: boolean;
  /** Animation complète des défis ; sinon le rythme court des objectifs du jour. */
  rare?: boolean;
  /** Pluie de paillettes après le flash : 1 à 4. */
  glitter?: number;
  /** Couleurs qui ondulent comme une aurore boréale. */
  aurora?: boolean;
  /** Ondes de choc au flash. */
  waves?: number;
  /** Comètes par anneau. */
  comets?: number;
}

/** Repères temporels (en s) d'un rythme d'animation. */
interface Timeline {
  morphFrom: number;
  morphTo: number;
  swirlTo: number;
  convergeTo: number;
  solidOut: number;
  solidIn: number;
  flash: number;
  /** Dispersion maximale des filaments (1 = anneaux entièrement dissous). */
  peak: number;
  /** Tours supplémentaires pendant le tourbillon, et fin de l'accélération. */
  spin: number;
  spinTo: number;
}

const RARE: Timeline = { morphFrom: 0.55, morphTo: 1.35, swirlTo: 3, convergeTo: 3.55, solidOut: 0.6, solidIn: 3.3, flash: 3.42, peak: 1, spin: 2.4, spinTo: 2.6 };
const CLASSIC_TIMING: Timeline = { morphFrom: 0.75, morphTo: 1.1, swirlTo: 1.45, convergeTo: 1.85, solidOut: 0.9, solidIn: 1.6, flash: 1.75, peak: 0.42, spin: 1.2, spinTo: 1.8 };

/** Instant du flash, pour caler l'apparition des textes. */
export const flashAt = (rare: boolean) => (rare ? RARE : CLASSIC_TIMING).flash;

export interface FxOptions {
  /** Taille CSS du canvas (carré), en px. */
  size: number;
  /** Image fixe à cet instant (Réduire les animations, vignettes). */
  stillAt?: number;
  /** Appelé au flash final, pour un retour haptique. */
  onFlash?: () => void;
}

const TAU = Math.PI * 2;
const SEG = 128;
const DRAW = 0.7;
const STAGGER = 0.09;
/** Épaisseur d'anneau (part de la taille du canvas) selon le nombre d'anneaux. */
const WIDTH = [0, 0.085, 0.075, 0.068, 0.056, 0.047, 0.04, 0.034];

interface Term {
  k: number;
  a: number;
  w: number;
  p: number;
}

interface Strand {
  terms: Term[];
  spread: number;
  phase: number;
  gapJitter: number;
  width: number;
  alpha: number;
  flare: number;
  hueOff: number;
}

interface Ring {
  r: number;
  w: number;
  dir: number;
  fx: FxColors;
  hue: number;
  /** Déformation commune à tout le ruban. */
  spine: Term[];
  /** Fréquence et vitesse des pincements du ruban. */
  twistK: number;
  twistW: number;
  gap: number;
  strands: Strand[];
  popped: boolean;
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
  tw: number;
  /** Paillette en étoile à quatre branches. */
  star?: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
const easeInCubic = (x: number) => x ** 3;
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Amplitude des filaments : 0 = anneau net, 1 = pleine dispersion. */
function amplitude(t: number, tl: Timeline): number {
  const swirl = tl.swirlTo - tl.morphTo;
  if (t < tl.morphFrom) return 0;
  if (t < tl.morphTo) return tl.peak * easeInOutCubic((t - tl.morphFrom) / (tl.morphTo - tl.morphFrom));
  if (t < tl.swirlTo) return tl.peak * (1 + 0.1 * Math.sin((TAU * 1.5 * (t - tl.morphTo)) / swirl));
  if (t < tl.convergeTo) return tl.peak * (1 - easeInCubic((t - tl.swirlTo) / (tl.convergeTo - tl.swirlTo)));
  return 0.045 + 0.02 * Math.sin(t * 2.2);
}

/** Opacité de l'anneau plein : il s'efface quand les filaments prennent le relais, puis revient. */
function solidity(t: number, tl: Timeline): number {
  // Animation classique : les filaments restent légers, l'anneau ne s'efface qu'à moitié.
  const floor = tl.peak < 1 ? 0.45 : 0;
  if (t < tl.solidOut) return 1;
  if (t < tl.solidOut + 0.45) return 1 - (1 - floor) * easeInOutCubic((t - tl.solidOut) / 0.45);
  if (t < tl.solidIn) return floor;
  if (t < tl.solidIn + 0.4) return floor + (1 - floor) * easeOutCubic((t - tl.solidIn) / 0.4);
  return 1;
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function hueOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function makeTerms(count: number, kMin: number, kMax: number, speed: number): Term[] {
  const raw = Array.from({ length: count }, () => ({
    k: Math.floor(rand(kMin, kMax + 1)),
    a: rand(0.2, 0.6),
    w: rand(0.5, 1) * speed * (Math.random() < 0.5 ? -1 : 1),
    p: rand(0, TAU),
  }));
  const total = raw.reduce((s, x) => s + x.a, 0);
  return raw.map(x => ({ ...x, a: x.a / total }));
}

const wave = (terms: Term[], a: number, t: number) => {
  let n = 0;
  for (const term of terms) n += term.a * Math.sin(term.k * a + term.w * t + term.p);
  return n;
};

function makeStrands(count: number): Strand[] {
  // Les extrémités d'un même ruban se recourbent du même côté, comme une volute de fumée.
  const curl = Math.random() < 0.7 ? 1 : -1;
  return Array.from({ length: count }, (_, i) => ({
    terms: makeTerms(3, 3, 14, 2.4),
    // Réparti sur toute la largeur du ruban, du bord intérieur au bord extérieur.
    spread: ((i + rand(0.2, 0.8)) / count) * 2 - 1,
    phase: rand(-0.05, 0.05),
    gapJitter: rand(-0.07, 0.07),
    width: rand(0.45, 1.15),
    alpha: rand(0.45, 1),
    flare: rand(0.6, 1.3) * curl,
    hueOff: rand(-40, 40),
  }));
}

export class RingFx {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly rings: Ring[];
  private readonly size: number;
  private readonly pts = new Float32Array((SEG + 1) * 2);
  /** Déformation commune du ruban, calculée une fois par anneau et par image. */
  private readonly spineAt = new Float32Array(SEG + 1);
  private readonly pinchAt = new Float32Array(SEG + 1);
  private readonly stars: { x: number; y: number; s: number; p: number }[] = [];
  private particles: Particle[] = [];
  private raf = 0;
  private t0 = 0;
  private prev = 0;
  private flashed = false;
  /** Comètes déjà éclatées. */
  private readonly burst = new Set<string>();
  private readonly tl: Timeline;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly spec: FxSpec,
    private readonly options: FxOptions,
  ) {
    this.tl = spec.rare ? RARE : CLASSIC_TIMING;
    const size = (this.size = options.size);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.setTransform(dpr, 0, 0, dpr, (size * dpr) / 2, (size * dpr) / 2);

    const n = spec.rings.length;
    // De 1 à 7 anneaux : plus il y en a, plus ils sont fins, pour tenir dans le même cercle.
    const w = size * (WIDTH[n] ?? WIDTH[7]);
    const r0 = size * (n === 1 ? 0.24 : n <= 3 ? 0.29 : 0.31);
    this.rings = spec.rings.map((fx, i) => ({
      r: r0 - i * w * 1.22,
      w,
      dir: i % 2 ? -1 : 1,
      fx,
      hue: hueOf(fx.color),
      spine: makeTerms(4, 2, 5, 1.6),
      twistK: Math.floor(rand(3, 6)),
      twistW: rand(1, 2) * (i % 2 ? -1 : 1),
      gap: rand(0.26, 0.38),
      // Le nombre total de filaments reste à peu près constant : même coût quel que soit le nombre d'anneaux.
      strands: makeStrands(Math.max(14, Math.min(40, Math.round(90 / n)))),
      popped: false,
    }));

    if (spec.nova) {
      for (let i = 0; i < 80; i++) this.stars.push({ x: rand(-0.5, 0.5) * size, y: rand(-0.5, 0.5) * size, s: rand(0.4, 1.4), p: rand(0, TAU) });
    }
  }

  /** Lance (ou relance) l'animation depuis le début. */
  play(): void {
    cancelAnimationFrame(this.raf);
    this.particles = [];
    this.flashed = false;
    this.burst.clear();
    this.rings.forEach(r => (r.popped = false));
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
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(-half, -half, this.size, this.size);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const amp = amplitude(t, this.tl);
    const solid = solidity(t, this.tl);

    if (this.spec.nova) this.drawStars(t);
    this.rings.forEach(ring => this.drawBloom(ring, t, Math.max(amp, solid * 0.55)));
    this.rings.forEach((ring, i) => {
      const rot = ring.dir * (0.45 * t + Math.PI * this.tl.spin * smoothstep(0.45, this.tl.spinTo, t));
      if (amp > 0.004) this.drawStrands(ring, i, t, amp, rot, still ? 0 : dt);
      this.drawSolid(ring, i, t, still ? 1 : solid, still);
    });
    if (!still) {
      this.drawComets(t, dt);
      this.drawFlash(t);
      this.stepParticles(t, dt);
    }
  }

  /**
   * Comètes : des têtes incandescentes foncent autour de chaque anneau en accélérant, avec une traînée
   * qui s'effile, lâchent des étincelles dans leur sillage, puis éclatent au flash.
   */
  private drawComets(t: number, dt: number): void {
    const n = this.spec.comets ?? 0;
    const flash = this.tl.flash;
    if (!n || t < 0.35 || t > flash + 0.05) return;
    const ctx = this.ctx;
    const fade = Math.min(1, (t - 0.35) / 0.3) * (t > flash - 0.15 ? Math.max(0, (flash + 0.05 - t) / 0.2) : 1);
    const TAIL = 22;
    this.rings.forEach((ring, i) => {
      // L'angle accélère : un tour et quart par seconde au départ, beaucoup plus vite avant le flash.
      const base = ring.dir * TAU * (1.25 * t + 0.35 * t * t) + i * 0.6 - Math.PI / 2;
      for (let c = 0; c < n; c++) {
        const head = base + (c * TAU) / n;
        for (let k = TAIL; k >= 0; k--) {
          const a = head - ring.dir * k * 0.055;
          const f = 1 - k / TAIL;
          ctx.globalAlpha = fade * f * f * 0.85;
          ctx.fillStyle = k < 3 ? ring.fx.hot : ring.fx.color;
          ctx.beginPath();
          ctx.arc(ring.r * Math.cos(a), ring.r * Math.sin(a), Math.max(0.6, ring.w * 0.55 * f), 0, TAU);
          ctx.fill();
        }
        const hx = ring.r * Math.cos(head);
        const hy = ring.r * Math.sin(head);
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, ring.w * 2.2);
        g.addColorStop(0, rgba(ring.fx.hot, 0.95 * fade));
        g.addColorStop(1, rgba(ring.fx.hot, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(hx - ring.w * 2.2, hy - ring.w * 2.2, ring.w * 4.4, ring.w * 4.4);
        if (dt > 0 && Math.random() < dt * 40) {
          const tx = -Math.sin(head) * ring.dir;
          const ty = Math.cos(head) * ring.dir;
          const v = rand(20, 90);
          this.spawn(hx, hy, -tx * v + rand(-20, 20), -ty * v + rand(-20, 20), rand(0.4, 1), Math.random() < 0.5 ? ring.fx.hot : ring.fx.color);
        }
        // Au flash, chaque comète éclate en gerbe.
        if (t >= flash - 0.02 && !this.burst.has(`${i}-${c}`)) {
          this.burst.add(`${i}-${c}`);
          for (let k = 0; k < 26; k++) {
            const a = rand(0, TAU);
            const v = rand(80, 300);
            this.spawn(hx, hy, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 1.3), k % 2 ? ring.fx.hot : ring.fx.color);
          }
        }
      }
    });
  }

  private color(ring: Ring, i: number, t: number, hueOff = 0, light = 62): string {
    if (this.spec.prism) return `hsl(${(ring.hue + i * 40 + hueOff + t * 90) % 360} 100% ${light}%)`;
    // Aurore : la teinte ondule autour de celle de l'anneau, sans quitter sa famille de couleurs.
    if (this.spec.aurora) return `hsl(${(ring.hue + 32 * Math.sin(t * 1.4 + i * 0.7) + hueOff * 0.3 + 360) % 360} 100% ${light + 4}%)`;
    return ring.fx.color;
  }

  private drawStars(t: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffffff';
    for (const s of this.stars) {
      ctx.globalAlpha = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(s.p + t * 2.5));
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
  }

  private drawBloom(ring: Ring, t: number, strength: number): void {
    if (strength <= 0.01) return;
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(0, 0, ring.r * 0.7, 0, 0, ring.r * 1.4);
    const base = this.spec.prism ? `hsla(${(ring.hue + t * 90) % 360},100%,60%,` : null;
    g.addColorStop(0, base ? `${base}0)` : rgba(ring.fx.glow, 0));
    g.addColorStop(0.42, base ? `${base}${0.09 * strength})` : rgba(ring.fx.glow, 0.09 * strength));
    g.addColorStop(1, base ? `${base}0)` : rgba(ring.fx.glow, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(-ring.r * 1.6, -ring.r * 1.6, ring.r * 3.2, ring.r * 3.2);
  }

  private drawSolid(ring: Ring, i: number, t: number, solid: number, still: boolean): void {
    const ctx = this.ctx;
    const p = still ? 1 : easeOutCubic(clamp01((t - i * STAGGER) / DRAW));
    if (p <= 0) return;

    // Piste sombre, visible pendant le tracé.
    if (p < 1) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = ring.fx.glow;
      ctx.lineWidth = ring.w;
      ctx.beginPath();
      ctx.arc(0, 0, ring.r, 0, TAU);
      ctx.stroke();
    }
    if (solid <= 0.01) return;

    const start = -Math.PI / 2;
    const end = start + TAU * p;
    const color = this.color(ring, i, t);
    const arc = () => {
      ctx.beginPath();
      ctx.arc(0, 0, ring.r, start, end);
      ctx.stroke();
    };
    // Halo, corps net (sans fusion, pour garder la couleur pure), puis un liseré clair.
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.12 * solid;
    ctx.lineWidth = ring.w * 1.6;
    arc();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
    ctx.globalAlpha = solid;
    ctx.lineWidth = ring.w;
    arc();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = ring.fx.hot;
    ctx.globalAlpha = 0.22 * solid;
    ctx.lineWidth = ring.w * 0.22;
    arc();

    // Tête incandescente pendant le tracé, gerbe d'étincelles à la fermeture.
    if (!still && p < 1) {
      const hx = ring.r * Math.cos(end);
      const hy = ring.r * Math.sin(end);
      const g = this.ctx.createRadialGradient(hx, hy, 0, hx, hy, ring.w * 1.5);
      g.addColorStop(0, rgba(ring.fx.hot, 0.9));
      g.addColorStop(1, rgba(ring.fx.hot, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(hx - ring.w * 1.5, hy - ring.w * 1.5, ring.w * 3, ring.w * 3);
    }
    if (!still && p >= 0.999 && !ring.popped) {
      ring.popped = true;
      for (let k = 0; k < 28; k++) {
        const a = rand(0, TAU);
        const v = rand(50, 230);
        this.spawn(0, -ring.r, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 1.2), k % 3 ? ring.fx.hot : color);
      }
    }
  }

  private drawStrands(ring: Ring, i: number, t: number, amp: number, rot: number, dt: number): void {
    const ctx = this.ctx;
    const { r, w } = ring;
    const pts = this.pts;
    const tailTo = Math.floor(SEG * 0.1);
    const headFrom = Math.floor(SEG * 0.86);
    const radial = w * 0.6 * Math.min(1, r / (w * 3.6));
    const baseSweep = TAU - amp * ring.gap;
    for (let j = 0; j <= SEG; j++) {
      const a = (baseSweep * j) / SEG;
      this.spineAt[j] = wave(ring.spine, a, t) * radial;
      // Le ruban se pince puis s'élargit : les filaments se resserrent en nœuds lumineux.
      this.pinchAt[j] = 0.3 + 0.7 * Math.abs(Math.cos(ring.twistK * a + ring.twistW * t));
    }

    ring.strands.forEach((s, k) => {
      const sweep = TAU - amp * (ring.gap + s.gapJitter);
      const body = new Path2D();
      const ends = new Path2D();
      for (let j = 0; j <= SEG; j++) {
        const x = j / SEG;
        const a = sweep * x;
        const fine = wave(s.terms, a, t);
        const flare = x > 0.84 ? ((x - 0.84) / 0.16) ** 2 : 0;
        const rr = r + amp * (this.spineAt[j] + s.spread * w * 0.55 * this.pinchAt[j] + fine * w * 0.2 + flare * s.flare * w * 1.05);
        const th = -Math.PI / 2 + rot + s.phase + a + amp * flare * s.flare * 0.1;
        const px = rr * Math.cos(th);
        const py = rr * Math.sin(th);
        pts[j * 2] = px;
        pts[j * 2 + 1] = py;
        if (j === 0) body.moveTo(px, py);
        else body.lineTo(px, py);
        if (j === 0 || j === headFrom) ends.moveTo(px, py);
        else if (j <= tailTo || j > headFrom) ends.lineTo(px, py);
      }

      const color = this.color(ring, i, t, s.hueOff);
      ctx.strokeStyle = color;
      // Halo : un filament sur trois suffit, les traits larges sont les plus coûteux à peindre.
      if (k % 3 === 0) {
        ctx.globalAlpha = 0.11 * amp * s.alpha;
        ctx.lineWidth = s.width * 8;
        ctx.stroke(body);
      }
      ctx.globalAlpha = Math.min(1, 0.36 * amp * s.alpha);
      ctx.lineWidth = s.width;
      ctx.stroke(body);
      // Extrémités chauffées à blanc, comme la tête d'un anneau.
      ctx.strokeStyle = ring.fx.hot;
      ctx.globalAlpha = 0.32 * amp * s.alpha;
      ctx.lineWidth = s.width * 1.1;
      ctx.stroke(ends);

      // Poussière d'étoiles arrachée aux filaments.
      if (dt > 0 && amp > 0.35 && Math.random() < dt * 60 * (this.spec.fire ? 0.2 : 0.09)) {
        const j = Math.floor(Math.random() * SEG);
        const px = pts[j * 2];
        const py = pts[j * 2 + 1];
        const len = Math.hypot(px, py) || 1;
        const tx = (-py / len) * ring.dir;
        const ty = (px / len) * ring.dir;
        const vt = rand(30, 110);
        const vr = rand(5, 60);
        this.spawn(px, py, tx * vt + (px / len) * vr, ty * vt + (py / len) * vr, rand(0.7, 1.9), Math.random() < 0.5 ? ring.fx.hot : color);
      }
    });
  }

  private drawFlash(t: number): void {
    const ctx = this.ctx;
    const nova = !!this.spec.nova;
    const outer = this.rings[0];

    const flash = this.tl.flash;
    const rare = !!this.spec.rare;
    if (t >= flash && !this.flashed) {
      this.flashed = true;
      this.options.onFlash?.();
      this.glitterBurst();
      const count = nova ? 110 : rare ? 55 : 22;
      for (const ring of this.rings) {
        for (let k = 0; k < count; k++) {
          const a = rand(0, TAU);
          const v = rand(rare ? 140 : 80, nova ? 560 : rare ? 440 : 260);
          const px = ring.r * Math.cos(a);
          const py = ring.r * Math.sin(a);
          this.spawn(px, py, Math.cos(a) * v, Math.sin(a) * v, rand(0.6, 1.6), k % 2 ? ring.fx.hot : this.color(ring, 0, t));
        }
      }
    }

    const f = Math.exp(-(((t - flash) / 0.09) ** 2)) * (rare ? 1 : 0.35);
    if (f > 0.01) {
      const radius = outer.r * (nova ? 2.2 : 1.4);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      g.addColorStop(0, `rgba(255,255,255,${(nova ? 1 : 0.8) * f})`);
      g.addColorStop(0.5, rgba(outer.fx.hot, 0.35 * f));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }

    const waves = this.spec.waves
      ? [0, 0.15, 0.3, 0.45].slice(0, this.spec.waves)
      : nova ? [0, 0.14, 0.3] : rare ? [0] : [];
    this.glitterRain(t);
    waves.forEach((delay, k) => {
      const x = (t - flash - delay) / 0.75;
      if (x <= 0 || x >= 1) return;
      ctx.strokeStyle = k === 0 ? outer.fx.hot : this.rings[Math.min(k, this.rings.length - 1)].fx.glow;
      ctx.globalAlpha = 0.6 * (1 - x);
      ctx.lineWidth = 4 * (1 - x) + 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, outer.r * (1 + 1.9 * easeOutCubic(x)), 0, TAU);
      ctx.stroke();
    });
  }

  private spawn(x: number, y: number, vx: number, vy: number, life: number, color: string, star = false): void {
    if (this.particles.length > 1100) return;
    this.particles.push({ x, y, vx, vy, life, max: life, size: star ? rand(1.6, 3.6) : rand(0.6, 2.1), color, tw: rand(0, TAU), star });
  }

  /** Au flash, une nuée de paillettes en étoile s'ouvre autour des anneaux. */
  private glitterBurst(): void {
    const g = this.spec.glitter ?? 0;
    if (!g) return;
    const outer = this.rings[0];
    for (let k = 0; k < g * 45; k++) {
      const a = rand(0, TAU);
      const d = outer.r * rand(0.3, 1.6);
      const v = rand(10, 40 + g * 25);
      const ring = this.rings[k % this.rings.length];
      this.spawn(Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * v, Math.sin(a) * v, rand(1.2, 2.6), k % 3 ? '#ffffff' : ring.fx.hot, true);
    }
  }

  /** Après le flash, les paillettes continuent de tomber doucement, plus denses à chaque palier. */
  private glitterRain(t: number): void {
    const g = this.spec.glitter ?? 0;
    const since = t - this.tl.flash;
    if (!g || since < 0 || since > 2.4 || Math.random() > g * 0.18) return;
    const half = this.size / 2;
    const ring = this.rings[Math.floor(Math.random() * this.rings.length)];
    this.spawn(rand(-half, half) * 0.9, rand(-half, -half * 0.2), rand(-8, 8), rand(14, 40), rand(1.4, 2.8), Math.random() < 0.6 ? '#ffffff' : ring.fx.hot, true);
  }

  private stepParticles(t: number, dt: number): void {
    const ctx = this.ctx;
    const drag = Math.exp(-1.9 * dt);
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vx *= drag;
      p.vy *= drag;
      if (this.spec.fire) p.vy -= 70 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      alive.push(p);
      ctx.globalAlpha = (p.life / p.max) ** 0.7 * (0.55 + 0.45 * Math.sin(p.tw + t * 14));
      ctx.fillStyle = p.color;
      if (p.star) {
        // Étoile à quatre branches qui scintille et tourne doucement.
        const s = p.size * (0.6 + 0.4 * Math.sin(p.tw + t * 9));
        const r = p.tw + t * 1.5;
        const c = Math.cos(r) * s * 2.2;
        const d = Math.sin(r) * s * 2.2;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x + c, p.y + d);
        ctx.lineTo(p.x - c, p.y - d);
        ctx.moveTo(p.x - d, p.y + c);
        ctx.lineTo(p.x + d, p.y - c);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.45, 0, TAU);
        ctx.fill();
      } else if (p.size < 1.4) {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 2, 0, TAU);
        ctx.fill();
      }
    }
    this.particles = alive;
  }
}
