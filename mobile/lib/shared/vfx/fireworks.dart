import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

/// Gerbe : pivoine (boule pleine), anneau, ou cœur.
enum _Shape { peony, ring, heart }

class _Rocket {
  _Rocket(this.x0, this.y0, this.x1, this.y1, this.from, this.at, this.shape, this.colors, this.scale);
  final double x0, y0, x1, y1;

  /// Départ et explosion (s).
  final double from, at;
  final _Shape shape;
  final List<Color> colors;
  final double scale;
  bool done = false;
}

class _Flash {
  _Flash(this.x, this.y, this.size, this.color);
  final double x, y, size;
  final Color color;
  double life = 0;
}

class _Heart {
  _Heart(this.x, this.y, this.vy, this.size, this.sway, this.phase, this.spin, this.max, this.color);
  final double x, vy, size, sway, phase, spin, max;
  double y, life = 0;
  final Color color;
}

class _Twinkle {
  _Twinkle(this.x, this.y, this.size, this.from, this.speed, this.phase, this.color);
  final double x, y, size, from, speed, phase;
  final Color color;
}

/// Contour d'un cœur, de 0 (pointe) à 1 (bord des lobes) ; y vers le bas, centré.
(double, double) _heartPoint(double a) {
  final x = 16 * math.pow(math.sin(a), 3);
  final y = -(13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a));
  return (x / 17, (y + 2.5) / 17);
}

final _hearts = <int, ui.Image>{};

/// Cœur bombé : dégradé de sa couleur, liseré plus sombre et reflet blanc, comme un autocollant.
ui.Image heartSprite(Color color) => _hearts.putIfAbsent(color.toARGB32(), () {
      const s = 64.0;
      final rec = ui.PictureRecorder();
      final c = Canvas(rec);
      final path = Path();
      for (var i = 0; i <= 64; i++) {
        final (x, y) = _heartPoint(i / 64 * tau);
        final px = s / 2 + x * s * 0.44, py = s / 2 + y * s * 0.44;
        i == 0 ? path.moveTo(px, py) : path.lineTo(px, py);
      }
      path.close();
      c.drawPath(
        path,
        Paint()
          ..shader = ui.Gradient.linear(
            const Offset(0, s * 0.1),
            const Offset(s * 0.3, s * 0.95),
            [Color.lerp(color, Colors.white, 0.45)!, color, Color.lerp(color, const Color(0xff5a0020), 0.35)!],
            [0, 0.55, 1],
          ),
      );
      c.drawPath(
        path,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = s * 0.035
          ..color = Color.lerp(color, const Color(0xff3a0014), 0.45)!,
      );
      c.save();
      c.translate(s * 0.32, s * 0.33);
      c.rotate(-0.7);
      c.drawOval(Rect.fromCenter(center: Offset.zero, width: s * 0.18, height: s * 0.1), Paint()..color = const Color(0xbfffffff));
      c.restore();
      final pic = rec.endRecording();
      final img = pic.toImageSync(s.round(), s.round());
      pic.dispose();
      return img;
    });

const _pinks = [Color(0xffff3f8e), Color(0xffff6fae), Color(0xffff2d55), Color(0xffff8fc4), Color(0xffffb3d9), Color(0xffe8174f)];

/// Feu d'artifice d'amour (trophée personnel 17K de Wijden) : trois fusées montent et éclatent, puis un
/// grand cœur de feu s'ouvre au centre dans un flash (le portrait de RingBurst saute devant quand il se défait) ;
/// ensuite le bouquet continue, des cœurs montent du bas de l'écran en se balançant, le ciel se couvre
/// d'étoiles qui scintillent et une pluie d'or retombe.
class FireworksScene implements Scene {
  FireworksScene(this.kit, List<FxColors> stops) : colors = [...stops.map((c) => c.color), ...stops.map((c) => c.hot)] {
    final cx = kit.cx, cy = kit.cy, s = kit.s;
    for (final c in [...colors, ...stops.map((c) => c.glow), Colors.white]) {
      glowSprite(c, 0.3);
    }
    _pinks.forEach(heartSprite);

    // Ouverture : trois fusées, puis le grand cœur au centre au moment du choc.
    final bottom = kit.h + 20;
    void launch(double x1, double y1, double from, double at, _Shape shape, List<Color> colors, double scale) =>
        _rockets.add(_Rocket(x1 + rand(-30, 30) * kit.k, bottom, x1, y1, from, at, shape, colors, scale));
    FxColors stop(int i) => stops[i % stops.length];
    launch(cx - s * 0.32, cy - s * 0.42, 0.05, 0.6, _Shape.peony, [stop(0).color, stop(0).hot], 1.1);
    launch(cx + s * 0.34, cy - s * 0.3, 0.15, 0.72, _Shape.peony, [stop(1).color, Colors.white], 1.1);
    launch(cx, cy - s * 0.62, 0.2, 0.84, _Shape.ring, [stop(2).color, stop(0).hot], 1);
    launch(cx, cy, 0.4, hitAt, _Shape.heart, _pinks.sublist(0, 4), 1.6);

    // Le ciel étoilé : les étoiles s'allument une à une après le cœur.
    final n = math.min(70, kit.w * kit.h / 9000).round();
    for (var i = 0; i < n; i++) {
      _stars.add(_Twinkle(
        rand(0, kit.w),
        rand(0, kit.h * 0.92),
        rand(8, 22) * kit.k,
        hitAt + rand(0, 2.2),
        rand(1.5, 3.5),
        rand(0, tau),
        pick(const [Color(0xfffff4c2), Color(0xffffd76a), Colors.white, Color(0xffffc2e6)]),
      ));
    }
  }

