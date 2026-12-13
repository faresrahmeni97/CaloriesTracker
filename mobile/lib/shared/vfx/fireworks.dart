import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'glyphs.dart';
import 'scene.dart';

/// Gerbe : pivoine (boule pleine), anneau, double anneau, cœur, saule (longues traînées d'or qui retombent)
/// ou palmier (quelques grosses comètes qui fusent et laissent une traînée).
enum _Shape { peony, ring, double, heart, willow, palm }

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

/// Étincelle du chiffre : elle file du centre vers sa place, y scintille, puis s'effrite.
class _Letter {
  _Letter(this.tx, this.ty, this.delay, this.crumble, this.color) : tw = rand(0, tau);
  final double tx, ty, delay, crumble, tw;
  final Color color;
  bool gone = false;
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
const _willow = [Color(0xffffd76a), Color(0xffffe9a3), Color(0xffffbf1f)];

/// Après le choc, une gerbe toutes les… (s), selon l'intensité ; puis plus calme.
const _pace = [(0.7, 1.1), (0.7, 1.1), (0.5, 0.85), (0.35, 0.65), (0.22, 0.45)];

/// Feu d'artifice. Trois à cinq fusées montent et éclatent ; au choc, la gerbe centrale écrit son chiffre
/// dans le ciel (trophées de poids : « −5 », « 69 kg »…) ou ouvre un grand cœur (17K de Wijden). Le chiffre
/// tient un instant puis s'effrite de gauche à droite pendant que la médaille (ou le portrait) arrive dans
/// RingBurst. Ensuite le bouquet continue dans les couleurs du trophée, le ciel se couvre d'étoiles et une
/// pluie d'or retombe. L'intensité (1 à 4) règle le nombre de fusées, la cadence et les formes : saules d'or
/// dès Légendaire, palmiers, flash et final en rafale pour Mythique. Même scène que le web (vfx/fireworks.ts).
class FireworksScene implements Scene {
  FireworksScene(this.kit, this.stops, {this.power = 2, this.love = false, this.text})
      : colors = [...stops.map((c) => c.color), ...stops.map((c) => c.hot)],
        textAt = love ? 2.15 : 2.6 {
    final cx = kit.cx, cy = kit.cy, s = kit.s, w = kit.w, h = kit.h, k = kit.k;
    for (final c in [...colors, ...stops.map((c) => c.glow), ..._willow, Colors.white]) {
      glowSprite(c, 0.3);
    }
    _shapes = love
        ? const [_Shape.peony, _Shape.peony, _Shape.ring, _Shape.heart, _Shape.heart]
        : [
            _Shape.peony,
            _Shape.peony,
            _Shape.ring,
            if (power >= 2) _Shape.double,
            if (power >= 3) ...[_Shape.willow, _Shape.willow],
            if (power >= 4) ...[_Shape.palm, _Shape.palm],
          ];
    _glitterColors = love ? const [Color(0xffffd76a), Color(0xfffff4c2), Color(0xffffb3d9)] : [const Color(0xffffd76a), const Color(0xfffff4c2), ...stops.map((c) => c.hot)];
    if (love) _pinks.forEach(heartSprite);

    // Ouverture : des fusées tout autour, puis la gerbe centrale au moment du choc.
    final bottom = h + 20;
    void launch(double x1, double y1, double from, double at, _Shape shape, List<Color> colors, double scale) =>
        _rockets.add(_Rocket(x1 + rand(-30, 30) * k, bottom, x1, y1, from, at, shape, colors, scale));
    FxColors stop(int i) => stops[i % stops.length];
    const opening = [(-0.32, -0.42), (0.34, -0.3), (0.0, -0.62), (-0.4, 0.05), (0.42, -0.05)];
    final count = love ? 3 : math.min(5, 1 + power);
    for (var i = 0; i < count; i++) {
      final (ox, oy) = opening[i];
      launch(cx + s * ox, cy + s * oy, 0.05 + i * 0.09, 0.6 + i * 0.1, i == 2 ? _Shape.ring : _Shape.peony, [stop(i).color, i.isOdd ? Colors.white : stop(i).hot],
          i == 2 ? 1 : 1.1);
    }
    if (love) {
      launch(cx, cy, 0.4, hitAt, _Shape.heart, _pinks.sublist(0, 4), 1.6);
    } else {
      // Avec un chiffre, la gerbe centrale est un grand anneau qui l'encadre, pour qu'il reste lisible.
      launch(cx, cy, 0.4, hitAt, text != null ? _Shape.ring : _Shape.double, [stop(0).color, stop(1).color, Colors.white], text != null ? 1.9 : 1.5);
    }
    _nextShow = love ? 1.6 : hitAt + 0.6;
    // Final en rafale : Légendaire et Mythique.
    _finale = power >= 3 && !love ? (power >= 4 ? 4 : 4.4) : double.infinity;

    // Le chiffre : des points le long de ses traits, qui s'effritent de gauche à droite.
    final txt = text;
    if (txt != null) {
      final height = math.min(s * 0.36, math.min(w * 0.9, s * 1.05) / math.max(0.6, textWidth(txt)));
      final pts = textPoints(txt, cx, cy, height, math.max(3, 4.2 * k));
      if (pts.isNotEmpty) {
        final left = pts.map((p) => p.$1).reduce(math.min);
        final span = math.max(1, pts.map((p) => p.$1).reduce(math.max) - left);
        for (final (tx, ty) in pts) {
          _letters.add(_Letter(
            tx,
            ty,
            rand(0, 0.08),
            hitAt + 1.1 + (tx - left) / span * 0.45 + rand(0, 0.06),
            chance() < 0.5 ? stops.first.color : pick(stops).color,
          ));
        }
      }
    }

    // Le ciel étoilé : les étoiles s'allument une à une après le choc.
    final n = math.min(70, w * h / 9000).round();
    final starColors = love
        ? const [Color(0xfffff4c2), Color(0xffffd76a), Colors.white, Color(0xffffc2e6)]
        : [const Color(0xfffff4c2), const Color(0xffffd76a), Colors.white, ...stops.map((c) => c.hot)];
    for (var i = 0; i < n; i++) {
      _stars.add(_Twinkle(rand(0, w), rand(0, h * 0.92), rand(8, 22) * k, hitAt + rand(0, 2.2), rand(1.5, 3.5), rand(0, tau), pick(starColors)));
    }
  }

