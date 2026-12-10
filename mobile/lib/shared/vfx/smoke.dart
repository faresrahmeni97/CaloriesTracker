import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

class _Puff {
  _Puff({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.rot,
    required this.spin,
    required this.size,
    required this.alpha,
    required this.max,
    required this.color,
    required this.variant,
    required this.idle,
    required this.bright,
  });

  double x, y, vx, vy, rot;
  final double spin, alpha, max;

  /// Longueur de la mèche (sa largeur en fait la moitié).
  final double size;
  double life = 0;
  final Color color;
  final int variant;

  /// Bouffée d'entretien (après coup) : apparaît et disparaît en douceur.
  final bool idle;

  /// Reflet clair (fusion additive).
  final bool bright;

  /// Tourbillon du champ de bruit, recalculé une image sur deux.
  double curlX = 0, curlY = 0;
}

const _start = top + 0.45;
const _from = 0.12;
const _draw = 0.9;

/// Fumée (défis de la semaine) : une tête incandescente fait le tour en semant des mèches de fumée qui
/// s'enroulent sur elles-mêmes (champ de bruit sans divergence, comme un fluide), puis l'anneau de
/// fumée se dissipe lentement. Ensuite, de fines volutes l'entretiennent, plus discrètes.
class SmokeScene implements Scene {
  SmokeScene(this.kit, List<FxColors> stops)
      : r = kit.s * 0.3,
        band = kit.s * 0.06,
        tones = [for (final f in [0.0, 0.33, 0.66, 1.0]) paletteAt(stops, f)] {
    for (var v = 0; v < puffVariants; v++) {
      puffSprite(v);
    }
    for (final t in tones) {
      glowSprite(t.color);
      glowSprite(t.hot, 0.3);
    }
  }

  final Kit kit;
  final double r, band;
  final List<FxColors> tones;
  @override
  final double hitAt = _from + _draw;
  @override
  final double textAt = _from + _draw + 0.15;
  List<_Puff> _puffs = [];
  double _last = _start;
  double _debt = 0;
  int _frameNo = 0;

  FxColors _tone(double a) {
    final f = (((a - _start) % tau) + tau) % tau / tau;
    return tones[math.min(3, (f * 4).floor())];
  }

