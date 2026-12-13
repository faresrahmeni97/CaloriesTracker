import { FxColors, Kit, Particle, StreakBatch, TAU, blit, clamp01, easeOutCubic, glowSprite, mix, particle, pick, rand, starSprite, stepParticles } from './core';
import { textPoints, textWidth } from './glyphs';
import { Scene } from './scene';

/**
 * Gerbe : pivoine (boule pleine), anneau, double anneau, cœur, saule (longues traînées d'or qui retombent)
 * ou palmier (quelques grosses comètes qui fusent et laissent une traînée).
 */
type Shape = 'peony' | 'ring' | 'double' | 'heart' | 'willow' | 'palm';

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

/** Étincelle du chiffre : elle file du centre vers sa place, y scintille, puis s'effrite. */
interface Letter {
  tx: number;
  ty: number;
  delay: number;
  crumble: number;
  color: string;
  tw: number;
  gone: boolean;
}

export interface FireworksMode {
  /** Feu d'artifice d'amour : grand cœur au centre et cœurs qui montent (17K de Wijden). */
  love?: boolean;
  /** Texte écrit par la gerbe centrale (« −5 », « 69 kg »…). */
  text?: string;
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

const PINKS = ['#ff3f8e', '#ff6fae', '#ff2d55', '#ff8fc4', '#ffb3d9', '#e8174f'];
const WILLOW = ['#ffd76a', '#ffe9a3', '#ffbf1f'];

/** Après le choc, une gerbe toutes les… (s), selon l'intensité ; puis plus calme. */
const PACE: [number, number][] = [
  [0.7, 1.1],
  [0.7, 1.1],
  [0.5, 0.85],
  [0.35, 0.65],
  [0.22, 0.45],
];

/**
 * Feu d'artifice. Trois à cinq fusées montent et éclatent ; au choc, la gerbe centrale écrit son chiffre
 * dans le ciel (trophées de poids : « −5 », « 69 kg »…) ou ouvre un grand cœur (17K de Wijden). Le chiffre
 * tient un instant puis s'effrite de gauche à droite pendant que la médaille (ou le portrait) arrive dans
 * RingBurst. Ensuite le bouquet continue dans les couleurs du trophée, le ciel se couvre d'étoiles et une
 * pluie d'or retombe. L'intensité (1 à 4) règle le nombre de fusées, la cadence et les formes : saules d'or
 * dès Légendaire, palmiers, flash et final en rafale pour Mythique.
 */
export class FireworksScene implements Scene {
  readonly hitAt = 1.05;
  readonly textAt: number;
  private readonly rockets: Rocket[] = [];
  private sparks: Particle[] = [];
  private willows: Particle[] = [];
  private comets: Particle[] = [];
  private glitter: Particle[] = [];
  private trail: Particle[] = [];
  private dust: Particle[] = [];
  private flashes: Flash[] = [];
  private hearts: Heart[] = [];
  private readonly letters: Letter[] = [];
  private readonly stars: Twinkle[] = [];
  private readonly batch = new StreakBatch();
  private readonly colors: string[];
  private readonly shapes: Shape[];
  private readonly glitterColors: string[];
  private nextShow: number;
  private finale: number;
  private heartDebt = 0;
  private glitterDebt = 0;

