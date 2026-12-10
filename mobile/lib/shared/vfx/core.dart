import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

/// Socle des animations de célébration (plein écran) : lutins pré-rendus, bruit, particules.
///
/// Fluidité : tout ce qui brille est un lutin (dégradé radial pré-rendu une fois) posé en fusion additive,
/// jamais de flou à la volée ; les étincelles en traînée sont regroupées par couleur et par palier
/// d'opacité, un seul drawRawPoints par groupe et par image. Même découpage que le web (shared/vfx/).

const tau = math.pi * 2;
const top = -math.pi / 2;

/// Couleurs d'un effet : trait, halo, et blanc chaud des têtes et des cœurs.
class FxColors {
  const FxColors(this.color, this.glow, this.hot);
  final Color color, glow, hot;
}

final _rng = math.Random();

double clamp01(double v) => v < 0 ? 0 : (v > 1 ? 1 : v);
double easeOutCubic(double x) => 1 - math.pow(1 - clamp01(x), 3).toDouble();
double easeInCubic(double x) => math.pow(clamp01(x), 3).toDouble();
double easeInOutCubic(double x) {
  x = clamp01(x);
  return x < 0.5 ? 4 * x * x * x : 1 - math.pow(-2 * x + 2, 3) / 2;
}

double smoothstep(double a, double b, double x) {
  final t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

double rand(double a, double b) => a + _rng.nextDouble() * (b - a);
double chance() => _rng.nextDouble();
T pick<T>(List<T> list) => list[_rng.nextInt(list.length)];

/// Ressort amorti : 0 au départ, oscille autour de 0 et s'éteint (rebonds).
double spring(double t, [double freq = 12, double damp = 6]) => t <= 0 ? 0 : math.exp(-damp * t) * math.sin(freq * t);

Color withAlpha(Color c, double a) => c.withValues(alpha: clamp01(a));

/// Couleur d'une palette à la position t (0–1), fondue entre ses arrêts.
FxColors paletteAt(List<FxColors> stops, double t) {
  if (stops.length == 1) return stops.first;
  final pos = clamp01(t) * (stops.length - 1);
  final i = math.min(stops.length - 2, pos.floor());
  final k = pos - i;
  final a = stops[i], b = stops[i + 1];
  return FxColors(Color.lerp(a.color, b.color, k)!, Color.lerp(a.glow, b.glow, k)!, Color.lerp(a.hot, b.hot, k)!);
}

// ── Bruit (simplex 3D) ─────────────────────────────────────────────────────

final Uint8List _perm = () {
  final p = List<int>.generate(256, (i) => i);
  // Graine fixe : les mêmes volutes d'une fois à l'autre, et identiques sur le web.
  var s = 1337;
  for (var i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    final j = s % (i + 1);
    final t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  return Uint8List.fromList([for (var i = 0; i < 512; i++) p[i & 255]]);
}();

const _g3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];

/// Bruit simplex 3D, de −1 à 1.
double noise3(double x, double y, double z) {
  const f3 = 1 / 3, g = 1 / 6;
  final s = (x + y + z) * f3;
  final i = (x + s).floor(), j = (y + s).floor(), k = (z + s).floor();
  final t = (i + j + k) * g;
  final x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
  int i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) {
      i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0;
    } else if (x0 >= z0) {
      i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1;
    } else {
      i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1;
    }
  } else if (y0 < z0) {
    i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1;
  } else if (x0 < z0) {
    i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1;
  } else {
    i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0;
  }
  final corners = [
    [x0, y0, z0, 0, 0, 0],
    [x0 - i1 + g, y0 - j1 + g, z0 - k1 + g, i1, j1, k1],
    [x0 - i2 + 2 * g, y0 - j2 + 2 * g, z0 - k2 + 2 * g, i2, j2, k2],
    [x0 - 1 + 3 * g, y0 - 1 + 3 * g, z0 - 1 + 3 * g, 1, 1, 1],
  ];
  final ii = i & 255, jj = j & 255, kk = k & 255;
  var n = 0.0;
  for (final c in corners) {
    final cx = c[0].toDouble(), cy = c[1].toDouble(), cz = c[2].toDouble();
    var tt = 0.6 - cx * cx - cy * cy - cz * cz;
    if (tt < 0) continue;
    final gi = (_perm[ii + c[3].toInt() + _perm[jj + c[4].toInt() + _perm[kk + c[5].toInt()]]] % 12) * 3;
    tt *= tt;
    n += tt * tt * (_g3[gi] * cx + _g3[gi + 1] * cy + _g3[gi + 2] * cz);
  }
  return 32 * n;
}

