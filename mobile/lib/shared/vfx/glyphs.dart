import 'dart:math' as math;

/// Police tracée au feu d'artifice : chiffres, signe moins, virgule et « kg », dessinés en traits dans une case
/// de hauteur 1 (y vers le bas, 0 = haut des chiffres). Les gerbes « écrivent » en semant des étincelles le
/// long de ces traits. Même police que le web (shared/vfx/glyphs.ts).

typedef _Pt = (double, double);

class _Glyph {
  const _Glyph(this.w, this.strokes);
  final double w;
  final List<List<_Pt>> strokes;
}

/// Arc d'ellipse de a0 à a1 (radians, sens horaire à l'écran), en petits segments.
List<_Pt> _arc(double cx, double cy, double rx, double ry, double a0, double a1) {
  final n = math.max(8, ((a1 - a0).abs() * 12).ceil());
  return [
    for (var i = 0; i <= n; i++) (cx + rx * math.cos(a0 + (a1 - a0) * i / n), cy + ry * math.sin(a0 + (a1 - a0) * i / n)),
  ];
}

/// Courbe de Bézier quadratique.
List<_Pt> _quad(_Pt a, _Pt c, _Pt b) => [
      for (var i = 0; i <= 16; i++)
        (
          (1 - i / 16) * (1 - i / 16) * a.$1 + 2 * (1 - i / 16) * (i / 16) * c.$1 + (i / 16) * (i / 16) * b.$1,
          (1 - i / 16) * (1 - i / 16) * a.$2 + 2 * (1 - i / 16) * (i / 16) * c.$2 + (i / 16) * (i / 16) * b.$2,
        ),
    ];

const _d = math.pi / 180;

final Map<String, _Glyph> _glyphs = {
  '0': _Glyph(0.6, [_arc(0.3, 0.5, 0.27, 0.47, 0, 360 * _d)]),
  '1': const _Glyph(0.42, [
    [(0.06, 0.2), (0.3, 0.03), (0.3, 0.97)],
  ]),
  '2': _Glyph(0.6, [
    [..._arc(0.3, 0.27, 0.25, 0.24, -165 * _d, 25 * _d), (0.04, 0.97), (0.58, 0.97)],
  ]),
  '3': _Glyph(0.6, [
    [..._arc(0.3, 0.26, 0.23, 0.23, -160 * _d, 90 * _d), ..._arc(0.3, 0.73, 0.26, 0.25, -90 * _d, 160 * _d)],
  ]),
  '4': const _Glyph(0.62, [
    [(0.44, 0.97), (0.44, 0.03), (0.03, 0.68), (0.6, 0.68)],
  ]),
  '5': _Glyph(0.6, [
    [(0.54, 0.03), (0.12, 0.03), (0.08, 0.46), ..._arc(0.3, 0.69, 0.27, 0.28, -128 * _d, 150 * _d)],
  ]),
  '6': _Glyph(0.6, [
    [..._quad((0.5, 0.05), (0.06, 0.08), (0.04, 0.66)), ..._arc(0.3, 0.69, 0.26, 0.28, 180 * _d, 540 * _d)],
  ]),
  '7': const _Glyph(0.6, [
    [(0.03, 0.03), (0.57, 0.03), (0.2, 0.97)],
  ]),
  '8': _Glyph(0.6, [_arc(0.3, 0.26, 0.22, 0.23, 90 * _d, 450 * _d), _arc(0.3, 0.73, 0.26, 0.25, -90 * _d, 270 * _d)]),
  '9': _Glyph(0.6, [
    [..._arc(0.3, 0.31, 0.26, 0.28, 0, 360 * _d), ..._quad((0.56, 0.34), (0.54, 0.92), (0.1, 0.95))],
  ]),
  '−': const _Glyph(0.56, [
    [(0.06, 0.55), (0.5, 0.55)],
  ]),
  '-': const _Glyph(0.56, [
    [(0.06, 0.55), (0.5, 0.55)],
  ]),
  ',': const _Glyph(0.22, [
    [(0.12, 0.86), (0.12, 0.95), (0.05, 1.06)],
  ]),
  '.': const _Glyph(0.22, [
    [(0.11, 0.91), (0.11, 0.97)],
  ]),
  'k': const _Glyph(0.52, [
    [(0.06, 0.0), (0.06, 0.97)],
    [(0.48, 0.42), (0.06, 0.74)],
    [(0.2, 0.64), (0.5, 0.97)],
  ]),
  'g': _Glyph(0.56, [
    _arc(0.26, 0.6, 0.22, 0.22, 0, 360 * _d),
    [(0.48, 0.38), (0.48, 0.98), ..._quad((0.48, 0.98), (0.48, 1.24), (0.08, 1.16))],
  ]),
  ' ': const _Glyph(0.26, []),
};

/// Espace entre deux caractères, en hauteurs de chiffre.
const _gap = 0.13;

/// Largeur du texte pour une hauteur de 1.
double textWidth(String text) {
  final chars = text.split('').where(_glyphs.containsKey).toList();
  return chars.fold(0.0, (w, c) => w + _glyphs[c]!.w) + _gap * math.max(0, chars.length - 1);
}

/// Points régulièrement espacés (tous les [step] px) le long des traits du texte, centré en (cx, cy)
/// et haut de [height] px.
List<(double, double)> textPoints(String text, double cx, double cy, double height, double step) {
  final width = textWidth(text) * height;
  var x0 = cx - width / 2;
  final y0 = cy - height / 2;
  final out = <(double, double)>[];
  for (final c in text.split('')) {
    final g = _glyphs[c];
    if (g == null) continue;
    for (final stroke in g.strokes) {
      final pts = [for (final (x, y) in stroke) (x0 + x * height, y0 + y * height)];
      out.add(pts.first);
      var carry = 0.0;
      for (var i = 1; i < pts.length; i++) {
        final (ax, ay) = pts[i - 1];
        final (bx, by) = pts[i];
        final d = math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
        var at = step - carry;
        while (at <= d) {
          out.add((ax + (bx - ax) * at / d, ay + (by - ay) * at / d));
          at += step;
        }
        carry = d - (at - step);
      }
    }
    x0 += (g.w + _gap) * height;
  }
  return out;
}
