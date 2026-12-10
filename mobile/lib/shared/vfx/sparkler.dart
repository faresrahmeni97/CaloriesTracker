import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

const _from = 0.3;
const _draw = 0.95;

/// Cierge magique (objectif de pas) : la tête trace l'anneau en crachant une gerbe d'étincelles qui
/// retombent sous leur poids ; une fois fermé, le disque s'assombrit de sa couleur et l'anneau continue
/// de lâcher des étincelles tout autour, en pluie.
class SparklerScene implements Scene {
  SparklerScene(this.kit, this.fx)
      : r = kit.s * 0.3,
        palette = [fx.hot, fx.hot, fx.color, fx.color, Colors.white] {
    glowSprite(fx.color);
    glowSprite(fx.hot, 0.35);
  }

  final Kit kit;
  final FxColors fx;
  final double r;
  final List<Color> palette;
  @override
  final double hitAt = _from + _draw;
  @override
  final double textAt = _from + _draw + 0.1;
  List<Particle> _sparks = [];
  final _batch = StreakBatch();
  bool _burst = false;
  double _debt = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    final u = clamp01((t - _from) / _draw);
    final head = top + tau * easeInOutCubic(u);
    final since = t - hitAt;
    if (since >= 0 && !_burst) {
      _burst = true;
      for (var i = 0; i < 260; i++) {
        _spark(rand(0, tau), rand(60, 340), 1);
      }
    }
    final flash = since >= 0 ? math.exp(-since * 3.5) : 0.0;

    // Disque teinté qui s'installe à la fermeture.
    final disc = clamp01(since / 0.5);
    if (disc > 0) {
      canvas.drawCircle(
        Offset(cx, cy),
        r,
        Paint()
          ..blendMode = BlendMode.plus
          ..shader = ui.Gradient.radial(
            Offset(cx, cy),
            r,
            [withAlpha(fx.glow, 0.05 * disc), withAlpha(fx.glow, 0.11 * disc), withAlpha(fx.glow, 0.2 * disc)],
            [0, 0.85, 1],
          ),
      );
    }

    // Anneau : halo, couleur, cœur blanc.
    if (u > 0) {
      for (final (w, a, c) in [(30 * k, 0.1, fx.glow), (12 * k, 0.3, fx.color), (6 * k, 0.8, fx.color), (2.4 * k, 1.0, fx.hot)]) {
        strokeArc(canvas, cx, cy, r, top, head, stroke(c, w, alpha: math.min(1, a * (1 + flash))));
      }
    }

    // Gerbe : à la tête pendant le tracé, puis tout autour de l'anneau.
    if (u > 0 && u < 1) {
      _debt += dt * 2600;
      final hx = cx + r * math.cos(head), hy = cy + r * math.sin(head);
      blit(canvas, glowSprite(fx.color), hx, hy, 60 * k, 0.6);
      blit(canvas, glowSprite(fx.hot, 0.35), hx, hy, 22 * k, 1);
      while (_debt >= 1) {
        _debt -= 1;
        _spark(head - rand(0, 0.06), rand(80, 420), 0);
      }
    } else if (since >= 0) {
      _debt += dt * (700 + 1500 * math.exp(-since * 1.4));
      final around = head + since * tau * 0.85;
      while (_debt >= 1) {
        _debt -= 1;
        _spark(chance() < 0.6 ? around - rand(0, 1.6) : rand(0, tau), rand(40, 280), 0.5);
      }
    }

    _sparks = stepParticles(_sparks, dt);
    for (final p in _sparks) {
      _batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    }
    _batch.flush(canvas, math.max(0.8, 1.2 * k));
  }

  /// Une étincelle à l'angle a : vers l'arrière et vers l'extérieur, puis elle retombe.
  void _spark(double a, double speed, double outward) {
    final k = kit.k;
    final tangent = a - math.pi / 2;
    final dir = math.atan2(
          math.sin(tangent) * (1 - outward) + math.sin(a) * (0.6 + outward),
          math.cos(tangent) * (1 - outward) + math.cos(a) * (0.6 + outward),
        ) +
        rand(-0.8, 0.8);
    final v = speed * k, d = r + rand(-2, 2);
    _sparks.add(Particle(
      x: kit.cx + d * math.cos(a),
      y: kit.cy + d * math.sin(a),
      vx: math.cos(dir) * v,
      vy: math.sin(dir) * v,
      drag: 0.9,
      gravity: 520 * k,
      max: rand(0.4, 1.2),
      size: 0.045,
      color: pick(palette),
    ));
  }
}
