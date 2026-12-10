/**
 * Socle des animations de célébration (canvas 2D, plein écran) : lutins pré-rendus, bruit, particules.
 *
 * Fluidité : tout ce qui brille est un lutin (dégradé radial pré-rendu une fois) posé en fusion additive,
 * jamais de shadowBlur ni de filtre ; les étincelles en traînée sont regroupées par couleur et par palier
 * d'opacité, un seul tracé par groupe et par image. Même découpage côté mobile (lib/shared/vfx/).
 */

export const TAU = Math.PI * 2;
export const TOP = -Math.PI / 2;

/** Couleurs d'un effet : trait, halo, et blanc chaud des têtes et des cœurs. */
export interface FxColors {
  color: string;
  glow: string;
  hot: string;
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOutCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;
export const easeInCubic = (x: number) => clamp01(x) ** 3;
export const easeInOutCubic = (x: number) => {
  x = clamp01(x);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};
export const easeInOutSine = (x: number) => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
/** 0 → 1 → 0 sur [a, b]. */
export const bell = (a: number, b: number, x: number) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Ressort amorti : 0 au départ, oscille autour de 0 et s'éteint (rebonds). */
export const spring = (t: number, freq = 12, damp = 6) => (t <= 0 ? 0 : Math.exp(-damp * t) * Math.sin(freq * t));

// ── Couleurs ───────────────────────────────────────────────────────────────

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.round(clamp01(a) * 1000) / 1000})`;
}

export function mix(a: string, b: string, t: number): string {
  const pa = rgb(a);
  const pb = rgb(b);
  const ch = (i: number) => Math.round(pa[i] * (1 - t) + pb[i] * t);
  return `#${((ch(0) << 16) | (ch(1) << 8) | ch(2)).toString(16).padStart(6, '0')}`;
}

/** Couleur d'une palette à la position t (0–1), fondue entre ses arrêts. */
export function paletteAt(stops: FxColors[], t: number): FxColors {
  if (stops.length === 1) return stops[0];
  const pos = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const k = pos - i;
  const a = stops[i];
  const b = stops[i + 1];
  return { color: mix(a.color, b.color, k), glow: mix(a.glow, b.glow, k), hot: mix(a.hot, b.hot, k) };
}

// ── Bruit (simplex 2D/3D) ──────────────────────────────────────────────────

const PERM = new Uint8Array(512);
{
  const p = Array.from({ length: 256 }, (_, i) => i);
  // Graine fixe : les mêmes volutes d'une fois à l'autre, et identiques sur mobile.
  let s = 1337;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];

/** Bruit simplex 3D, de −1 à 1. */
export function noise3(x: number, y: number, z: number): number {
  const F3 = 1 / 3;
  const G = 1 / 6;
  const s = (x + y + z) * F3;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const k = Math.floor(z + s);
  const t = (i + j + k) * G;
  const x0 = x - i + t;
  const y0 = y - j + t;
  const z0 = z - k + t;
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 1, 0];
    else if (x0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 0, 1];
    else [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 1, 0, 1];
  } else if (y0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 0, 1, 1];
  else if (x0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 0, 1, 1];
  else [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 1, 1, 0];
  const corners = [
    [x0, y0, z0, 0, 0, 0],
    [x0 - i1 + G, y0 - j1 + G, z0 - k1 + G, i1, j1, k1],
    [x0 - i2 + 2 * G, y0 - j2 + 2 * G, z0 - k2 + 2 * G, i2, j2, k2],
    [x0 - 1 + 3 * G, y0 - 1 + 3 * G, z0 - 1 + 3 * G, 1, 1, 1],
  ];
  const ii = i & 255;
  const jj = j & 255;
  const kk = k & 255;
  let n = 0;
  for (const [cx, cy, cz, di, dj, dk] of corners) {
    let tt = 0.6 - cx * cx - cy * cy - cz * cz;
    if (tt < 0) continue;
    const g = (PERM[ii + di + PERM[jj + dj + PERM[kk + dk]]] % 12) * 3;
    tt *= tt;
    n += tt * tt * (G3[g] * cx + G3[g + 1] * cy + G3[g + 2] * cz);
  }
  return 32 * n;
}

/** Bruit fractal (3 octaves), de −1 à 1 environ. */
export function fbm3(x: number, y: number, z: number): number {
  return noise3(x, y, z) * 0.57 + noise3(x * 2.03, y * 2.03, z * 1.7) * 0.29 + noise3(x * 4.1, y * 4.1, z * 2.3) * 0.14;
}

// ── Lutins pré-rendus ──────────────────────────────────────────────────────

const spriteCache = new Map<string, HTMLCanvasElement>();
const SPRITE = 64;

function makeCanvas(w: number, h = w): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Halo doux : dégradé radial de la couleur vers le transparent (cœur blanc si core). */
export function glowSprite(color: string, core = 0): HTMLCanvasElement {
  const key = `g${color}${core}`;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(SPRITE);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  if (core > 0) {
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(core, rgba(color, 0.9));
  } else g.addColorStop(0, rgba(color, 1));
  g.addColorStop(Math.max(core, 0.35), rgba(color, 0.42));
  g.addColorStop(0.7, rgba(color, 0.1));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SPRITE, SPRITE);
  spriteCache.set(key, c);
  return c;
}

