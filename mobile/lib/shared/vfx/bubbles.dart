import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

const _burstAt = 2.45;

/// Grappe de bulles (en part du rayon de la grappe) : x, y, rayon.
const _cluster = [
  (0.0, 0.0, 0.27),
  (0.44, -0.2, 0.25),
  (0.1, -0.5, 0.23),
  (-0.36, -0.37, 0.24),
  (-0.52, 0.06, 0.23),
  (-0.3, 0.46, 0.25),
  (0.13, 0.52, 0.26),
  (0.52, 0.3, 0.23),
  (0.33, -0.64, 0.13),
  (-0.66, -0.22, 0.12),
  (0.42, 0.66, 0.12),
  (0.7, 0.02, 0.13),
];

class _Ring {
  _Ring(this.x, this.y, this.vx, this.vy, this.r, this.grow, this.max, this.color);
  double x, y;
  final double vx, vy, r, grow, max;
  final FxColors color;
  double life = 0;
}

class _Ray {
  _Ray() : a = rand(0, tau), len = rand(1.2, 2.3), w = rand(5, 15), ph = rand(0, tau);
  final double a, len, w, ph;
}

/// Bulles de glace (Prisme) : une grappe de bulles de verre apparaît une à une, cerclée de reflets blancs,
/// des rayons de lumière filtrant entre elles ; elle gonfle doucement, puis éclate : chaque bulle file vers
/// l'écran et devient un anneau de couleur. Ensuite, quelques anneaux colorés flottent et remontent.
class BubblesScene implements Scene {
  BubblesScene(this.kit, this.stops) : rc = kit.s * 0.4 {
    raySprite(const Color(0xFFBCD8FF));
  }

  final Kit kit;
  final List<FxColors> stops;
  final double rc;
  final _seeds = [for (final _ in _cluster) rand(0, 100)];
  final _rays = [for (var i = 0; i < 38; i++) _Ray()];
  @override
  final double hitAt = _burstAt;
  @override
  final double textAt = _burstAt + 0.1;
  List<_Ring> _rings = [];
  bool _burst = false;
  double _debt = 0;

  double _grow(double t) => 0.62 + 0.38 * easeOutCubic((t - 0.2) / 2.1);

  @override
  void render(Canvas canvas, double t, double dt) {
    final cx = kit.cx, cy = kit.cy, s = kit.s, k = kit.k;
    final since = t - _burstAt;
    if (since >= 0 && !_burst) {
      _burst = true;
      _explode(t);
    }
    final grow = _grow(t);
    final glass = since < 0 ? 1.0 : 1 - clamp01(since / 0.22);
    final light = clamp01((t - 0.25) / 0.6) * glass;

    if (light > 0) {
      // Lueur bleue de fond.
      canvas.drawRect(
        Rect.fromCircle(center: Offset(cx, cy), radius: s),
        Paint()
          ..blendMode = BlendMode.plus
          ..shader = ui.Gradient.radial(
            Offset(cx, cy),
            s * 0.95,
            [withAlpha(const Color(0xFF2A4F9E), 0.42 * light), withAlpha(const Color(0xFF14306B), 0.2 * light), const Color(0x000A1838)],
            [0, 0.5, 1],
          ),
      );
      // Rayons de lumière qui filtrent entre les bulles et tournent lentement.
      final ray = raySprite(const Color(0xFFBCD8FF));
      final src = Rect.fromLTWH(0, 0, ray.width.toDouble(), ray.height.toDouble());
      final paint = Paint()..blendMode = BlendMode.plus;
      for (final r in _rays) {
        final len = rc * r.len * grow * (0.8 + 0.2 * math.sin(t * 2 + r.ph));
        paint.color = Color.fromRGBO(255, 255, 255, clamp01(0.2 * light * (0.6 + 0.4 * math.sin(t * 1.7 + r.ph))));
        canvas
          ..save()
          ..translate(cx, cy)
          ..rotate(r.a + t * 0.05)
          ..drawImageRect(ray, src, Rect.fromLTWH(rc * 0.35 * grow, -r.w * k / 2, len, r.w * k), paint)
          ..restore();
      }
    }

    if (glass > 0) _drawCluster(canvas, t, grow, glass);
    _drawRings(canvas, t, dt);
  }

