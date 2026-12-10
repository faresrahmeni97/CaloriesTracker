import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

class _Ring {
  _Ring(this.r, this.band, this.fx, this.start);
  final double r, band, start;
  final FxColors fx;
}

/// Soie (objectifs du jour) : une comète incandescente trace l'anneau ; derrière elle, des fils torsadés
/// s'enroulent dans la bande, ceux de devant brillent, ceux de derrière s'estompent, et des paillettes
/// s'échappent. Une fois fermé, l'anneau continue de tourner doucement.
/// Ruban (records de pas) : comète plus grosse, un tour et demi, et un large ruban translucide.
/// Plusieurs objectifs atteints d'un coup : un anneau par objectif, chacun dans sa couleur, en décalé.
class SilkScene implements Scene {
  SilkScene(this.kit, List<FxColors> colors, {this.ribbon = false}) {
    final s = kit.s;
    final n = colors.length;
    final outer = s * (n == 1 ? 0.3 : 0.34);
    final gap = n == 1 ? 0.0 : math.min(s * 0.075, (s * 0.2) / (n - 1));
    final band = n == 1 ? s * (ribbon ? 0.13 : 0.11) : gap * 0.9;
    _rings = [for (var i = 0; i < n; i++) _Ring(outer - i * gap, band, colors[i], 0.15 + i * 0.12)];
    strands = n == 1 ? (ribbon ? 11 : 9) : math.max(5, 9 - n);
    draw = ribbon ? 1.35 : 0.95;
    turns = ribbon ? 1.4 : 1;
    hitAt = _rings.last.start + draw / turns;
    textAt = hitAt - 0.15;
    // Lutins préparés d'avance : aucune image ne saute au premier passage.
    for (final fx in colors) {
      glowSprite(fx.hot, 0.28);
      glowSprite(fx.color);
      starSprite(fx.hot);
    }
    starSprite(Colors.white);
  }

  final Kit kit;
  final bool ribbon;
  late final List<_Ring> _rings;
  late final int strands;
  late final double draw, turns;
  @override
  late final double hitAt;
  @override
  late final double textAt;
  List<Particle> _glitter = [];
  final _closed = <int>{};
  double _debt = 0;

  @override
  void render(Canvas canvas, double t, double dt) {
    for (var i = 0; i < _rings.length; i++) {
      _ring(canvas, _rings[i], i, t, dt);
    }
    _ambient(t, dt);
    _glitter = stepParticles(_glitter, dt);
    for (final p in _glitter) {
      final k = p.life / p.max;
      final tw = 0.55 + 0.45 * math.sin(p.tw + p.life * 11);
      blit(canvas, starSprite(p.color), p.x, p.y, p.size * (0.6 + 0.4 * math.sin(math.pi * k)), math.sin(math.pi * k) * tw);
    }
  }