  constructor(
    private readonly kit: Kit,
    private readonly stops: FxColors[],
    private readonly power = 2,
    private readonly mode: FireworksMode = {},
  ) {
    const { cx, cy, s, w, h, k } = kit;
    this.colors = [...stops.map(c => c.color), ...stops.map(c => c.hot)];
    [...this.colors, ...stops.map(c => c.glow), ...WILLOW, '#ffffff'].forEach(c => glowSprite(c, 0.3));
    this.shapes = mode.love
      ? ['peony', 'peony', 'ring', 'heart', 'heart']
      : ['peony', 'peony', 'ring', ...(power >= 2 ? (['double'] as Shape[]) : []), ...(power >= 3 ? (['willow', 'willow'] as Shape[]) : []), ...(power >= 4 ? (['palm', 'palm'] as Shape[]) : [])];
    this.glitterColors = mode.love ? ['#ffd76a', '#fff4c2', '#ffb3d9'] : ['#ffd76a', '#fff4c2', ...stops.map(c => c.hot)];
    if (mode.love) PINKS.forEach(heartSprite);
    // Le portrait ou la médaille arrive pendant que le motif central se défait ; les textes juste après.
    this.textAt = mode.love ? 2.15 : 2.6;

    // Ouverture : des fusées tout autour, puis la gerbe centrale au moment du choc.
    const bottom = h + 20;
    const launch = (x1: number, y1: number, from: number, at: number, shape: Shape, colors: string[], scale = 1) =>
      this.rockets.push({ x0: x1 + rand(-30, 30) * k, y0: bottom, x1, y1, from, at, shape, colors, scale, done: false });
    const stop = (i: number) => stops[i % stops.length];
    const opening: [number, number][] = [
      [-0.32, -0.42],
      [0.34, -0.3],
      [0, -0.62],
      [-0.4, 0.05],
      [0.42, -0.05],
    ];
    const count = mode.love ? 3 : Math.min(5, 1 + power);
    for (let i = 0; i < count; i++) {
      const [ox, oy] = opening[i];
      launch(cx + s * ox, cy + s * oy, 0.05 + i * 0.09, 0.6 + i * 0.1, i === 2 ? 'ring' : 'peony', [stop(i).color, i % 2 ? '#ffffff' : stop(i).hot], i === 2 ? 1 : 1.1);
    }
    if (mode.love) launch(cx, cy, 0.4, this.hitAt, 'heart', PINKS.slice(0, 4), 1.6);
    // Avec un chiffre, la gerbe centrale est un grand anneau qui l'encadre, pour qu'il reste lisible.
    else launch(cx, cy, 0.4, this.hitAt, mode.text ? 'ring' : 'double', [stop(0).color, stop(1).color, '#ffffff'], mode.text ? 1.9 : 1.5);
    this.nextShow = mode.love ? 1.6 : this.hitAt + 0.6;
    // Final en rafale : Légendaire et Mythique.
    this.finale = power >= 3 && !mode.love ? (power >= 4 ? 4 : 4.4) : Infinity;

    // Le chiffre : des points le long de ses traits, qui s'effritent de gauche à droite.
    if (mode.text) {
      const height = Math.min(s * 0.36, (Math.min(w * 0.9, s * 1.05) / Math.max(0.6, textWidth(mode.text))));
      const pts = textPoints(mode.text, cx, cy, height, Math.max(3, 4.2 * k));
      const xs = pts.map(p => p[0]);
      const left = Math.min(...xs);
      const span = Math.max(1, Math.max(...xs) - left);
      for (const [tx, ty] of pts)
        this.letters.push({
          tx,
          ty,
          delay: rand(0, 0.08),
          crumble: this.hitAt + 1.1 + ((tx - left) / span) * 0.45 + rand(0, 0.06),
          color: Math.random() < 0.5 ? stops[0].color : pick(stops).color,
          tw: rand(0, TAU),
          gone: false,
        });
    }

    // Le ciel étoilé : les étoiles s'allument une à une après le choc.
    const n = Math.round(Math.min(70, (w * h) / 9000));
    const starColors = mode.love ? ['#fff4c2', '#ffd76a', '#ffffff', '#ffc2e6'] : ['#fff4c2', '#ffd76a', '#ffffff', ...stops.map(c => c.hot)];
    for (let i = 0; i < n; i++)
      this.stars.push({
        x: rand(0, w),
        y: rand(0, h * 0.92),
        size: rand(8, 22) * k,
        from: this.hitAt + rand(0, 2.2),
        speed: rand(1.5, 3.5),
        phase: rand(0, TAU),
        color: pick(starColors),
      });
  }

