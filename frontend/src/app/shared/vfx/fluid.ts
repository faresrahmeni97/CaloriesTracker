/**
 * Petit simulateur de fluide (méthode « stable fluids » de Jos Stam) pour la fumée : une grille de vitesses,
 * advection semi-lagrangienne, projection (le fluide ne se comprime pas, d'où les volutes), et un
 * renforcement de la vorticité qui entretient les petits tourbillons que la grille gommerait.
 * La densité vit sur une grille deux fois plus fine que les vitesses : les filaments restent nets.
 * Unités : cellules de la grille des vitesses, secondes. Même algorithme côté mobile (vfx/fluid.dart).
 *
 * Fluidité : on ne calcule que dans une couronne (region) où la fumée peut aller ; ailleurs tout reste à zéro.
 * La pression repart de celle de l'image précédente : quelques itérations suffisent.
 */
export class Fluid {
  /** Densité, sur la grille fine (m × m). */
  d: Float32Array;
  private d0: Float32Array;
  private u: Float32Array;
  private v: Float32Array;
  private u0: Float32Array;
  private v0: Float32Array;
  private readonly p: Float32Array;
  private readonly div: Float32Array;
  private readonly w: Float32Array;
  /** Cellules calculées (grille des vitesses, puis grille de densité). */
  private cells: Int32Array;
  /** Pixels de densité calculés (aussi lus par le rendu). */
  dense: Int32Array;

  constructor(
    /** Côté de la grille des vitesses. */
    readonly n: number,
    /** Côté de la grille de densité (multiple de n). */
    readonly m: number,
  ) {
    const nn = n * n;
    this.u = new Float32Array(nn);
    this.v = new Float32Array(nn);
    this.u0 = new Float32Array(nn);
    this.v0 = new Float32Array(nn);
    this.p = new Float32Array(nn);
    this.div = new Float32Array(nn);
    this.w = new Float32Array(nn);
    this.d = new Float32Array(m * m);
    this.d0 = new Float32Array(m * m);
    this.cells = ring(n, n / 2, n / 2, 0, n / 2 - 2);
    this.dense = ring(m, m / 2, m / 2, 0, m / 2 - 2);
  }

  /** Limite les calculs à une couronne (rayons en cellules de la grille des vitesses, autour du centre). */
  region(inner: number, outer: number): void {
    const { n, m } = this;
    const s = m / n;
    outer = Math.min(outer, n / 2 - 3);
    this.cells = ring(n, n / 2, n / 2, Math.max(0, inner), outer);
    this.dense = ring(m, m / 2, m / 2, Math.max(0, inner * s), outer * s);
  }

