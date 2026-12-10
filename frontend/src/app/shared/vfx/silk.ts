import {
  FxColors, Kit, Particle, TAU, TOP, blit, clamp01, easeInOutCubic, easeOutCubic, glowSprite, mix, particle, rand, rgba,
  starSprite, stepParticles,
} from './core';
import { Scene } from './scene';

/**
 * Soie (objectifs du jour) : une comète incandescente trace l'anneau ; derrière elle, une douzaine de fils
 * torsadés s'enroulent dans la bande, ceux de devant brillent, ceux de derrière s'estompent, et des
 * paillettes s'échappent. Une fois fermé, l'anneau continue de tourner doucement.
 * Ruban (records de pas) : la comète est plus grosse, fait un tour et demi, et traîne un large ruban
 * translucide qui se défait en fils.
 * Plusieurs objectifs atteints d'un coup : un anneau par objectif, chacun dans sa couleur, en décalé.
 */
export class SilkScene implements Scene {
  readonly hitAt: number;
  readonly textAt: number;
  private readonly rings: { r: number; band: number; fx: FxColors; start: number }[];
  private readonly strands: number;
  private readonly draw: number;
  private readonly turns: number;
  private glitter: Particle[] = [];
  private closed = new Set<number>();
  private debt = 0;

  constructor(
    private readonly kit: Kit,
    colors: FxColors[],
    private readonly ribbon = false,
  ) {
    const { s } = kit;
    const n = colors.length;
    const outer = s * (n === 1 ? 0.3 : 0.34);
    const gap = n === 1 ? 0 : Math.min(s * 0.075, (s * 0.2) / (n - 1));
    const band = n === 1 ? s * (ribbon ? 0.13 : 0.11) : gap * 0.9;
    this.rings = colors.map((fx, i) => ({ r: outer - i * gap, band, fx, start: 0.15 + i * 0.12 }));
    this.strands = n === 1 ? (ribbon ? 11 : 9) : Math.max(5, 9 - n);
    this.draw = ribbon ? 1.35 : 0.95;
    this.turns = ribbon ? 1.4 : 1;
    this.hitAt = this.rings[n - 1].start + this.draw / this.turns;
    // Lutins préparés d'avance : aucune image ne saute au premier passage.
    for (const fx of colors) [glowSprite(fx.hot, 0.28), glowSprite(fx.color), starSprite(fx.hot)];
    starSprite('#ffffff');
    this.textAt = this.hitAt - 0.15;
  }

  render(t: number, dt: number): void {
    const { ctx } = this.kit;
    ctx.globalCompositeOperation = 'lighter';
    this.rings.forEach((ring, i) => this.ring(ring, i, t, dt));
    this.ambient(t, dt);
    this.glitter = stepParticles(this.glitter, dt);
    for (const p of this.glitter) {
      const k = p.life / p.max;
      const tw = 0.55 + 0.45 * Math.sin(p.tw + p.life * 11);
      blit(ctx, starSprite(p.color), p.x, p.y, p.size * (0.6 + 0.4 * Math.sin(Math.PI * k)), Math.sin(Math.PI * k) * tw);
    }
  }

  /** Avancement de la tête (en tours) et rotation lente de l'ensemble une fois fermé. */
  private head(ring: { start: number }, t: number): { turns: number; spin: number } {
    const u = clamp01((t - ring.start) / this.draw);
    // La tête part vite et ralentit en fin de tour, comme un geste lancé.
    const p = easeInOutCubic(u) * 0.35 + easeOutCubic(u) * 0.65;
    const after = Math.max(0, t - ring.start - this.draw);
    return { turns: p * this.turns, spin: 0.35 * after + 0.25 * (1 - Math.exp(-after * 2)) };
  }