  /// Les bulles : verre sombre, liseré clair, reflet vif côté extérieur et franges irisées.
  void _drawCluster(Canvas canvas, double t, double grow, double glass) {
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    final shapes = <(Path, double, double, double, double, double)>[];
    for (var i = 0; i < _cluster.length; i++) {
      final (ux, uy, ur) = _cluster[i];
      final at = t - (0.18 + i * 0.045);
      if (at <= 0) continue;
      final pop = easeOutCubic(at / 0.35) + 0.22 * spring(at, 14, 5);
      final x = cx + ux * rc * grow + math.sin(t * 1.3 + i) * 1.5 * k;
      final y = cy + uy * rc * grow + math.cos(t * 1.1 + i * 2) * 1.5 * k;
      final r = ur * rc * grow * pop;
      if (r <= 0.5) continue;
      final path = Path();
      for (var j = 0; j <= 40; j++) {
        final a = j / 40 * tau;
        final rr = r * (1 + 0.07 * noise3(math.cos(a) + _seeds[i], math.sin(a), t * 0.8));
        j == 0 ? path.moveTo(x + rr * math.cos(a), y + rr * math.sin(a)) : path.lineTo(x + rr * math.cos(a), y + rr * math.sin(a));
      }
      path.close();
      shapes.add((path, x, y, r, (ux != 0 || uy != 0) ? math.atan2(uy, ux) : -2.2, clamp01(at / 0.2)));
    }

    // Le verre d'abord (opaque), puis toute la lumière par-dessus : les bords se croisent en blanc.
    for (final (path, x, y, r, _, a) in shapes) {
      canvas.drawPath(
        path,
        Paint()
          ..shader = ui.Gradient.radial(
            Offset(x, y),
            r,
            [
              Color.fromRGBO(10, 20, 44, 0.96 * glass * a),
              Color.fromRGBO(20, 38, 76, 0.96 * glass * a),
              Color.fromRGBO(70, 104, 170, 0.96 * glass * a),
              Color.fromRGBO(150, 185, 240, 0.96 * glass * a),
            ],
            [0, 0.72, 0.92, 1],
            TileMode.clamp,
            null,
            Offset(x - r * 0.3, y - r * 0.3),
            r * 0.1,
          ),
      );
    }
    for (final (path, x, y, r, dir, a0) in shapes) {
      final a = glass * a0;
      canvas.drawPath(path, stroke(const Color(0xFFCFE4FF), 1.4 * k, alpha: 0.5 * a));
      // Franges irisées.
      canvas
        ..save()
        ..translate(1.2 * k, 0)
        ..drawPath(path, stroke(const Color(0xFFFF7AD9), 1.4 * k, alpha: 0.18 * a))
        ..translate(-2.4 * k, 0)
        ..drawPath(path, stroke(const Color(0xFF5FF0FF), 1.4 * k, alpha: 0.18 * a))
        ..restore();
      // Reflet principal côté extérieur, et un plus discret à l'opposé.
      for (final (from, span, w, al, c) in [
        (dir - 1.1, 2.2, 12 * k, 0.2, const Color(0xFF7FB8FF)),
        (dir - 0.9, 1.8, 5 * k, 0.35, const Color(0xFFCFE4FF)),
        (dir - 0.7, 1.4, 2.6 * k, 0.95, Colors.white),
        (dir + math.pi - 0.4, 0.8, 2 * k, 0.35, const Color(0xFFDFEEFF)),
      ]) {
        strokeArc(canvas, x, y, r * 0.97, from, from + span, stroke(c, w, alpha: al * a));
      }
    }
  }

  /// L'éclatement : chaque bulle devient un anneau de couleur qui file vers l'écran ; d'autres suivent.
  void _explode(double t) {
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    final grow = _grow(t);
    for (var i = 0; i < _cluster.length; i++) {
      final (ux, uy, ur) = _cluster[i];
      final dir = (ux != 0 || uy != 0) ? math.atan2(uy, ux) : rand(0, tau);
      final v = rand(90, 220) * k * (0.6 + math.sqrt(ux * ux + uy * uy));
      _rings.add(_Ring(cx + ux * rc * grow, cy + uy * rc * grow, math.cos(dir) * v, math.sin(dir) * v, ur * rc * grow, rand(1.4, 2), rand(1.4, 2), stops[i % stops.length]));
    }
    for (var i = 0; i < 10; i++) {
      final dir = rand(0, tau), v = rand(160, 320) * k;
      _rings.add(_Ring(cx, cy, math.cos(dir) * v, math.sin(dir) * v, rand(0.08, 0.16) * rc, rand(1.6, 2.4), rand(1.2, 1.8), stops[i % stops.length]));
    }
  }

  void _drawRings(Canvas canvas, double t, double dt) {
    final k = kit.k;
    // Après coup, des anneaux colorés montent doucement du bas de l'écran.
    if (t > _burstAt + 1.2) {
      _debt += dt * 1.6;
      while (_debt >= 1) {
        _debt -= 1;
        _rings.add(_Ring(rand(0.1, 0.9) * kit.w, kit.h * rand(0.7, 1.05), rand(-8, 8) * k, rand(-40, -20) * k, rand(14, 34) * k, 0.15, rand(3, 5), pick(stops)));
      }
    }
    final alive = <_Ring>[];
    for (final r in _rings) {
      r.life += dt;
      if (r.life >= r.max) continue;
      alive.add(r);
      final u = r.life / r.max;
      // Vers l'écran : de plus en plus gros et de plus en plus vite.
      final z = 1 + r.grow * easeInCubic(u) * 3 + r.grow * u;
      r.x += r.vx * dt * z * 0.6;
      r.y += r.vy * dt * z * 0.6;
      final rad = r.r * z;
      final a = math.sin(math.pi * math.min(1, u * 1.6 + 0.2)) * (r.grow < 0.5 ? 0.7 : 1);
      final c = Offset(r.x, r.y);
      canvas
        ..drawCircle(c, rad, stroke(r.color.glow, rad * 0.35, alpha: 0.16 * a))
        ..drawCircle(c, rad, stroke(r.color.color, math.max(1.5, rad * 0.09), alpha: 0.9 * a));
      strokeArc(canvas, r.x, r.y, rad, -2.4, -0.9, stroke(r.color.hot, math.max(1, rad * 0.03), alpha: 0.7 * a));
    }
    _rings = alive;
  }
}