  /** Pousse le fluide autour de (x, y) (cellules) : impulsion gaussienne de rayon r. */
  push(x: number, y: number, r: number, fx: number, fy: number): void {
    const { n } = this;
    const r2 = r * r;
    const x0 = Math.max(1, Math.floor(x - 2 * r));
    const x1 = Math.min(n - 2, Math.ceil(x + 2 * r));
    const y0 = Math.max(1, Math.floor(y - 2 * r));
    const y1 = Math.min(n - 2, Math.ceil(y + 2 * r));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const g = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / r2);
        if (g < 0.01) continue;
        this.u[j * n + i] += fx * g;
        this.v[j * n + i] += fy * g;
      }
    }
  }

  /** Dépose de la fumée autour de (x, y) (en cellules de la grille des vitesses). */
  inject(x: number, y: number, r: number, amount: number): void {
    const { m } = this;
    const s = m / this.n;
    const cx = x * s;
    const cy = y * s;
    const rr = r * s;
    const r2 = rr * rr;
    const x0 = Math.max(1, Math.floor(cx - 2 * rr));
    const x1 = Math.min(m - 2, Math.ceil(cx + 2 * rr));
    const y0 = Math.max(1, Math.floor(cy - 2 * rr));
    const y1 = Math.min(m - 2, Math.ceil(cy + 2 * rr));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const g = Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / r2);
        if (g < 0.01) continue;
        const k = j * m + i;
        this.d[k] = Math.min(3, this.d[k] + amount * g);
      }
    }
  }

  /** Avance d'un pas : tourbillons, advection des vitesses, incompressibilité, advection de la fumée. */
  step(dt: number, vorticity: number, damping: number, fade: number): void {
    this.confine(dt, vorticity);
    // Advection des vitesses par elles-mêmes.
    this.u0.set(this.u);
    this.v0.set(this.v);
    this.advectVelocity(dt);
    this.project(8);
    const keep = Math.exp(-damping * dt);
    for (let k = 0; k < this.u.length; k++) {
      this.u[k] *= keep;
      this.v[k] *= keep;
    }
    this.advectDensity(dt, Math.exp(-fade * dt));
  }

  /** Renforce la vorticité : chaque tourbillon est relancé dans son propre sens. */
  private confine(dt: number, eps: number): void {
    const { n, u, v, w, cells } = this;
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c];
      w[k] = (v[k + 1] - v[k - 1] - (u[k + n] - u[k - n])) * 0.5;
    }
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c];
      const gx = (Math.abs(w[k + 1]) - Math.abs(w[k - 1])) * 0.5;
      const gy = (Math.abs(w[k + n]) - Math.abs(w[k - n])) * 0.5;
      const len = Math.hypot(gx, gy) + 1e-5;
      u[k] += eps * dt * (gy / len) * w[k];
      v[k] -= eps * dt * (gx / len) * w[k];
    }
  }

  private advectVelocity(dt: number): void {
    const { n, u, v, u0, v0, cells } = this;
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c];
      const x = (k % n) - dt * u0[k];
      const y = ((k / n) | 0) - dt * v0[k];
      u[k] = sample(u0, n, x, y);
      v[k] = sample(v0, n, x, y);
    }
  }

  /** Retire la part compressible des vitesses (Jacobi sur la pression). */
  private project(iterations: number): void {
    const { n, u, v, p, div, cells } = this;
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c];
      div[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + n] - v[k - n]);
    }
    // La pression de l'image précédente sert de point de départ : elle change peu d'une image à l'autre.
    for (let it = 0; it < iterations; it++) {
      for (let c = 0; c < cells.length; c++) {
        const k = cells[c];
        p[k] = (div[k] + p[k - 1] + p[k + 1] + p[k - n] + p[k + n]) * 0.25;
      }
    }
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c];
      u[k] -= 0.5 * (p[k + 1] - p[k - 1]);
      v[k] -= 0.5 * (p[k + n] - p[k - n]);
    }
  }

  private advectDensity(dt: number, keep: number): void {
    const { m, n } = this;
    const s = n / m;
    const src = this.d;
    const dst = this.d0;
    const dense = this.dense;
    for (let c = 0; c < dense.length; c++) {
      const k = dense[c];
      const i = k % m;
      const j = (k / m) | 0;
      // Vitesse lue sur la grille grossière, au centre de la cellule fine.
      const gx = (i + 0.5) * s - 0.5;
      const gy = (j + 0.5) * s - 0.5;
      const x = i - (dt * sample(this.u, n, gx, gy)) / s;
      const y = j - (dt * sample(this.v, n, gx, gy)) / s;
      dst[k] = sample(src, m, x, y) * keep;
    }
    this.d0 = src;
    this.d = dst;
  }
}

/** Lecture bilinéaire d'un champ n × n, bornée aux bords. */
function sample(f: Float32Array, n: number, x: number, y: number): number {
  x = Math.min(n - 1.001, Math.max(0, x));
  y = Math.min(n - 1.001, Math.max(0, y));
  const i = x | 0;
  const j = y | 0;
  const a = x - i;
  const b = y - j;
  const k = j * n + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + n] * (1 - a) + f[k + n + 1] * a) * b;
}

/** Indices des cellules d'une grille n × n comprises dans la couronne [inner, outer] autour de (cx, cy). */
function ring(n: number, cx: number, cy: number, inner: number, outer: number): Int32Array {
  const out: number[] = [];
  for (let j = 2; j < n - 2; j++) {
    for (let i = 2; i < n - 2; i++) {
      const r = Math.hypot(i + 0.5 - cx, j + 0.5 - cy);
      if (r >= inner && r <= outer) out.push(j * n + i);
    }
  }
  return Int32Array.from(out);
}