  private ring(ring: { r: number; band: number; fx: FxColors; start: number }, i: number, t: number, dt: number): void {
    if (t < ring.start) return;
    const { ctx, cx, cy, k } = this.kit;
    const { r, band, fx } = ring;
    const { turns, spin } = this.head(ring, t);
    const headA = TOP + turns * TAU + spin;
    const len = Math.min(TAU, turns * TAU);
    const tailA = headA - len;
    const closedAt = ring.start + this.draw / this.turns;
    const since = t - closedAt;

    if (since >= 0 && !this.closed.has(i)) {
      this.closed.add(i);
      this.burst(ring);
    }
    const flash = since >= 0 ? Math.exp(-since * 4) : 0;

    // Halo de la bande : deux larges traits très légers.
    ctx.lineCap = 'round';
    for (const [w, a] of [
      [band * 2.2, 0.035],
      [band * 1.1, 0.06],
    ] as const) {
      ctx.globalAlpha = a * (1 + flash * 2.5);
      ctx.strokeStyle = fx.glow;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(cx, cy, r, tailA, headA);
      ctx.stroke();
    }

    // Ruban translucide derrière la tête, qui s'effiloche en fils.
    const headFade = this.ribbon ? 1 - clamp01((t - ring.start - this.draw) / 0.5) : 1 - clamp01(since / 0.35);
    if (this.ribbon && headFade > 0) {
      // Une seule bande effilée sous un dégradé conique : opaque à la tête, transparente 2,2 rad plus loin.
      const LEN = Math.min(2.2, headA - tailA);
      if (LEN > 0.05 && 'createConicGradient' in ctx) {
        const g = ctx.createConicGradient(headA - LEN, cx, cy);
        const f = LEN / TAU;
        g.addColorStop(0, rgba(fx.color, 0));
        g.addColorStop(f * 0.85, rgba(fx.color, 0.38 * headFade));
        g.addColorStop(f, rgba(fx.hot, 0.55 * headFade));
        g.addColorStop(Math.min(1, f + 0.002), rgba(fx.color, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.beginPath();
        const STEPS = 28;
        for (let i = 0; i <= STEPS; i++) {
          const u = i / STEPS;
          const a = headA - LEN + u * LEN;
          const w = band * (0.5 + 0.6 * u) * Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2 * (u > 0.82 ? 1 : 0)));
          (i ? ctx.lineTo : ctx.moveTo).call(ctx, cx + (r + w) * Math.cos(a), cy + (r + w) * Math.sin(a));
        }
        for (let i = STEPS; i >= 0; i--) {
          const u = i / STEPS;
          const a = headA - LEN + u * LEN;
          const w = band * (0.5 + 0.6 * u) * Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2 * (u > 0.82 ? 1 : 0)));
          ctx.lineTo(cx + (r - w) * Math.cos(a), cy + (r - w) * Math.sin(a));
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // Fils torsadés : chacun ondule à travers la bande ; devant (cos > 0) vif, derrière estompé.
    const STEP = 0.035;
    const n = this.strands;
    const front = mix(fx.color, fx.hot, 0.35);
    for (let j = 0; j < n; j++) {
      const phase = (j / n) * TAU;
      // Chaque fil a son propre pas d'enroulement et sa propre amplitude : un treillis de longues courbes.
      const wind = 2 + (j % 3) * 0.45 + (j % 2) * 0.2;
      const reach = 0.55 + (0.45 * ((j * 7) % 5)) / 4;
      const back = new Path2D();
      const fore = new Path2D();
      let prevFront: boolean | null = null;
      let px = 0;
      let py = 0;
      for (let a = tailA; a <= headA + 1e-6; a += STEP) {
        const along = headA - a;
        // Près de la tête, les fils s'écartent (le ruban), puis se resserrent dans la bande.
        const spread = 1 + (this.ribbon ? 1.1 : 0.5) * Math.exp(-along * 3) * headFade;
        const w = wind * a + phase + t * 0.7;
        const off = (band / 2) * reach * Math.sin(w) * spread;
        const x = cx + (r + off) * Math.cos(a);
        const y = cy + (r + off) * Math.sin(a);
        const isFront = Math.cos(w) > 0;
        if (prevFront === null) {
          px = x;
          py = y;
          prevFront = isFront;
          continue;
        }
        const path = isFront ? fore : back;
        path.moveTo(px, py);
        path.lineTo(x, y);
        px = x;
        py = y;
        prevFront = isFront;
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = fx.glow;
      ctx.lineWidth = Math.max(1, 3.2 * k);
      ctx.globalAlpha = 0.12;
      ctx.stroke(fore);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = Math.max(0.8, 1.1 * k);
      ctx.globalAlpha = 0.3 + 0.2 * flash;
      ctx.stroke(back);
      ctx.strokeStyle = front;
      ctx.lineWidth = Math.max(1, 1.5 * k);
      ctx.globalAlpha = 0.9;
      ctx.stroke(fore);
    }

    // Comète : tête blanche et traînée qui s'amenuise.
    if (headFade > 0) {
      const size = band * (this.ribbon ? 4.2 : 3.2);
      const core = glowSprite(fx.hot, 0.28);
      const halo = glowSprite(fx.color);
      for (let s = 9; s >= 0; s--) {
        const a = headA - s * 0.045;
        if (a < tailA) continue;
        const f = 1 - s / 10;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        blit(ctx, halo, x, y, size * (0.5 + 0.6 * f), 0.35 * f * headFade);
        blit(ctx, core, x, y, size * 0.55 * f, 0.9 * f * headFade);
      }
      // Paillettes semées dans le sillage.
      const moving = t < ring.start + this.draw;
      if (moving) {
        const count = dt * (this.ribbon ? 190 : 140) + Math.random();
        for (let c = 0; c < Math.floor(count); c++) {
          const a = headA - rand(0, 0.25);
          const rr = r + rand(-band, band);
          const out = rand(-15, 35) * k;
          this.glitter.push(
            particle({
              x: cx + rr * Math.cos(a),
              y: cy + rr * Math.sin(a),
              vx: Math.cos(a) * out - Math.sin(a) * 20 * k,
              vy: Math.sin(a) * out + Math.cos(a) * 20 * k,
              drag: 1.2,
              max: rand(0.8, 2.2),
              size: rand(5, 11) * k,
              color: Math.random() < 0.6 ? '#ffffff' : fx.hot,
            }),
          );
        }
      }
    }
  }

  /** À la fermeture : une poignée de paillettes s'envole de tout l'anneau. */
  private burst(ring: { r: number; band: number; fx: FxColors }): void {
    const { cx, cy, k } = this.kit;
    for (let i = 0; i < 46; i++) {
      const a = rand(0, TAU);
      const rr = ring.r + rand(-ring.band, ring.band);
      const v = rand(20, 90) * k;
      this.glitter.push(
        particle({
          x: cx + rr * Math.cos(a),
          y: cy + rr * Math.sin(a),
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          drag: 1.5,
          max: rand(0.9, 2),
          size: rand(5, 12) * k,
          color: Math.random() < 0.5 ? '#ffffff' : ring.fx.hot,
        }),
      );
    }
  }

  /** Après coup, quelques paillettes continuent de s'échapper de l'anneau. */
  private ambient(t: number, dt: number): void {
    if (t < this.hitAt) return;
    const { cx, cy, k } = this.kit;
    this.debt += dt * 18 * this.rings.length;
    while (this.debt >= 1) {
      this.debt -= 1;
      const ring = this.rings[Math.floor(Math.random() * this.rings.length)];
      const a = rand(0, TAU);
      const rr = ring.r + rand(-ring.band * 1.5, ring.band * 1.5);
      const v = rand(4, 16) * k;
      this.glitter.push(
        particle({
          x: cx + rr * Math.cos(a),
          y: cy + rr * Math.sin(a),
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          max: rand(1, 2.2),
          size: rand(4, 9) * k,
          color: Math.random() < 0.5 ? '#ffffff' : ring.fx.hot,
        }),
      );
    }
  }
}
