import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

class _Stroke {
  _Stroke(this.pts, this.len, this.from, this.to) : seed = rand(0, 100);

  /// Points échantillonnés et longueur cumulée.
  final List<Offset> pts;
  final List<double> len;
  final double from, to, seed;
}

/// Étoile (Journée complète en or, cinq objectifs = cinq branches ; Semaine étoilée en bleu ciel) : trois cierges magiques dessinent le
/// contour en même temps, puis deux traits la barrent, comme un dessin à la lumière ; les fils d'or
/// tremblent. Ensuite l'étoile s'effrite en poussière d'or, et garde un éclat qui scintille.
class StarScene implements Scene {
  StarScene(this.kit, List<FxColors> stops)
      // Les couleurs de l'étoile viennent de sa palette : or pour la Journée complète, bleu ciel pour la Semaine étoilée.
      : fx = stops.first,
        golds = [...stops.map((c) => c.color), ...stops.map((c) => c.hot), Color.lerp(stops.first.hot, Colors.white, 0.5)!] {
    final big = kit.s * 0.37;
    final v = List.generate(10, (i) {
      final r = i.isOdd ? big * 0.44 : big;
      final a = top + i * math.pi / 5;
      return Offset(kit.cx + r * math.cos(a), kit.cy + r * math.sin(a) + kit.s * 0.02);
    });
    _Stroke path(List<int> ids, double from, double to) => _sample([for (final i in ids) v[i % 10]], from, to);
    _strokes = [
      path([0, 1, 2, 3, 4], 0.12, 0.72),
      path([4, 5, 6, 7], 0.12, 0.72),
      path([7, 8, 9, 10], 0.12, 0.72),
      path([9, 4], 0.55, 0.95),
      path([0, 5], 0.6, 1.0),
    ];
    glowSprite(fx.color);
    glowSprite(fx.hot, 0.3);
    for (final c in golds) {
      glowSprite(c, 0.35);
    }
  }

  final Kit kit;
  final FxColors fx;
  final List<Color> golds;
  late final List<_Stroke> _strokes;
  @override
  final double hitAt = 1.02;
  @override
  final double textAt = 1.1;
  List<Particle> _dust = [];
  List<Particle> _sparks = [];
  double _debt = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    final k = kit.k;
    // L'étoile s'effrite puis garde un éclat ; ses fils tremblent de plus en plus.
    final crumble = smoothstep(1.7, 3.3, t);
    final alpha = 1 - 0.72 * crumble;
    final amp = (3 + 7 * crumble) * k;

    for (final st in _strokes) {
      final p = easeInOutCubic((t - st.from) / (st.to - st.from));
      if (p <= 0) continue;
      final total = st.len.last * p;
      var end = st.len.indexWhere((l) => l > total);
      if (end < 0) end = st.len.length;

      // Halo le long du trait.
      canvas.drawPath(Path()..addPolygon(st.pts.sublist(0, end), false), stroke(fx.glow, 12 * k, alpha: 0.2 * alpha)..strokeJoin = StrokeJoin.round);

      // Trois fils de lumière qui ondulent autour du tracé.
      for (var f = 0; f < 3; f++) {
        final pts = <Offset>[];
        for (var i = 0; i < end; i++) {
          final n = i + 1 < st.pts.length ? st.pts[i + 1] - st.pts[i] : Offset.zero;
          final nl = n.distance == 0 ? 1.0 : n.distance;
          final o = amp * noise3(st.len[i] * 0.035 + st.seed + f * 13, t * 1.4, f.toDouble());
          pts.add(st.pts[i] + Offset(n.dy / nl, -n.dx / nl) * o);
        }
        canvas.drawPath(
          Path()..addPolygon(pts, false),
          stroke(golds[f % golds.length], math.max(1, (f == 2 ? 1.3 : 2) * k), alpha: (f == 2 ? 0.9 : 0.7) * alpha)..strokeJoin = StrokeJoin.round,
        );
      }

      // Tête du cierge magique et ses étincelles.
      if (p < 1 && end > 0) {
        final h = st.pts[end - 1];
        blit(canvas, glowSprite(fx.color), h.dx, h.dy, 34 * k, 0.6);
        blit(canvas, glowSprite(fx.hot, 0.3), h.dx, h.dy, 14 * k, 1);
        final n = (dt * 260 + chance()).floor();
        for (var i = 0; i < n; i++) {
          final a = rand(0, tau), v = rand(30, 140) * k;
          _sparks.add(Particle(x: h.dx, y: h.dy, vx: math.cos(a) * v, vy: math.sin(a) * v, drag: 2.5, gravity: 140 * k, max: rand(0.25, 0.6), size: 0.03, color: pick(golds)));
        }
      }
    }

    // Poussière qui se détache du tracé (beaucoup pendant l'effritement, un peu ensuite).
    if (t > 1.6) {
      final rate = 30 + 520 * (crumble > 0 && crumble < 1 ? 1 - crumble * 0.7 : 0) + (t > 3.3 ? 70 : 0);
      _debt += dt * rate;
      while (_debt >= 1) {
        _debt -= 1;
        final st = pick(_strokes);
        final o = st.pts[(chance() * st.pts.length).floor()];
        _dust.add(Particle(
          x: o.dx + rand(-amp, amp),
          y: o.dy + rand(-amp, amp),
          vx: rand(-14, 14) * k,
          vy: rand(-10, 18) * k,
          drag: 0.8,
          max: rand(0.6, 1.6),
          size: rand(3, 7) * k,
          color: pick(golds),
        ));
      }
    }

    _sparks = stepParticles(_sparks, dt);
    final sparkPaint = Paint()
      ..blendMode = BlendMode.plus
      ..strokeWidth = math.max(0.8, 1.1 * k)
      ..strokeCap = StrokeCap.round;
    for (final p in _sparks) {
      sparkPaint.color = withAlpha(p.color, 1 - p.life / p.max);
      canvas.drawLine(Offset(p.x, p.y), Offset(p.x - p.vx * p.size, p.y - p.vy * p.size), sparkPaint);
    }
    _dust = stepParticles(_dust, dt);
    for (final p in _dust) {
      final a = math.sin(math.pi * p.life / p.max) * (0.55 + 0.45 * math.sin(p.tw + p.life * 9));
      blit(canvas, glowSprite(p.color, 0.35), p.x, p.y, p.size * 2, a);
    }
  }
}

/// Échantillonne une ligne brisée tous les ~4 px.
_Stroke _sample(List<Offset> pts, double from, double to) {
  final out = <Offset>[];
  final len = <double>[];
  var acc = 0.0;
  for (var i = 0; i < pts.length - 1; i++) {
    final a = pts[i], b = pts[i + 1];
    final d = (b - a).distance;
    final n = math.max(1, (d / 4).ceil());
    for (var j = i == 0 ? 0 : 1; j <= n; j++) {
      final u = j / n;
      out.add(Offset.lerp(a, b, u)!);
      len.add(acc + d * u);
    }
    acc += d;
  }
  return _Stroke(out, len, from, to);
}