  render(t: number, dt: number): void {
    const { ctx, k, w, h, cx, cy } = this.kit;

    // Bouquet continu après le choc : dense pendant quelques secondes, puis une gerbe de temps en temps.
    if (t >= this.nextShow) {
      this.randomRocket(t);
      const [a, b] = this.mode.love ? [0.3, 0.6] : PACE[Math.min(4, this.power)];
      this.nextShow = t + (t < 6.5 ? rand(a, b) : rand(0.9, 1.6));
    }
    if (t >= this.finale) {
      for (let i = 0; i < (this.power >= 4 ? 7 : 4); i++) this.randomRocket(t + i * 0.06);
      this.finale = Infinity;
    }

    ctx.globalCompositeOperation = 'lighter';

    // Flash qui illumine tout l'écran au choc (Légendaire et au-delà).
    const since = t - this.hitAt;
    if (!this.mode.love && this.power >= 3 && since > 0 && since < 0.8) {
      ctx.globalAlpha = (this.power >= 4 ? 0.3 : 0.16) * Math.exp(-since * 6);
      ctx.fillStyle = this.stops[0].glow;
      ctx.fillRect(0, 0, w, h);
    }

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

    // Le chiffre : chaque étincelle file du centre vers sa place, scintille, puis s'effrite en poussière.
    for (const l of this.letters) {
      if (l.gone) continue;
      const u = clamp01((since - l.delay) / 0.55);
      if (u <= 0) continue;
      if (t >= l.crumble) {
        l.gone = true;
        for (let i = 0; i < 2; i++)
          this.dust.push(particle({ x: l.tx, y: l.ty, vx: rand(-22, 22) * k, vy: rand(-30, 12) * k, drag: 1.2, gravity: 70 * k, max: rand(0.8, 1.6), size: rand(4, 8) * k, color: pick([l.color, this.stops[0].hot]) }));
        continue;
      }
      const e = 1 - 2 ** (-10 * u);
      const x = cx + (l.tx - cx) * e;
      const y = cy + (l.ty - cy) * e;
      if (u < 1) {
        const back = 0.12 * (1 - e);
        this.batch.add(l.color, 1, x, y, x - (l.tx - cx) * back, y - (l.ty - cy) * back);
      }
      const tw = 0.8 + 0.2 * Math.sin(l.tw + t * 9);
      // Lueur de sa couleur, assez légère pour que les points voisins ne saturent pas en blanc, et un cœur vif.
      blit(ctx, glowSprite(l.color), x, y, 20 * k * tw, 0.42);
      blit(ctx, glowSprite(l.color, 0.3), x, y, 7 * k, 0.9 * tw);
    }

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
    // Saules et palmiers : ils sèment une traînée qui retombe derrière eux.
    this.willows = stepParticles(this.willows, dt);
    this.comets = stepParticles(this.comets, dt);
    for (const p of this.willows) {
      const a = 1 - p.life / p.max;
      if (Math.random() < 0.45) this.trail.push(particle({ x: p.x, y: p.y, vx: 0, vy: 12 * k, gravity: 30 * k, max: rand(0.5, 0.9), size: 0.04, color: p.color }));
      blit(ctx, glowSprite(p.color, 0.3), p.x, p.y, 7 * k, a);
    }
    for (const p of this.comets) {
      const a = 1 - (p.life / p.max) ** 2;
      for (let i = 0; i < 2; i++) this.trail.push(particle({ x: p.x + rand(-2, 2) * k, y: p.y + rand(-2, 2) * k, vx: rand(-10, 10) * k, vy: rand(-5, 25) * k, gravity: 40 * k, drag: 1.5, max: rand(0.4, 0.8), size: 0.05, color: pick([p.color, '#ffffff']) }));
      blit(ctx, glowSprite(p.color, 0.3), p.x, p.y, 18 * k, a);
    }
    for (const p of this.trail) this.batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    this.batch.flush(ctx, Math.max(1, 1.8 * k));

    // Poussière du chiffre qui s'effrite.
    this.dust = stepParticles(this.dust, dt);
    for (const p of this.dust) {
      const a = Math.sin((Math.PI * p.life) / p.max) * (0.55 + 0.45 * Math.sin(p.tw + p.life * 9));
      blit(ctx, glowSprite(p.color, 0.3), p.x, p.y, p.size * 2, a);
    }

    // Pluie d'or : paillettes qui tombent doucement en tournoyant.
    if (t > this.hitAt) {
      this.glitterDebt += dt * (t < 5 ? 40 : 14);
      while (this.glitterDebt >= 1) {
        this.glitterDebt -= 1;
        this.glitter.push(particle({ x: rand(0, w), y: rand(-20, h * 0.3), vx: rand(-8, 8) * k, vy: rand(20, 55) * k, max: rand(2, 4), size: rand(4, 9) * k, color: pick(this.glitterColors) }));
      }
    }
    this.glitter = stepParticles(this.glitter, dt);
    for (const p of this.glitter) {
      const a = Math.sin((Math.PI * p.life) / p.max) * (0.45 + 0.55 * Math.abs(Math.sin(p.tw + p.life * 5)));
      blit(ctx, starSprite(p.color), p.x + Math.sin(p.tw + p.life * 2) * 8 * k, p.y, p.size * 2.2, a);
    }

    if (!this.mode.love) return;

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
          color: pick(PINKS),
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

  /** Une gerbe au hasard dans le haut de l'écran, dans les formes et les couleurs du trophée. */
  private randomRocket(t: number): void {
    const { w, h, k } = this.kit;
    const x1 = rand(w * 0.12, w * 0.88);
    const y1 = rand(h * 0.08, h * 0.5);
    const shape = pick(this.shapes);
    const colors =
      shape === 'heart' ? [pick(PINKS), '#ffd6ea'] : shape === 'willow' ? WILLOW : [pick(this.colors), pick(this.colors), '#ffffff'];
    this.rockets.push({ x0: x1 + rand(-40, 40) * k, y0: h + 20, x1, y1, from: t, at: t + rand(0.5, 0.75), shape, colors, scale: rand(0.8, 1.2), done: false });
  }

  private explode(r: Rocket): void {
    const { k, s } = this.kit;
    const big = r.x1 === this.kit.cx && r.y1 === this.kit.cy;
    this.flashes.push({ x: r.x1, y: r.y1, size: (big ? 260 : 130) * k * r.scale, color: r.colors[0], life: 0 });
    this.flashes.push({ x: r.x1, y: r.y1, size: (big ? 120 : 60) * k * r.scale, color: '#ffffff', life: 0 });
    // Distance parcourue ≈ vitesse / freinage : on vise un rayon final.
    const R = (big && r.shape === 'heart' ? s * 0.5 : s * 0.3) * r.scale;
    const drag = big && r.shape === 'heart' ? 2.6 : 1.9;
    const add = (vx: number, vy: number, color: string, max: number, gravity: number) =>
      this.sparks.push(particle({ x: r.x1, y: r.y1, vx, vy, drag, gravity, max, size: rand(1.6, 2.6) * k, color }));

    switch (r.shape) {
      case 'heart': {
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
      case 'willow': {
        // Saule : des étincelles d'or qui montent peu et retombent longuement en pleurant.
        for (let i = 0; i < 60; i++) {
          const a = rand(0, TAU);
          const v = R * 1.3 * Math.sqrt(rand(0.3, 1));
          this.willows.push(particle({ x: r.x1, y: r.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.3, gravity: 85 * k, max: rand(2.4, 3.3), size: 1, color: pick(r.colors) }));
        }
        return;
      }
      case 'palm': {
        // Palmier : quelques grosses comètes qui fusent vers le haut et retombent en arc.
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.42 + rand(-0.08, 0.08);
          const v = R * 2.2 * rand(0.9, 1.1);
          this.comets.push(particle({ x: r.x1, y: r.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.4, gravity: 90 * k, max: rand(1.5, 1.9), size: 1, color: r.colors[i % 2] }));
        }
        return;
      }
    }
    const ring = r.shape === 'ring' || r.shape === 'double';
    const n = ring ? 70 : big ? 180 : 140;
    for (let i = 0; i < n; i++) {
      const a = ring ? (i / n) * TAU : rand(0, TAU);
      const v = R * drag * (ring ? rand(0.97, 1.03) : Math.sqrt(rand(0.15, 1)));
      add(Math.cos(a) * v, Math.sin(a) * v, r.colors[i % r.colors.length], rand(1.2, 1.9), 55 * k);
    }
    // Double anneau : un second, plus petit, d'une autre couleur.
    if (r.shape === 'double')
      for (let i = 0; i < 50; i++) {
        const a = (i / 50) * TAU + 0.06;
        const v = R * drag * 0.55;
        add(Math.cos(a) * v, Math.sin(a) * v, r.colors[1 % r.colors.length], rand(1.2, 1.7), 55 * k);
      }
  }
}
