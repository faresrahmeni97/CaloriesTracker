/**
 * Police tracée au feu d'artifice : chiffres, signe moins, virgule et « kg », dessinés en traits dans une case
 * de hauteur 1 (y vers le bas, 0 = haut des chiffres). Les gerbes « écrivent » en semant des étincelles le
 * long de ces traits. Même police côté mobile (lib/shared/vfx/glyphs.dart).
 */

type Pt = [number, number];

interface Glyph {
  w: number;
  strokes: Pt[][];
}

/** Arc d'ellipse de a0 à a1 (radians, sens horaire à l'écran), en petits segments. */
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): Pt[] {
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * 12));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}

/** Courbe de Bézier quadratique. */
function quad(a: Pt, c: Pt, b: Pt): Pt[] {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]] as Pt;
  });
}

const D = Math.PI / 180;

const GLYPHS: Record<string, Glyph> = {
  '0': { w: 0.6, strokes: [arc(0.3, 0.5, 0.27, 0.47, 0, 360 * D)] },
  '1': { w: 0.42, strokes: [[[0.06, 0.2], [0.3, 0.03], [0.3, 0.97]]] },
  '2': { w: 0.6, strokes: [[...arc(0.3, 0.27, 0.25, 0.24, -165 * D, 25 * D), [0.04, 0.97], [0.58, 0.97]]] },
  '3': { w: 0.6, strokes: [[...arc(0.3, 0.26, 0.23, 0.23, -160 * D, 90 * D), ...arc(0.3, 0.73, 0.26, 0.25, -90 * D, 160 * D)]] },
  '4': { w: 0.62, strokes: [[[0.44, 0.97], [0.44, 0.03], [0.03, 0.68], [0.6, 0.68]]] },
  '5': { w: 0.6, strokes: [[[0.54, 0.03], [0.12, 0.03], [0.08, 0.46], ...arc(0.3, 0.69, 0.27, 0.28, -128 * D, 150 * D)]] },
  '6': { w: 0.6, strokes: [[...quad([0.5, 0.05], [0.06, 0.08], [0.04, 0.66]), ...arc(0.3, 0.69, 0.26, 0.28, 180 * D, 540 * D)]] },
  '7': { w: 0.6, strokes: [[[0.03, 0.03], [0.57, 0.03], [0.2, 0.97]]] },
  '8': { w: 0.6, strokes: [arc(0.3, 0.26, 0.22, 0.23, 90 * D, 450 * D), arc(0.3, 0.73, 0.26, 0.25, -90 * D, 270 * D)] },
  '9': { w: 0.6, strokes: [[...arc(0.3, 0.31, 0.26, 0.28, 0, 360 * D), ...quad([0.56, 0.34], [0.54, 0.92], [0.1, 0.95])]] },
  '−': { w: 0.56, strokes: [[[0.06, 0.55], [0.5, 0.55]]] },
  '-': { w: 0.56, strokes: [[[0.06, 0.55], [0.5, 0.55]]] },
  ',': { w: 0.22, strokes: [[[0.12, 0.86], [0.12, 0.95], [0.05, 1.06]]] },
  '.': { w: 0.22, strokes: [[[0.11, 0.91], [0.11, 0.97]]] },
  k: { w: 0.52, strokes: [[[0.06, 0.0], [0.06, 0.97]], [[0.48, 0.42], [0.06, 0.74]], [[0.2, 0.64], [0.5, 0.97]]] },
  g: { w: 0.56, strokes: [arc(0.26, 0.6, 0.22, 0.22, 0, 360 * D), [[0.48, 0.38], [0.48, 0.98], ...quad([0.48, 0.98], [0.48, 1.24], [0.08, 1.16])]] },
  ' ': { w: 0.26, strokes: [] },
};

/** Espace entre deux caractères, en hauteurs de chiffre. */
const GAP = 0.13;

/** Largeur du texte pour une hauteur de 1. */
export function textWidth(text: string): number {
  const chars = [...text].filter(c => GLYPHS[c]);
  return chars.reduce((w, c) => w + GLYPHS[c].w, 0) + GAP * Math.max(0, chars.length - 1);
}

/**
 * Points régulièrement espacés (tous les `step` px) le long des traits du texte, centré en (cx, cy)
 * et haut de `height` px.
 */
export function textPoints(text: string, cx: number, cy: number, height: number, step: number): Pt[] {
  const width = textWidth(text) * height;
  let x0 = cx - width / 2;
  const y0 = cy - height / 2;
  const out: Pt[] = [];
  for (const c of text) {
    const g = GLYPHS[c];
    if (!g) continue;
    for (const stroke of g.strokes) {
      const pts = stroke.map(([x, y]) => [x0 + x * height, y0 + y * height] as Pt);
      out.push(pts[0]);
      let carry = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const d = Math.hypot(bx - ax, by - ay);
        let at = step - carry;
        while (at <= d) {
          out.push([ax + ((bx - ax) * at) / d, ay + ((by - ay) * at) / d]);
          at += step;
        }
        carry = d - (at - step);
      }
    }
    x0 += (g.w + GAP) * height;
  }
  return out;
}