  final Kit kit;
  final List<FxColors> stops;
  final int power;
  final bool love;
  final String? text;
  final List<Color> colors;
  @override
  final double hitAt = 1.05;
  @override
  final double textAt;
  late final List<_Shape> _shapes;
  late final List<Color> _glitterColors;
  final _rockets = <_Rocket>[];
  final _stars = <_Twinkle>[];
  final _letters = <_Letter>[];
  List<Particle> _sparks = [], _willows = [], _comets = [], _glitter = [], _trail = [], _dust = [];
  List<_Flash> _flashes = [];
  List<_Heart> _floating = [];
  final _batch = StreakBatch();
  final _heartPaint = Paint()..filterQuality = FilterQuality.low;
  final _flashPaint = Paint()..blendMode = BlendMode.plus;
  late double _nextShow, _finale;
  double _heartDebt = 0, _glitterDebt = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    final k = kit.k, w = kit.w, h = kit.h, cx = kit.cx, cy = kit.cy;

    // Bouquet continu après le choc : dense pendant quelques secondes, puis une gerbe de temps en temps.
    if (t >= _nextShow) {
      _randomRocket(t);
      final (a, b) = love ? (0.3, 0.6) : _pace[math.min(4, power)];
      _nextShow = t + (t < 6.5 ? rand(a, b) : rand(0.9, 1.6));
    }
    if (t >= _finale) {
      for (var i = 0; i < (power >= 4 ? 7 : 4); i++) {
        _randomRocket(t + i * 0.06);
      }
      _finale = double.infinity;
    }

