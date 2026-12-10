import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

class _Loop {
  _Loop(this.sx, this.sy, this.off, this.delay, this.dir, this.fx);
  final double sx, sy, off, delay;
  final int dir;
  final FxColors fx;
}

class _Bolt {
  _Bolt(this.pts, this.max, this.color);
  final List<Offset> pts;
  final double max;
  final Color color;
  double life = 0;
}

const _start = top + 0.55;

/// Plasma (aurore boréale) : un enchevêtrement de filaments naît en haut à droite, s'étire autour du
/// cercle et se resserre en un anneau de plasma où les fils qui se croisent virent au blanc. Puis des
/// éclairs zèbrent l'écran depuis l'anneau, ou le traversent.
class PlasmaScene implements Scene {
  PlasmaScene(this.kit, this.stops, [this.power = 2]) : r = kit.s * 0.3 {
    _loops = [
      for (var i = 0; i < 34; i++)
        _Loop(rand(0, 100), rand(0, 100), rand(-0.022, 0.022) * kit.s, rand(0, 0.16), i % 5 == 0 ? -1 : 1, paletteAt(stops, i / 33)),
    ];
  }

  final Kit kit;
  final List<FxColors> stops;
  final int power;
  final double r;
  late final List<_Loop> _loops;
  @override
  final double hitAt = 1.15;
  @override
  final double textAt = 1.2;
  List<_Bolt> _bolts = [];
  double _nextBolt = 1.35;
  double _zap = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    final cx = kit.cx, cy = kit.cy, s = kit.s, k = kit.k;
    final formed = easeOutCubic((t - 0.3) / 0.9);
    _zap = math.max(0, _zap - dt * 5);
    final main = stops.first;

    // Lueur de fond, qui s'intensifie quand l'anneau se forme et à chaque éclair.
    if (formed > 0) {
      canvas.drawRect(
        Rect.fromCircle(center: Offset(cx, cy), radius: s),
        Paint()
          ..blendMode = BlendMode.plus
          ..shader = ui.Gradient.radial(
            Offset(cx, cy),
            s * 0.9,
            [withAlpha(main.glow, 0.05), withAlpha(main.glow, 0.16 * formed + 0.08 * _zap), withAlpha(main.glow, 0)],
            [0, 0.35, 1],
          ),
      );
      for (final (w, a) in [(s * 0.1, 0.07), (s * 0.045, 0.12)]) {
        canvas.drawCircle(Offset(cx, cy), r, stroke(main.glow, w, alpha: a * formed * (1 + _zap)));
      }
    }

    // Filaments : chaque boucle ondule selon un bruit qui coule dans le temps.
    const step = tau / 72;
    final amp = s * 0.034;
    for (final loop in _loops) {
      final grow = easeOutCubic((t - 0.3 - loop.delay) / 0.8);
      if (grow <= 0) continue;
      final len = tau * grow;
      final from = _start - len * 0.12;
      final chaos = 1 + 1.6 * (1 - grow) + 0.5 * _zap;
      final path = Path();
      for (var a = 0.0; a <= len + 1e-6; a += step) {
        final ang = from + a * loop.dir;
        final n = noise3(math.cos(ang) * 1.3 + loop.sx, math.sin(ang) * 1.3 + loop.sy, t * 0.9) +
            0.45 * noise3(math.cos(ang) * 3.1 + loop.sy, math.sin(ang) * 3.1 + loop.sx, t * 1.7);
        final rr = r + loop.off + amp * chaos * n;
        final x = cx + rr * math.cos(ang), y = cy + rr * math.sin(ang);
        a == 0 ? path.moveTo(x, y) : path.lineTo(x, y);
      }
      canvas.drawPath(path, stroke(Color.lerp(loop.fx.color, loop.fx.hot, 0.3)!, math.max(0.9, 1.25 * k), alpha: 0.34 * math.min(1, grow * 2)));
    }

    // Éclairs.
    if (t >= _nextBolt) {
      _spawnBolt();
      _nextBolt = t + rand(0.1, 0.42) * (3 / (power + 1));
    }
    final alive = <_Bolt>[];
    for (final b in _bolts) {
      b.life += dt;
      if (b.life >= b.max) continue;
      alive.add(b);
      final a = (1 - b.life / b.max) * rand(0.55, 1);
      final path = Path()..addPolygon(b.pts, false);
      canvas
        ..drawPath(path, stroke(b.color, 6 * k, alpha: 0.22 * a)..strokeJoin = StrokeJoin.round)
        ..drawPath(path, stroke(Colors.white, math.max(1, 1.3 * k), alpha: 0.9 * a)..strokeJoin = StrokeJoin.round);
    }
    _bolts = alive;
  }

  /// Un éclair part de l'anneau vers le bord de l'écran, ou le traverse ; parfois avec une branche.
  void _spawnBolt() {
    final cx = kit.cx, cy = kit.cy;
    final a = rand(0, tau);
    final p0 = Offset(cx + r * math.cos(a), cy + r * math.sin(a));
    Offset p1;
    if (chance() < 0.35) {
      final b = a + math.pi + rand(-0.9, 0.9);
      p1 = Offset(cx + r * math.cos(b), cy + r * math.sin(b));
    } else {
      final far = math.sqrt(kit.w * kit.w + kit.h * kit.h) * rand(0.45, 0.8);
      final b = a + rand(-0.35, 0.35);
      p1 = Offset(cx + far * math.cos(b), cy + far * math.sin(b));
    }
    final fx = paletteAt(stops, chance());
    final main = _jagged(p0, p1, 6);
    _bolts.add(_Bolt(main, rand(0.16, 0.3), fx.glow));
    if (chance() < 0.5) {
      final o = main[(rand(0.3, 0.7) * main.length).floor()];
      final ang = math.atan2(p1.dy - p0.dy, p1.dx - p0.dx) + rand(-0.9, 0.9);
      final len = (p1 - p0).distance * rand(0.2, 0.4);
      _bolts.add(_Bolt(_jagged(o, o + Offset(len * math.cos(ang), len * math.sin(ang)), 4), rand(0.1, 0.2), fx.glow));
    }
    _zap = 1;
  }
}

/// Tracé en zigzag par déplacement du point milieu, comme une décharge électrique.
List<Offset> _jagged(Offset a, Offset b, int depth) {
  var pts = [a, b];
  var amp = (b - a).distance * 0.2;
  for (var d = 0; d < depth; d++) {
    final next = <Offset>[];
    for (var i = 0; i < pts.length - 1; i++) {
      final p = pts[i], q = pts[i + 1];
      final len = (q - p).distance == 0 ? 1.0 : (q - p).distance;
      final off = rand(-amp, amp);
      next
        ..add(p)
        ..add(Offset((p.dx + q.dx) / 2 + (-(q.dy - p.dy) / len) * off, (p.dy + q.dy) / 2 + ((q.dx - p.dx) / len) * off));
    }
    next.add(pts.last);
    pts = next;
    amp *= 0.52;
  }
  return pts;
}