/// Bruit fractal (3 octaves), de −1 à 1 environ.
double fbm3(double x, double y, double z) =>
    noise3(x, y, z) * 0.57 + noise3(x * 2.03, y * 2.03, z * 1.7) * 0.29 + noise3(x * 4.1, y * 4.1, z * 2.3) * 0.14;

// ── Lutins pré-rendus ──────────────────────────────────────────────────────

final _cache = <String, ui.Image>{};
const _sprite = 64.0;

ui.Image _record(double w, double h, void Function(Canvas) draw) {
  final rec = ui.PictureRecorder();
  draw(Canvas(rec));
  final pic = rec.endRecording();
  final img = pic.toImageSync(w.round(), h.round());
  pic.dispose();
  return img;
}

/// Halo doux : dégradé radial de la couleur vers le transparent (cœur blanc si core).
ui.Image glowSprite(Color color, [double core = 0]) => _cache.putIfAbsent('g${color.toARGB32()}$core', () {
      const m = _sprite / 2;
      final colors = <Color>[];
      final stops = <double>[];
      if (core > 0) {
        colors.addAll([Colors.white, withAlpha(color, 0.9)]);
        stops.addAll([0, core]);
      } else {
        colors.add(color);
        stops.add(0);
      }
      colors.addAll([withAlpha(color, 0.42), withAlpha(color, 0.1), withAlpha(color, 0)]);
      stops.addAll([math.max(core, 0.35), 0.7, 1]);
      return _record(_sprite, _sprite, (c) {
        c.drawRect(
          const Rect.fromLTWH(0, 0, _sprite, _sprite),
          Paint()..shader = ui.Gradient.radial(const Offset(m, m), m, colors, stops),
        );
      });
    });

/// Paillette : étoile à quatre branches effilées sur un petit halo.
ui.Image starSprite(Color color) => _cache.putIfAbsent('s${color.toARGB32()}', () {
      const m = _sprite / 2;
      return _record(_sprite, _sprite, (c) {
        c.drawRect(
          const Rect.fromLTWH(0, 0, _sprite, _sprite),
          Paint()..shader = ui.Gradient.radial(const Offset(m, m), m * 0.45, [withAlpha(color, 0.7), withAlpha(color, 0)]),
        );
        const s = m * 0.95, n = s * 0.12;
        final path = Path()
          ..moveTo(m, m - s)
          ..quadraticBezierTo(m + n, m - n, m + s, m)
          ..quadraticBezierTo(m + n, m + n, m, m + s)
          ..quadraticBezierTo(m - n, m + n, m - s, m)
          ..quadraticBezierTo(m - n, m - n, m, m - s);
        c.drawPath(path, Paint()..color = Color.lerp(color, Colors.white, 0.6)!);
      });
    });

const puffVariants = 4;

/// Volute de fumée : une mèche allongée (2 × 1) striée de filaments, fondue sur les bords, en blanc ;
/// la teinte est appliquée au dessin (drawAtlas, mode modulate).
ui.Image puffSprite(int variant) => _cache.putIfAbsent('p$variant', () {
      const w = 64, h = 32;
      return _record(w.toDouble(), h.toDouble(), (c) {
        final paint = Paint();
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            final u = (x - w / 2) / (w / 2), v = (y - h / 2) / (h / 2);
            final fall = math.pow(1 - u * u, 1.5) * math.pow(math.max(0, 1 - v * v), 2);
            if (fall <= 0) continue;
            final n = 1 - fbm3(u * 1.2 + variant * 7.3, v * 2.1 + u * 0.7, variant * 3.1).abs();
            final a = clamp01((n - 0.5) * 1.7 + 0.28) * fall;
            if (a < 0.01) continue;
            paint.color = Color.fromRGBO(255, 255, 255, a.toDouble());
            c.drawRect(Rect.fromLTWH(x.toDouble(), y.toDouble(), 1, 1), paint);
          }
        }
      });
    });