/** Paillette : étoile à quatre branches effilées sur un petit halo. */
export function starSprite(color: string): HTMLCanvasElement {
  const key = `s${color}`;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(SPRITE);
  const ctx = c.getContext('2d')!;
  const m = SPRITE / 2;
  const halo = ctx.createRadialGradient(m, m, 0, m, m, m * 0.45);
  halo.addColorStop(0, rgba(color, 0.7));
  halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, SPRITE, SPRITE);
  ctx.fillStyle = mix(color, '#ffffff', 0.6);
  const s = m * 0.95;
  const n = s * 0.12;
  ctx.beginPath();
  ctx.moveTo(m, m - s);
  ctx.quadraticCurveTo(m + n, m - n, m + s, m);
  ctx.quadraticCurveTo(m + n, m + n, m, m + s);
  ctx.quadraticCurveTo(m - n, m + n, m - s, m);
  ctx.quadraticCurveTo(m - n, m - n, m, m - s);
  ctx.fill();
  spriteCache.set(key, c);
  return c;
}

/**
 * Volute de fumée : une mèche allongée (2 × 1) striée de filaments (bruit en « crêtes », étiré dans le
 * sens de la longueur), fondue sur les bords. Posée dans le sens de l'anneau, elle donne de la fumée qui
 * file et s'enroule plutôt que des boules de coton. La texture blanche est calculée une fois par variante,
 * puis teintée par composition (peu coûteux).
 */
export function puffSprite(color: string, variant: number): HTMLCanvasElement {
  const key = `p${color}${variant}`;
  let c = spriteCache.get(key);
  if (c) return c;
  const base = puffBase(variant);
  c = makeCanvas(base.width, base.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(base, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  spriteCache.set(key, c);
  return c;
}

export const PUFF_VARIANTS = 4;

function puffBase(variant: number): HTMLCanvasElement {
  const key = `pb${variant}`;
  let c = spriteCache.get(key);
  if (c) return c;
  const W = 128;
  const H = 64;
  c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x - W / 2) / (W / 2);
      const v = (y - H / 2) / (H / 2);
      const fall = (1 - u * u) ** 1.5 * Math.max(0, 1 - v * v) ** 2;
      if (fall <= 0) continue;
      // Filaments : peu de variation le long de la mèche, beaucoup en travers, et une légère torsion.
      const n = 1 - Math.abs(fbm3(u * 1.2 + variant * 7.3, v * 2.1 + u * 0.7, variant * 3.1));
      const a = clamp01((n - 0.5) * 1.7 + 0.28) * fall;
      const o = (y * W + x) * 4;
      img.data[o] = 255;
      img.data[o + 1] = 255;
      img.data[o + 2] = 255;
      img.data[o + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  spriteCache.set(key, c);
  return c;
}

/** Rayon de lumière : trait long et fin, fondu aux deux bouts (rayons crépusculaires). */
export function raySprite(color: string): HTMLCanvasElement {
  const key = `r${color}`;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(128, 16);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.15, rgba(color, 0.9));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  const v = ctx.createLinearGradient(0, 0, 0, 16);
  ctx.fillRect(0, 0, 128, 16);
  ctx.globalCompositeOperation = 'destination-in';
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.5, 'rgba(0,0,0,1)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 128, 16);
  spriteCache.set(key, c);
  return c;
}

// ── Dessin ─────────────────────────────────────────────────────────────────

/** Contexte commun aux scènes : le canvas plein écran, le centre de la scène et son échelle. */
export interface Kit {
  ctx: CanvasRenderingContext2D;
  /** Taille de l'écran (px CSS). */
  w: number;
  h: number;
  /** Centre de la scène et taille de référence (le carré où loge la forme). */
  cx: number;
  cy: number;
  s: number;
  /** Échelle des vitesses et tailles (1 pour une scène de 400 px). */
  k: number;
  /** Densité de pixels du canvas (transformation de base). */
  dpr: number;
}

/** Pose un lutin centré, en fusion additive, à l'opacité donnée. */
export function blit(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, size: number, alpha: number): void {
  if (alpha <= 0.003 || size <= 0.2) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
}

/**
 * Étincelles en traînée, regroupées par couleur et par palier d'opacité : un seul tracé par groupe.
 * add() empile, flush() dessine tout.
 */
export class StreakBatch {
  private readonly groups = new Map<string, number[][]>();

  add(color: string, alpha: number, x1: number, y1: number, x2: number, y2: number): void {
    if (alpha <= 0.02) return;
    const level = Math.min(4, Math.ceil(alpha * 4));
    let g = this.groups.get(color);
    if (!g) this.groups.set(color, (g = [[], [], [], [], []]));
    g[level].push(x1, y1, x2, y2);
  }

  flush(ctx: CanvasRenderingContext2D, width: number): void {
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    for (const [color, levels] of this.groups) {
      ctx.strokeStyle = color;
      for (let l = 1; l <= 4; l++) {
        const pts = levels[l];
        if (!pts.length) continue;
        ctx.globalAlpha = l / 4;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 4) {
          ctx.moveTo(pts[i], pts[i + 1]);
          ctx.lineTo(pts[i + 2], pts[i + 3]);
        }
        ctx.stroke();
        pts.length = 0;
      }
    }
  }
}

/** Particule générique : position, vitesse, durée de vie, taille, couleur, et quelques réglages. */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  /** Freinage (par seconde). */
  drag: number;
  /** Pesanteur (px/s²). */
  gravity: number;
  /** Phase de scintillement. */
  tw: number;
}

export function particle(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'max' | 'size' | 'color'>): Particle {
  return { vx: 0, vy: 0, life: 0, drag: 0, gravity: 0, tw: Math.random() * TAU, ...p };
}

/** Avance les particules et retire celles qui ont vécu. */
export function stepParticles(list: Particle[], dt: number): Particle[] {
  const alive: Particle[] = [];
  for (const p of list) {
    p.life += dt;
    if (p.life >= p.max) continue;
    if (p.drag) {
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    alive.push(p);
  }
  return alive;
}
