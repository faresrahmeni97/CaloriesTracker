import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'scene.dart';

const _pop = 2.35;

/// Éclipse (Supernova, Feu, Constellation) : un éclat au centre s'ouvre en un disque sombre cerclé de lumière,
/// d'où jaillit une couronne d'étincelles fines comme des cheveux ; elle grandit, puis tout explose vers
/// l'écran en traînées. Restent des poussières qui scintillent (ou des braises qui montent, pour le feu).
class EclipseScene implements Scene {
  EclipseScene(this.kit, List<FxColors> stops, {this.power = 3, this.embers = false})
      : r = kit.s * 0.21,
        // Surtout du blanc, des pointes de couleur : c'est ce qui donne l'éclat de la couronne.
        palette = [Colors.white, Colors.white, ...stops.map((s) => s.hot), ...stops.map((s) => s.color)],
        rim = Color.lerp(Colors.white, stops.first.hot, 0.4)!,
        glow = stops.first.glow,
        disc = Color.lerp(const Color(0xFF07090C), stops.first.glow, 0.07)! {
    glowSprite(rim, 0.25);
    for (final c in palette) {
      glowSprite(c, 0.3);
    }
  }

  final Kit kit;
  final int power;
  final bool embers;
  final double r;
  final List<Color> palette;
  final Color rim, glow, disc;
  @override
  final double hitAt = _pop;
  @override
  final double textAt = _pop + 0.15;
  List<Particle> _sparks = [];
  List<Particle> _dust = [];
  final _batch = StreakBatch();
  bool _popped = false;
  double _debt = 0, _dustDebt = 0;

  double _radius(double t) {
    if (t < 0.3) return 0;
    return r * (0.3 + 0.7 * easeOutCubic((t - 0.3) / 0.45)) * (1 + 0.16 * clamp01((t - 0.75) / (_pop - 0.75)));
  }

  @override
  void render(Canvas canvas, double t, double dt) {
    final cx = kit.cx, cy = kit.cy, k = kit.k, s = kit.s;
    final c = Offset(cx, cy);
    final rr = _radius(t);
    final since = t - _pop;
    if (since >= 0 && !_popped) {
      _popped = true;
      _explode(rr);
    }
    // Après l'explosion, le disque s'ouvre et s'efface.
    final open = since > 0 ? easeOutCubic(since / 0.5) : 0.0;
    final discR = rr * (1 + open * 5);
    final discA = 1 - clamp01(since / 0.45);

    // Éclat initial.
    final flash = t < 0.9 ? math.sin(math.pi * clamp01((t - 0.2) / 0.7)) : 0.0;
    if (flash > 0) blit(canvas, glowSprite(rim, 0.25), cx, cy, s * 0.55 * flash, flash);

    // Couronne : un halo large autour du disque.
    if (rr > 0 && discA > 0) {
      final outer = rr * 2.6;
      final inner = rr * 0.9 / outer;
      canvas.drawCircle(
        c,
        outer,
        Paint()
          ..blendMode = BlendMode.plus
          ..shader = ui.Gradient.radial(
            c,
            outer,
            [Colors.transparent, withAlpha(rim, 0.55 * discA), withAlpha(glow, 0.4 * discA), withAlpha(glow, 0.12 * discA), withAlpha(glow, 0)],
            [0, inner, inner + (1 - inner) * 0.12, inner + (1 - inner) * 0.4, 1],
          ),
      );
    }

    // Émission des étincelles depuis le bord du disque.
    if (rr > 0 && since < 0) {
      final ramp = clamp01((t - 0.35) / 0.4);
      _debt += dt * (2200 + 500 * power) * ramp;
      while (_debt >= 1) {
        _debt -= 1;
        final a = rand(0, tau), dir = a + rand(-0.22, 0.22);
        final v = rand(40, 300) * k * (chance() < 0.12 ? 1.8 : 1);
        final d = rr + rand(-1, 3);
        _sparks.add(Particle(
          x: cx + d * math.cos(a),
          y: cy + d * math.sin(a),
          vx: math.cos(dir) * v,
          vy: math.sin(dir) * v,
          drag: 1.3,
          max: rand(0.25, 0.9),
          size: 0.11,
          color: pick(palette),
        ));
      }
    }

    _sparks = stepParticles(_sparks, dt);
    for (final p in _sparks) {
      // La traînée suit la vitesse : longue quand ça fuse, courte quand ça ralentit.
      _batch.add(p.color, 1 - p.life / p.max, p.x, p.y, p.x - p.vx * p.size, p.y - p.vy * p.size);
    }
    _batch.flush(canvas, math.max(0.7, 0.95 * k));

    // Disque sombre et cerclage lumineux.
    if (rr > 0 && discA > 0) {
      canvas.drawCircle(c, discR, Paint()..color = withAlpha(disc, 0.96 * discA));
      for (final (w, a, col) in [(26 * k, 0.1, glow), (9 * k, 0.32, glow), (2.2 * k, 0.95, rim)]) {
        canvas.drawCircle(c, discR, stroke(col, w, alpha: a * discA));
      }
    }

    _ambient(canvas, t, dt);
  }

  /// L'explosion : toutes les étincelles sont projetées vers l'écran, et une nuée jaillit du disque.
  void _explode(double rr) {
    final cx = kit.cx, cy = kit.cy, k = kit.k;
    for (final p in _sparks) {
      final a = math.atan2(p.y - cy, p.x - cx);
      p
        ..vx += math.cos(a) * 520 * k
        ..vy += math.sin(a) * 520 * k
        ..max = p.life + rand(0.5, 1.2)
        ..drag = 2.2
        ..size = 0.06;
    }
    final n = 1400 + 300 * power;
    for (var i = 0; i < n; i++) {
      final a = rand(0, tau), d = rr * math.sqrt(chance()) * 1.2, v = rand(250, 1500) * k;
      _sparks.add(Particle(
        x: cx + d * math.cos(a),
        y: cy + d * math.sin(a),
        vx: math.cos(a) * v,
        vy: math.sin(a) * v,
        drag: 2.4,
        max: rand(0.8, 2),
        size: 0.055,
        color: pick(palette),
      ));
    }
  }

  /// Après l'explosion : poussières qui scintillent, ou braises qui montent.
  void _ambient(Canvas canvas, double t, double dt) {
    final k = kit.k;
    if (t > _pop + 0.6) {
      _dustDebt += dt * 26;
      while (_dustDebt >= 1) {
        _dustDebt -= 1;
        _dust.add(Particle(
          x: rand(0, kit.w),
          y: rand(0, kit.h),
          vx: rand(-6, 6) * k,
          vy: embers ? rand(-40, -14) * k : rand(-6, 6) * k,
          max: rand(1.2, 2.6),
          size: rand(2, 5) * k,
          color: pick(palette),
        ));
      }
    }
    _dust = stepParticles(_dust, dt);
    for (final p in _dust) {
      final a = math.sin(math.pi * p.life / p.max) * (0.5 + 0.5 * math.sin(p.tw + p.life * 7));
      blit(canvas, glowSprite(p.color, 0.3), p.x, p.y, p.size * 2.5, a * 0.9);
    }
  }
}