    // Flash qui illumine tout l'écran au choc (Légendaire et au-delà).
    final since = t - hitAt;
    if (!love && power >= 3 && since > 0 && since < 0.8) {
      _flashPaint.color = withAlpha(stops.first.glow, (power >= 4 ? 0.3 : 0.16) * math.exp(-since * 6));
      canvas.drawRect(Rect.fromLTWH(0, 0, w, h), _flashPaint);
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

    // Le chiffre : chaque étincelle file du centre vers sa place, scintille, puis s'effrite en poussière.
    for (final l in _letters) {
      if (l.gone) continue;
      final u = clamp01((since - l.delay) / 0.55);
      if (u <= 0) continue;
      if (t >= l.crumble) {
        l.gone = true;
        for (var i = 0; i < 2; i++) {
          _dust.add(Particle(
            x: l.tx,
            y: l.ty,
            vx: rand(-22, 22) * k,
            vy: rand(-30, 12) * k,
            drag: 1.2,
            gravity: 70 * k,
            max: rand(0.8, 1.6),
            size: rand(4, 8) * k,
            color: pick([l.color, stops.first.hot]),
          ));
        }
        continue;
      }
      final e = 1 - math.pow(2, -10 * u);
      final x = cx + (l.tx - cx) * e, y = cy + (l.ty - cy) * e;
      if (u < 1) {
        final back = 0.12 * (1 - e);
        _batch.add(l.color, 1, x, y, x - (l.tx - cx) * back, y - (l.ty - cy) * back);
      }
      final tw = 0.8 + 0.2 * math.sin(l.tw + t * 9);
      // Lueur de sa couleur, assez légère pour que les points voisins ne saturent pas en blanc, et un cœur vif.
      blit(canvas, glowSprite(l.color), x, y, 20 * k * tw, 0.42);
      blit(canvas, glowSprite(l.color, 0.3), x, y, 7 * k, 0.9 * tw);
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
    // Saules et palmiers : ils sèment une traînée qui retombe derrière eux.
    _willows = stepParticles(_willows, dt);
    _comets = stepParticles(_comets, dt);
    for (final p in _willows) {
      if (chance() < 0.45) {
        _trail.add(Particle(x: p.x, y: p.y, vy: 12 * k, gravity: 30 * k, max: rand(0.5, 0.9), size: 0.04, color: p.color));
      }
      blit(canvas, glowSprite(p.color, 0.3), p.x, p.y, 7 * k, 1 - p.life / p.max);
    }
    for (final p in _comets) {
      for (var i = 0; i < 2; i++) {
        _trail.add(Particle(
          x: p.x + rand(-2, 2) * k,
          y: p.y + rand(-2, 2) * k,
          vx: rand(-10, 10) * k,
          vy: rand(-5, 25) * k,
          gravity: 40 * k,
          drag: 1.5,
          max: rand(0.4, 0.8),
          size: 0.05,
          color: pick([p.color, Colors.white]),
        ));
      }
      blit(canvas, glowSprite(p.color, 0.3), p.x, p.y, 18 * k, 1 - (p.life / p.max) * (p.life / p.max));
    }
    for (final p in _trail) {
      _batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    }
    _batch.flush(canvas, math.max(1, 1.8 * k));

    // Poussière du chiffre qui s'effrite.
    _dust = stepParticles(_dust, dt);
    for (final p in _dust) {
      final a = math.sin(math.pi * p.life / p.max) * (0.55 + 0.45 * math.sin(p.tw + p.life * 9));
      blit(canvas, glowSprite(p.color, 0.3), p.x, p.y, p.size * 2, a);
    }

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
          color: pick(_glitterColors),
        ));
      }
    }
    _glitter = stepParticles(_glitter, dt);
    for (final p in _glitter) {
      final a = math.sin(math.pi * p.life / p.max) * (0.45 + 0.55 * math.sin(p.tw + p.life * 5).abs());
      blit(canvas, starSprite(p.color), p.x + math.sin(p.tw + p.life * 2) * 8 * k, p.y, p.size * 2.2, a);
    }

    if (!love) return;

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

  /// Une gerbe au hasard dans le haut de l'écran, dans les formes et les couleurs du trophée.
  void _randomRocket(double t) {
    final w = kit.w, h = kit.h, k = kit.k;
    final x1 = rand(w * 0.12, w * 0.88), y1 = rand(h * 0.08, h * 0.5);
    final shape = pick(_shapes);
    final c = switch (shape) {
      _Shape.heart => [pick(_pinks), const Color(0xffffd6ea)],
      _Shape.willow => _willow,
      _ => [pick(colors), pick(colors), Colors.white],
    };
    _rockets.add(_Rocket(x1 + rand(-40, 40) * k, h + 20, x1, y1, t, t + rand(0.5, 0.75), shape, c, rand(0.8, 1.2)));
  }

  void _explode(_Rocket r) {
    final k = kit.k, s = kit.s;
    final big = r.x1 == kit.cx && r.y1 == kit.cy;
    _flashes.add(_Flash(r.x1, r.y1, (big ? 260 : 130) * k * r.scale, r.colors.first));
    _flashes.add(_Flash(r.x1, r.y1, (big ? 120 : 60) * k * r.scale, Colors.white));
    // Distance parcourue ≈ vitesse / freinage : on vise un rayon final.
    final radius = (big && r.shape == _Shape.heart ? s * 0.5 : s * 0.3) * r.scale;
    final drag = big && r.shape == _Shape.heart ? 2.6 : 1.9;
    void add(double vx, double vy, Color color, double max, double gravity) =>
        _sparks.add(Particle(x: r.x1, y: r.y1, vx: vx, vy: vy, drag: drag, gravity: gravity, max: max, size: rand(1.6, 2.6) * k, color: color));

    switch (r.shape) {
      case _Shape.heart:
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
      case _Shape.willow:
        // Saule : des étincelles d'or qui montent peu et retombent longuement en pleurant.
        for (var i = 0; i < 60; i++) {
          final a = rand(0, tau);
          final v = radius * 1.3 * math.sqrt(rand(0.3, 1));
          _willows.add(Particle(x: r.x1, y: r.y1, vx: math.cos(a) * v, vy: math.sin(a) * v, drag: 1.3, gravity: 85 * k, max: rand(2.4, 3.3), size: 1, color: pick(r.colors)));
        }
        return;
      case _Shape.palm:
        // Palmier : quelques grosses comètes qui fusent vers le haut et retombent en arc.
        const n = 9;
        for (var i = 0; i < n; i++) {
          final a = -math.pi / 2 + (i - (n - 1) / 2) * 0.42 + rand(-0.08, 0.08);
          final v = radius * 2.2 * rand(0.9, 1.1);
          _comets.add(Particle(x: r.x1, y: r.y1, vx: math.cos(a) * v, vy: math.sin(a) * v, drag: 1.4, gravity: 90 * k, max: rand(1.5, 1.9), size: 1, color: r.colors[i % 2]));
        }
        return;
      case _Shape.peony:
      case _Shape.ring:
      case _Shape.double:
        break;
    }
    final ring = r.shape == _Shape.ring || r.shape == _Shape.double;
    final n = ring ? 70 : (big ? 180 : 140);
    for (var i = 0; i < n; i++) {
      final a = ring ? i / n * tau : rand(0, tau);
      final v = radius * drag * (ring ? rand(0.97, 1.03) : math.sqrt(rand(0.15, 1)));
      add(math.cos(a) * v, math.sin(a) * v, r.colors[i % r.colors.length], rand(1.2, 1.9), 55 * k);
    }
    // Double anneau : un second, plus petit, d'une autre couleur.
    if (r.shape == _Shape.double) {
      for (var i = 0; i < 50; i++) {
        final a = i / 50 * tau + 0.06;
        final v = radius * drag * 0.55;
        add(math.cos(a) * v, math.sin(a) * v, r.colors[1 % r.colors.length], rand(1.2, 1.7), 55 * k);
      }
    }
  }
}