/// Rayon de lumière : trait long et fin, fondu aux deux bouts (rayons crépusculaires).
ui.Image raySprite(Color color) => _cache.putIfAbsent('r${color.toARGB32()}', () {
      return _record(128, 16, (c) {
        c.saveLayer(const Rect.fromLTWH(0, 0, 128, 16), Paint());
        c.drawRect(
          const Rect.fromLTWH(0, 0, 128, 16),
          Paint()
            ..shader = ui.Gradient.linear(const Offset(0, 0), const Offset(128, 0), [withAlpha(color, 0), withAlpha(color, 0.9), withAlpha(color, 0)], [0, 0.15, 1]),
        );
        c.drawRect(
          const Rect.fromLTWH(0, 0, 128, 16),
          Paint()
            ..blendMode = BlendMode.dstIn
            ..shader = ui.Gradient.linear(const Offset(0, 0), const Offset(0, 16), [Colors.transparent, Colors.black, Colors.transparent], [0, 0.5, 1]),
        );
        c.restore();
      });
    });

// ── Dessin ─────────────────────────────────────────────────────────────────

/// Géométrie commune aux scènes : l'écran, le centre de la scène et son échelle.
class Kit {
  const Kit({required this.w, required this.h, required this.cx, required this.cy, required this.s});
  final double w, h, cx, cy;

  /// Taille du carré où loge la forme.
  final double s;

  /// Échelle des vitesses et tailles (1 pour une scène de 400 px).
  double get k => s / 400;
}

final _blitPaint = Paint()
  ..blendMode = BlendMode.plus
  ..filterQuality = FilterQuality.low;

/// Pose un lutin centré, en fusion additive, à l'opacité donnée.
void blit(Canvas canvas, ui.Image sprite, double x, double y, double size, double alpha) {
  if (alpha <= 0.003 || size <= 0.2) return;
  _blitPaint.color = Color.fromRGBO(255, 255, 255, math.min(1, alpha));
  canvas.drawImageRect(
    sprite,
    Rect.fromLTWH(0, 0, sprite.width.toDouble(), sprite.height.toDouble()),
    Rect.fromCenter(center: Offset(x, y), width: size, height: size),
    _blitPaint,
  );
}

/// Étincelles en traînée, regroupées par couleur et par palier d'opacité : un seul tracé par groupe.
class StreakBatch {
  final _groups = <Color, List<List<double>>>{};
  final _paint = Paint()
    ..blendMode = BlendMode.plus
    ..strokeCap = StrokeCap.round;

  void add(Color color, double alpha, double x1, double y1, double x2, double y2) {
    if (alpha <= 0.02) return;
    final level = math.min(4, (alpha * 4).ceil());
    final g = _groups.putIfAbsent(color, () => [[], [], [], [], []]);
    g[level].addAll([x1, y1, x2, y2]);
  }

  void flush(Canvas canvas, double width) {
    _paint.strokeWidth = width;
    for (final e in _groups.entries) {
      for (var l = 1; l <= 4; l++) {
        final pts = e.value[l];
        if (pts.isEmpty) continue;
        _paint.color = withAlpha(e.key, l / 4);
        canvas.drawRawPoints(ui.PointMode.lines, Float32List.fromList(pts), _paint);
        pts.clear();
      }
    }
  }
}

/// Particule générique : position, vitesse, durée de vie, taille, couleur, et quelques réglages.
class Particle {
  Particle({
    required this.x,
    required this.y,
    this.vx = 0,
    this.vy = 0,
    required this.max,
    required this.size,
    required this.color,
    this.drag = 0,
    this.gravity = 0,
  }) : tw = rand(0, tau);

  double x, y, vx, vy;
  double life = 0;
  double max, size, drag, gravity;
  final Color color;

  /// Phase de scintillement.
  final double tw;
}

/// Avance les particules et retire celles qui ont vécu.
List<Particle> stepParticles(List<Particle> list, double dt) {
  final alive = <Particle>[];
  for (final p in list) {
    p.life += dt;
    if (p.life >= p.max) continue;
    if (p.drag != 0) {
      final d = math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    alive.add(p);
  }
  return alive;
}

/// Trait d'arc (centre, rayon, angles), le plus courant des dessins.
void strokeArc(Canvas canvas, double cx, double cy, double r, double from, double to, Paint paint) {
  canvas.drawArc(Rect.fromCircle(center: Offset(cx, cy), radius: r), from, to - from, false, paint);
}

Paint stroke(Color color, double width, {double alpha = 1, BlendMode blend = BlendMode.plus, StrokeCap cap = StrokeCap.round}) => Paint()
  ..style = PaintingStyle.stroke
  ..color = withAlpha(color, alpha * color.a)
  ..strokeWidth = width
  ..strokeCap = cap
  ..blendMode = blend;