  @override
  void render(Canvas canvas, double t, double dt) {
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    final u = clamp01((t - _from) / _draw);
    final head = _start + tau * easeOutCubic(u * 0.85 + u * u * 0.15);
    if (t >= _from && u < 1) _emit(_last, head);
    _last = head;
    if (t > hitAt + 0.5) _idle(dt);

    // Une passe par texture et par mode de fusion : corps en fusion normale (la fumée sature dans sa
    // couleur sans virer au blanc), reflets clairs en fusion additive.
    final f = 7 / kit.s;
    final xf = List.generate(puffVariants * 2, (_) => <RSTransform>[]);
    final cols = List.generate(puffVariants * 2, (_) => <Color>[]);
    final alive = <_Puff>[];
    final odd = _frameNo++ & 1;
    for (var i = 0; i < _puffs.length; i++) {
      final p = _puffs[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      // Champ de rotationnel : les volutes tournent sur elles-mêmes sans se tasser.
      // Il varie lentement : une moitié des volutes le recalcule à chaque image, l'autre à la suivante.
      if ((i & 1) == odd || p.life == dt) {
        final x = (p.x - cx) * f, y = (p.y - cy) * f, z = t * 0.35;
        const e = 0.05;
        p.curlX = (noise3(x, y + e, z) - noise3(x, y - e, z)) / (2 * e);
        p.curlY = -(noise3(x + e, y, z) - noise3(x - e, y, z)) / (2 * e);
      }
      final swirl = 15 * k;
      final d = math.exp(-1.6 * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += (p.vx + p.curlX * swirl) * dt;
      p.y += (p.vy + p.curlY * swirl) * dt;
      p.rot += p.spin * dt;
      final lk = p.life / p.max;
      final a = p.idle ? math.sin(math.pi * lk) : clamp01(p.life / 0.1) * (1 - clamp01((lk - 0.45) / 0.55));
      final size = p.size * (1 + 0.45 * easeOutCubic(lk));
      if (a * p.alpha > 0.004) {
        final g = p.variant + (p.bright ? puffVariants : 0);
        xf[g].add(RSTransform.fromComponents(rotation: p.rot, scale: size / 64, anchorX: 32, anchorY: 16, translateX: p.x, translateY: p.y));
        cols[g].add(withAlpha(p.color, a * p.alpha));
      }
      alive.add(p);
    }
    _puffs = alive;
    for (var g = 0; g < puffVariants * 2; g++) {
      if (xf[g].isEmpty) continue;
      final img = puffSprite(g % puffVariants);
      canvas.drawAtlas(
        img,
        xf[g],
        List.filled(xf[g].length, Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble())),
        cols[g],
        // modulate est symétrique (couleur × texture blanche) : même résultat quel que soit le moteur de rendu.
        BlendMode.modulate,
        null,
        Paint()
          ..blendMode = g >= puffVariants ? BlendMode.plus : BlendMode.srcOver
          ..filterQuality = FilterQuality.low,
      );
    }

    // Tête incandescente pendant le tracé.
    final fade = u < 1 ? clamp01((t - _from) / 0.1) : 1 - clamp01((t - hitAt) / 0.25);
    if (fade > 0) {
      final tone = _tone(head);
      for (var s = 7; s >= 0; s--) {
        final a = head - s * 0.05, g = 1 - s / 8;
        final x = cx + r * math.cos(a), y = cy + r * math.sin(a);
        blit(canvas, glowSprite(tone.color), x, y, band * 3.4 * (0.5 + 0.5 * g), 0.4 * g * fade);
        blit(canvas, glowSprite(tone.hot, 0.3), x, y, band * 1.9 * g, 0.85 * g * fade);
      }
    }
  }

  /// Sème des mèches tout le long de l'arc parcouru depuis l'image précédente (pas de trous à vitesse élevée).
  void _emit(double from, double to) {
    final cx = kit.cx, cy = kit.cy, k = kit.k, s = kit.s;
    for (var a = from; a < to; a += 0.03) {
      final tone = _tone(a);
      for (var layer = 0; layer < 2; layer++) {
        final bright = layer == 1;
        final rr = r + rand(-band, band) * (bright ? 0.5 : 1), out = rand(-6, 13) * k;
        _puffs.add(_Puff(
          x: cx + rr * math.cos(a),
          y: cy + rr * math.sin(a),
          vx: math.cos(a) * out,
          vy: math.sin(a) * out,
          // Dans le sens de la course, un peu de travers : la fumée file derrière la tête.
          rot: a + math.pi / 2 + rand(-0.7, 0.7),
          spin: rand(-0.9, 0.9),
          size: s * (bright ? rand(0.1, 0.16) : rand(0.16, 0.26)),
          alpha: bright ? 0.16 : 0.34,
          max: rand(2.4, 3.3),
          color: bright ? Color.lerp(tone.color, tone.hot, 0.55)! : tone.color,
          variant: math.Random().nextInt(puffVariants),
          idle: false,
          bright: bright,
        ));
      }
    }
  }

  /// Après la dissipation, l'anneau reste habité de volutes plus légères.
  void _idle(double dt) {
    final k = kit.k, s = kit.s;
    _debt += dt * 34;
    while (_debt >= 1) {
      _debt -= 1;
      final a = rand(0, tau), rr = r + rand(-band, band), out = rand(-6, 12) * k;
      _puffs.add(_Puff(
        x: kit.cx + rr * math.cos(a),
        y: kit.cy + rr * math.sin(a),
        vx: math.cos(a) * out,
        vy: math.sin(a) * out,
        rot: a + math.pi / 2 + rand(-0.8, 0.8),
        spin: rand(-0.6, 0.6),
        size: s * rand(0.16, 0.24),
        alpha: 0.18,
        max: rand(2, 3),
        color: _tone(a).color,
        variant: math.Random().nextInt(puffVariants),
        idle: true,
        bright: false,
      ));
    }
  }
}