  void _ring(Canvas canvas, _Ring ring, int i, double t, double dt) {
    if (t < ring.start) return;
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    final r = ring.r, band = ring.band, fx = ring.fx;
    final u = clamp01((t - ring.start) / draw);
    // La tête part vite et ralentit en fin de tour, comme un geste lancé.
    final p = easeInOutCubic(u) * 0.35 + easeOutCubic(u) * 0.65;
    final after = math.max(0.0, t - ring.start - draw);
    final spin = 0.35 * after + 0.25 * (1 - math.exp(-after * 2));
    final headA = top + p * turns * tau + spin;
    final len = math.min(tau, p * turns * tau);
    final tailA = headA - len;
    final since = t - (ring.start + draw / turns);

    if (since >= 0 && !_closed.contains(i)) {
      _closed.add(i);
      _burst(ring);
    }
    final flash = since >= 0 ? math.exp(-since * 4) : 0.0;

    // Halo de la bande : deux larges traits très légers.
    for (final (w, a) in [(band * 2.2, 0.035), (band * 1.1, 0.06)]) {
      strokeArc(canvas, cx, cy, r, tailA, headA, stroke(fx.glow, w, alpha: a * (1 + flash * 2.5)));
    }

    // Ruban translucide derrière la tête : une seule bande effilée sous un dégradé conique.
    final headFade = ribbon ? 1 - clamp01((t - ring.start - draw) / 0.5) : 1 - clamp01(since / 0.35);
    if (ribbon && headFade > 0) {
      final l = math.min(2.2, headA - tailA);
      if (l > 0.05) {
        final path = Path();
        const steps = 28;
        double width(double u) => band * (0.5 + 0.6 * u) * math.sqrt(math.max(0, 1 - (u > 0.82 ? math.pow((u - 0.82) / 0.18, 2) : 0)));
        for (var j = 0; j <= steps; j++) {
          final u = j / steps, a = headA - l + u * l, w = width(u);
          final o = Offset(cx + (r + w) * math.cos(a), cy + (r + w) * math.sin(a));
          j == 0 ? path.moveTo(o.dx, o.dy) : path.lineTo(o.dx, o.dy);
        }
        for (var j = steps; j >= 0; j--) {
          final u = j / steps, a = headA - l + u * l, w = width(u);
          path.lineTo(cx + (r - w) * math.cos(a), cy + (r - w) * math.sin(a));
        }
        path.close();
        // Le dégradé conique part de la queue (transparent) jusqu'à la tête (vive).
        final from = headA - l;
        canvas.drawPath(
          path,
          Paint()
            ..blendMode = BlendMode.plus
            ..shader = ui.Gradient.sweep(
              Offset(cx, cy),
              [withAlpha(fx.color, 0), withAlpha(fx.color, 0.38 * headFade), withAlpha(fx.hot, 0.55 * headFade)],
              [0, 0.85, 1],
              TileMode.clamp,
              0,
              l,
              // Skia veut des angles croissants depuis 0 : on tourne le dégradé plutôt que ses bornes.
              (Matrix4.translationValues(cx, cy, 0)
                    ..multiply(Matrix4.rotationZ(from))
                    ..multiply(Matrix4.translationValues(-cx, -cy, 0)))
                  .storage,
            ),
        );
      }
    }

    // Fils torsadés : chacun ondule à travers la bande ; devant (cos > 0) vif, derrière estompé.
    const step = 0.035;
    final front = Color.lerp(fx.color, fx.hot, 0.35)!;
    final glowP = stroke(fx.glow, math.max(1, 3.2 * k), alpha: 0.12);
    final backP = stroke(fx.color, math.max(0.8, 1.1 * k), alpha: 0.3 + 0.2 * flash);
    final foreP = stroke(front, math.max(1, 1.5 * k), alpha: 0.9);
    for (var j = 0; j < strands; j++) {
      final phase = (j / strands) * tau;
      // Chaque fil a son propre pas d'enroulement et sa propre amplitude : un treillis de longues courbes.
      final wind = 2 + (j % 3) * 0.45 + (j % 2) * 0.2;
      final reach = 0.55 + (0.45 * ((j * 7) % 5)) / 4;
      final back = Path(), fore = Path();
      double? px, py;
      for (var a = tailA; a <= headA + 1e-6; a += step) {
        final along = headA - a;
        final spread = 1 + (ribbon ? 1.1 : 0.5) * math.exp(-along * 3) * headFade;
        final w = wind * a + phase + t * 0.7;
        final off = (band / 2) * reach * math.sin(w) * spread;
        final x = cx + (r + off) * math.cos(a), y = cy + (r + off) * math.sin(a);
        if (px != null) {
          final path = math.cos(w) > 0 ? fore : back;
          path
            ..moveTo(px, py!)
            ..lineTo(x, y);
        }
        px = x;
        py = y;
      }
      canvas
        ..drawPath(fore, glowP)
        ..drawPath(back, backP)
        ..drawPath(fore, foreP);
    }

    // Comète : tête blanche et traînée qui s'amenuise.
    if (headFade > 0) {
      final size = band * (ribbon ? 4.2 : 3.2);
      final core = glowSprite(fx.hot, 0.28), halo = glowSprite(fx.color);
      for (var s = 9; s >= 0; s--) {
        final a = headA - s * 0.045;
        if (a < tailA) continue;
        final f = 1 - s / 10;
        final x = cx + r * math.cos(a), y = cy + r * math.sin(a);
        blit(canvas, halo, x, y, size * (0.5 + 0.6 * f), 0.35 * f * headFade);
        blit(canvas, core, x, y, size * 0.55 * f, 0.9 * f * headFade);
      }
      // Paillettes semées dans le sillage.
      if (t < ring.start + draw) {
        final count = (dt * (ribbon ? 190 : 140) + chance()).floor();
        for (var c = 0; c < count; c++) {
          final a = headA - rand(0, 0.25), rr = r + rand(-band, band), out = rand(-15, 35) * k;
          _glitter.add(Particle(
            x: cx + rr * math.cos(a),
            y: cy + rr * math.sin(a),
            vx: math.cos(a) * out - math.sin(a) * 20 * k,
            vy: math.sin(a) * out + math.cos(a) * 20 * k,
            drag: 1.2,
            max: rand(0.8, 2.2),
            size: rand(5, 11) * k,
            color: chance() < 0.6 ? Colors.white : fx.hot,
          ));
        }
      }
    }
  }

  /// À la fermeture : une poignée de paillettes s'envole de tout l'anneau.
  void _burst(_Ring ring) {
    final k = kit.k;
    for (var i = 0; i < 46; i++) {
      final a = rand(0, tau), rr = ring.r + rand(-ring.band, ring.band), v = rand(20, 90) * k;
      _glitter.add(Particle(
        x: kit.cx + rr * math.cos(a),
        y: kit.cy + rr * math.sin(a),
        vx: math.cos(a) * v,
        vy: math.sin(a) * v,
        drag: 1.5,
        max: rand(0.9, 2),
        size: rand(5, 12) * k,
        color: chance() < 0.5 ? Colors.white : ring.fx.hot,
      ));
    }
  }

  /// Après coup, quelques paillettes continuent de s'échapper de l'anneau.
  void _ambient(double t, double dt) {
    if (t < hitAt) return;
    final k = kit.k;
    _debt += dt * 18 * _rings.length;
    while (_debt >= 1) {
      _debt -= 1;
      final ring = pick(_rings);
      final a = rand(0, tau), rr = ring.r + rand(-ring.band * 1.5, ring.band * 1.5), v = rand(4, 16) * k;
      _glitter.add(Particle(
        x: kit.cx + rr * math.cos(a),
        y: kit.cy + rr * math.sin(a),
        vx: math.cos(a) * v,
        vy: math.sin(a) * v,
        max: rand(1, 2.2),
        size: rand(4, 9) * k,
        color: chance() < 0.5 ? Colors.white : ring.fx.hot,
      ));
    }
  }
}