  final Kit kit;
  final List<Color> colors;
  @override
  final double hitAt = 1.05;
  @override
  final double textAt = 2.15;
  final _rockets = <_Rocket>[];
  final _stars = <_Twinkle>[];
  List<Particle> _sparks = [], _glitter = [], _trail = [];
  List<_Flash> _flashes = [];
  List<_Heart> _floating = [];
  final _batch = StreakBatch();
  final _heartPaint = Paint()..filterQuality = FilterQuality.low;
  double _nextShow = 1.6, _heartDebt = 0, _glitterDebt = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    final k = kit.k, w = kit.w, h = kit.h;

    // Bouquet continu après le cœur : dense pendant quelques secondes, puis une gerbe de temps en temps.
    if (t >= _nextShow) {
      _randomRocket(t);
      _nextShow = t + (t < 6 ? rand(0.3, 0.6) : rand(0.9, 1.6));
    }

    // Étoiles du ciel, sous tout le reste.
    for (final st in _stars) {
      final u = t - st.from;
      if (u <= 0) continue;
      final tw = 0.55 + 0.45 * math.sin(st.phase + t * st.speed);
      final pop = easeOutCubic(u / 0.4) * (1 + 0.6 * math.exp(-u * 6));
      blit(canvas, starSprite(st.color), st.x, st.y, st.size * pop * (0.7 + 0.3 * tw), tw);
    }

    // Fusées : la tête monte en ralentissant et laisse une traînée d'étincelles.
    for (final r in _rockets) {
      if (r.done || t < r.from) continue;
      if (t >= r.at) {
        r.done = true;
        _explode(r);
        continue;
      }
      final u = easeOutCubic((t - r.from) / (r.at - r.from));
      final x = r.x0 + (r.x1 - r.x0) * u + math.sin(t * 30 + r.from * 9) * 1.2 * k;
      final y = r.y0 + (r.y1 - r.y0) * u;
      blit(canvas, glowSprite(r.colors.first, 0.3), x, y, 22 * k, 0.9);
      final m = (dt * 90 + chance()).floor();
      for (var i = 0; i < m; i++) {
        _trail.add(Particle(
          x: x,
          y: y,
          vx: rand(-14, 14) * k,
          vy: rand(10, 50) * k,
          drag: 2,
          gravity: 60 * k,
          max: rand(0.25, 0.55),
          size: 0.04,
          color: pick(const [Color(0xffffe9a3), Color(0xffffd76a), Colors.white]),
        ));
      }
    }

    // Flashes d'explosion.
    _flashes = _flashes.where((f) => (f.life += dt) < 0.6).toList();
    for (final f in _flashes) {
      blit(canvas, glowSprite(f.color, 0.3), f.x, f.y, f.size * (1 + f.life), 0.9 * math.exp(-f.life * 7));
    }

    // Étincelles en traînée, un tracé par couleur ; une petite lueur sur les plus vives.
    _sparks = stepParticles(_sparks, dt);
    _trail = stepParticles(_trail, dt);
    for (final p in _sparks) {
      final age = p.life / p.max;
      // Les gerbes crépitent en finissant.
      final flicker = age > 0.55 ? 0.35 + 0.65 * math.sin(p.tw + p.life * 28).abs() : 1.0;
      final a = (1 - age * age) * flicker;
      _batch.add(p.color, a, p.x, p.y, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      if (age < 0.45) blit(canvas, glowSprite(p.color, 0.3), p.x, p.y, p.size * 9, a * 0.55);
    }
    for (final p in _trail) {
      _batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    }
    _batch.flush(canvas, math.max(1, 1.8 * k));

    // Pluie d'or : paillettes qui tombent doucement en tournoyant.
    if (t > hitAt) {
      _glitterDebt += dt * (t < 5 ? 40 : 14);
      while (_glitterDebt >= 1) {
        _glitterDebt -= 1;
        _glitter.add(Particle(
          x: rand(0, w),
          y: rand(-20, h * 0.3),
          vx: rand(-8, 8) * k,
          vy: rand(20, 55) * k,
          max: rand(2, 4),
          size: rand(4, 9) * k,
          color: pick(const [Color(0xffffd76a), Color(0xfffff4c2), Color(0xffffb3d9)]),
        ));
      }
    }
    _glitter = stepParticles(_glitter, dt);
    for (final p in _glitter) {
      final a = math.sin(math.pi * p.life / p.max) * (0.45 + 0.55 * math.sin(p.tw + p.life * 5).abs());
      blit(canvas, starSprite(p.color), p.x + math.sin(p.tw + p.life * 2) * 8 * k, p.y, p.size * 2.2, a);
    }

    // Cœurs qui montent du bas de l'écran, peints par-dessus (pas en fusion additive : ils restent pleins).
    if (t > hitAt) {
      _heartDebt += dt * (t < 4.5 ? 9 : 3.5);
      while (_heartDebt >= 1) {
        _heartDebt -= 1;
        _floating.add(_Heart(rand(0, w), h + 30 * k, -rand(110, 210) * k, rand(16, 40) * k, rand(14, 34) * k, rand(0, tau), rand(-0.4, 0.4), rand(3.5, 6),
            pick(_pinks)));
      }
    }
    _floating = _floating.where((hh) => (hh.life += dt) < hh.max && hh.y > -60).toList();
    for (final hh in _floating) {
      hh.y += hh.vy * dt;
      final x = hh.x + math.sin(hh.phase + hh.life * 2.2) * hh.sway;
      final a = clamp01(hh.life / 0.3) * clamp01((hh.max - hh.life) / 0.8);
      final beat = 1 + 0.08 * math.pow(math.max(0, math.sin(hh.life * 7 + hh.phase)), 4);
      final size = hh.size * beat;
      final img = heartSprite(hh.color);
      canvas.save();
      canvas.translate(x, hh.y);
      canvas.rotate(math.sin(hh.phase + hh.life * 1.6) * 0.25 + hh.spin);
      _heartPaint.color = Color.fromRGBO(255, 255, 255, a * 0.92);
      canvas.drawImageRect(img, Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble()),
          Rect.fromCenter(center: Offset.zero, width: size, height: size), _heartPaint);
      canvas.restore();
    }
  }

  /// Une gerbe au hasard dans le haut de l'écran ; un cœur de temps en temps.
  void _randomRocket(double t) {
    final w = kit.w, h = kit.h, k = kit.k;
    final x1 = rand(w * 0.12, w * 0.88), y1 = rand(h * 0.08, h * 0.5);
    final roll = chance();
    final shape = roll < 0.3 ? _Shape.heart : (roll < 0.5 ? _Shape.ring : _Shape.peony);
    final c = shape == _Shape.heart ? [pick(_pinks), const Color(0xffffd6ea)] : [pick(colors), pick(colors), Colors.white];
    _rockets.add(_Rocket(x1 + rand(-40, 40) * k, h + 20, x1, y1, t, t + rand(0.5, 0.75), shape, c, rand(0.8, 1.2)));
  }

  void _explode(_Rocket r) {
    final k = kit.k, s = kit.s;
    final big = r.shape == _Shape.heart && r.scale > 1.2;
    _flashes.add(_Flash(r.x1, r.y1, (big ? 260 : 130) * k * r.scale, r.colors.first));
    _flashes.add(_Flash(r.x1, r.y1, (big ? 120 : 60) * k * r.scale, Colors.white));
    // Distance parcourue ≈ vitesse / freinage : on vise un rayon final.
    final radius = (big ? s * 0.5 : s * 0.3) * r.scale;
    final drag = big ? 2.6 : 1.9;
    void add(double vx, double vy, Color color, double max, double gravity) =>
        _sparks.add(Particle(x: r.x1, y: r.y1, vx: vx, vy: vy, drag: drag, gravity: gravity, max: max, size: rand(1.6, 2.6) * k, color: color));

    if (r.shape == _Shape.heart) {
      final n = big ? 220 : 90;
      for (var i = 0; i < n; i++) {
        final (hx, hy) = _heartPoint(i / n * tau + rand(-0.01, 0.01));
        final v = radius * drag * rand(0.96, 1.04);
        add(hx * v, hy * v, r.colors[i % r.colors.length], big ? rand(2.2, 2.9) : rand(1.4, 1.9), (big ? 16 : 40) * k);
      }
      // Le cœur est rempli d'une poussière plus fine.
      for (var i = 0; i < n ~/ 2; i++) {
        final (hx, hy) = _heartPoint(rand(0, tau));
        final v = radius * drag * rand(0.2, 0.8);
        add(hx * v, hy * v, const Color(0xffffd6ea), rand(1, 1.8), 30 * k);
      }
      return;
    }
    final n = r.shape == _Shape.ring ? 70 : 140;
    for (var i = 0; i < n; i++) {
      final a = r.shape == _Shape.ring ? i / n * tau : rand(0, tau);
      final v = radius * drag * (r.shape == _Shape.ring ? rand(0.97, 1.03) : math.sqrt(rand(0.15, 1)));
      add(math.cos(a) * v, math.sin(a) * v, r.colors[i % r.colors.length], rand(1.2, 1.9), 55 * k);
    }
  }
}
