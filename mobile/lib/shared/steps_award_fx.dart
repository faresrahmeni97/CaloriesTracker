import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Animation de l'objectif de pas, d'après celle de l'app Forme quand l'anneau Bouger se ferme :
/// l'anneau bleu ciel se trace pendant que le compteur de pas défile, sa tête incandescente sème des
/// étincelles ; à la fermeture il rebondit, une gerbe d'étincelles et une onde jaillissent, une comète
/// fait un tour d'honneur, puis la médaille arrive au centre (voir steps_award.dart).
/// Ensuite l'anneau respire doucement et quelques paillettes s'en échappent. Même moteur que le web
/// (steps-award-fx.ts).

/// Dégradé de l'anneau : la couleur des pas vers le bleu ciel, et le blanc bleuté de la tête.
class StepsSky {
  StepsSky._();
  static const color = Color(0xFF00C7BE);
  static const end = Color(0xFF64D2FF);
  static const hot = Color(0xFFE6F9FF);
}

const _sparks = [Color(0xFF64D2FF), Color(0xFF9EE6FF), Color(0xFF5FF0E6), Color(0xFFE6F9FF), Color(0xFFFFFFFF)];

/// Repères temporels (s).
const _drawFrom = 0.1;
const _close = 1.45;
const _lapTo = 2.3;

/// La médaille commence son entrée ; les textes arrivent juste après.
const stepsMedalAt = 1.7;
const stepsTextAt = 2.5;

const _tau = math.pi * 2;
const _top = -math.pi / 2;

double _clamp01(double v) => v.clamp(0.0, 1.0);
double _easeOutCubic(double x) => 1 - math.pow(1 - x, 3).toDouble();
double _easeInOutCubic(double x) => x < 0.5 ? 4 * x * x * x : 1 - math.pow(-2 * x + 2, 3) / 2;

class _Particle {
  _Particle(this.x, this.y, this.vx, this.vy, this.max, this.size, this.color, this.star, this.drag);
  double x, y, vx, vy;
  double life = 0;
  final double max, size, drag;
  final Color color;
  final bool star;
}

class StepsAwardEngine {
  StepsAwardEngine({required this.size, required this.steps, required this.unit, required this.format, this.onClose})
      : _w = size * 0.085,
        _r = size * 0.33;

  final double size;
  final double steps;
  final String unit;
  final String Function(num) format;
  final VoidCallback? onClose;
  final double _w, _r;
  final _rng = math.Random();
  List<_Particle> _particles = [];
  bool _closed = false;
  double _twinkleDebt = 0;

  double _rand(double a, double b) => a + _rng.nextDouble() * (b - a);
  Color _pick() => _sparks[_rng.nextInt(_sparks.length)];

  void reset() {
    _particles = [];
    _closed = false;
    _twinkleDebt = 0;
  }

  void render(Canvas canvas, double t, double dt, {bool still = false}) {
    canvas.save();
    canvas.translate(size / 2, size / 2);

    final progress = still ? 1.0 : _easeInOutCubic(_clamp01((t - _drawFrom) / (_close - _drawFrom)));
    if (!still && !_closed && t >= _close) {
      _closed = true;
      _burst();
      onClose?.call();
    }

    // Rebond de fermeture : un ressort amorti.
    final since = t - _close;
    final pop = still || since < 0 ? 0.0 : math.exp(-6 * since) * math.sin(12 * since);
    canvas.save();
    canvas.scale(1 + 0.12 * pop);
    _drawRing(canvas, progress, t, still);
    if (!still) {
      _drawHead(canvas, progress, t, dt);
      _drawLap(canvas, t);
    }
    canvas.restore();

    if (!still) {
      _drawFlash(canvas, t);
      _drawCounter(canvas, t);
      _ambient(t, dt);
      _stepParticles(canvas, dt);
    }
    canvas.restore();
  }

  Rect get _ringRect => Rect.fromCircle(center: Offset.zero, radius: _r);

  /// Piste, arc en dégradé, et halo qui respire une fois l'anneau fermé.
  void _drawRing(Canvas canvas, double progress, double t, bool still) {
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = _w;
    canvas.drawCircle(Offset.zero, _r, stroke..color = StepsSky.color.withValues(alpha: 0.2));
    if (progress <= 0.002) return;

    final sweep = progress * _tau;
    final shader = SweepGradient(
      colors: const [StepsSky.color, StepsSky.end, StepsSky.end],
      stops: [0, math.max(0.01, math.min(1, progress)), 1],
      transform: const GradientRotation(_top),
    ).createShader(_ringRect);

    // Halo : plus fort à la fermeture, puis une lente respiration.
    final breath = still
        ? 0.35
        : t < _close
            ? 0.25 * progress
            : 0.3 + 0.12 * math.sin((t - _close) * 2.4) + 0.5 * math.exp(-(t - _close) * 2.5);
    canvas.drawArc(
      _ringRect,
      _top,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = _w * 1.05
        ..blendMode = BlendMode.plus
        ..color = StepsSky.end.withValues(alpha: breath.clamp(0.0, 1.0))
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, _w * 0.8),
    );

    canvas.drawArc(
      _ringRect,
      _top,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = _w
        ..shader = shader,
    );

    // Extrémité : capuchon rond ombré qui passe par-dessus le départ, comme sur les anneaux Activité.
    final end = _top + sweep;
    final head = Offset(_r * math.cos(end), _r * math.sin(end));
    final shadowOffset = Offset(math.cos(end + math.pi / 2), math.sin(end + math.pi / 2)) * (_w * 0.12);
    canvas.drawCircle(
      head + shadowOffset,
      _w / 2,
      Paint()
        ..color = Colors.black.withValues(alpha: 0.55)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, _w * 0.18),
    );
    canvas.drawCircle(head, _w / 2, Paint()..color = StepsSky.end);
  }

  /// Tête incandescente pendant le tracé, qui sème des étincelles dans son sillage.
  void _drawHead(Canvas canvas, double progress, double t, double dt) {
    if (t < _drawFrom || t > _close + 0.15 || progress <= 0.002) return;
    final a = _top + progress * _tau;
    final p = Offset(_r * math.cos(a), _r * math.sin(a));
    final fade = t > _close ? 1 - (t - _close) / 0.15 : math.min(1.0, (t - _drawFrom) / 0.2);

    canvas.drawCircle(
      p,
      _w * 1.6,
      Paint()
        ..blendMode = BlendMode.plus
        ..shader = RadialGradient(
          colors: [
            StepsSky.hot.withValues(alpha: 0.95 * fade),
            StepsSky.end.withValues(alpha: 0.55 * fade),
            StepsSky.end.withValues(alpha: 0),
          ],
          stops: const [0, 0.35, 1],
        ).createShader(Rect.fromCircle(center: p, radius: _w * 1.6)),
    );

    // Plus la tête va vite (milieu du tracé), plus elle sème.
    final speed = math.sin(math.pi * _clamp01((t - _drawFrom) / (_close - _drawFrom)));
    final count = (dt * 160 * (0.3 + speed)).round();
    final k = size / 400;
    for (var i = 0; i < count; i++) {
      final back = a - math.pi / 2 + _rand(-0.5, 0.5);
      final v = _rand(20, 90) * k;
      _particles.add(_Particle(
        p.dx + _rand(-_w, _w) * 0.35,
        p.dy + _rand(-_w, _w) * 0.35,
        math.cos(back) * v,
        math.sin(back) * v,
        _rand(0.3, 0.7),
        _rand(0.8, 2) * k,
        _pick(),
        false,
        3,
      ));
    }
  }

  /// Gerbe de fermeture : des étincelles partent de tout l'anneau, vers l'extérieur surtout.
  void _burst() {
    final k = size / 400;
    for (var i = 0; i < 200; i++) {
      final a = _rand(0, _tau);
      final rr = _r + _rand(-_w / 2, _w / 2);
      final outward = _rng.nextDouble() < 0.82 ? 1.0 : -0.45;
      final v = _rand(60, 360) * k * outward;
      final tangent = _rand(-50, 50) * k;
      _particles.add(_Particle(
        rr * math.cos(a),
        rr * math.sin(a),
        math.cos(a) * v - math.sin(a) * tangent,
        math.sin(a) * v + math.cos(a) * tangent,
        _rand(0.6, 1.5),
        _rand(1, 2.6) * k,
        _pick(),
        _rng.nextDouble() < 0.25,
        _rand(1.8, 3),
      ));
    }
  }

  /// Éclair blanc bleuté et onde de choc à la fermeture.
  void _drawFlash(Canvas canvas, double t) {
    final since = t - _close;
    if (since < 0 || since > 0.9) return;
    final flash = math.exp(-since * 7);
    final outer = _r + _w * 3;
    final inner = (_r - _w * 2) / outer;
    canvas.drawCircle(
      Offset.zero,
      outer,
      Paint()
        ..blendMode = BlendMode.plus
        ..shader = RadialGradient(
          colors: [StepsSky.end.withValues(alpha: 0), StepsSky.hot.withValues(alpha: 0.55 * flash), StepsSky.end.withValues(alpha: 0)],
          stops: [inner, (inner + 1) / 2, 1],
        ).createShader(Rect.fromCircle(center: Offset.zero, radius: outer)),
    );

    final k = _easeOutCubic(since / 0.9);
    canvas.drawCircle(
      Offset.zero,
      _r + k * size * 0.2,
      Paint()
        ..style = PaintingStyle.stroke
        ..blendMode = BlendMode.plus
        ..strokeWidth = _w * 0.5 * (1 - k) + 0.5
        ..color = StepsSky.end.withValues(alpha: (1 - k) * 0.7),
    );
  }

  /// Tour d'honneur : une comète blanche file autour de l'anneau fermé en ralentissant.
  void _drawLap(Canvas canvas, double t) {
    if (t < _close || t > _lapTo) return;
    final k = (t - _close) / (_lapTo - _close);
    final head = _top + _tau * _easeOutCubic(k);
    final fade = math.sin(math.pi * math.min(1.0, k * 1.15));
    const tail = 26;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..blendMode = BlendMode.plus;
    for (var i = tail; i > 0; i--) {
      final f = 1 - i / tail;
      paint
        ..color = (i < 4 ? StepsSky.hot : StepsSky.end).withValues(alpha: (fade * f * f * 0.9).clamp(0.0, 1.0))
        ..strokeWidth = _w * (0.25 + 0.4 * f);
      canvas.drawArc(_ringRect, head - i * 0.045, 0.045, false, paint);
    }
  }

  /// Compteur de pas au centre pendant le tracé ; il s'efface quand la médaille arrive.
  void _drawCounter(Canvas canvas, double t) {
    final out = _clamp01((t - (stepsMedalAt - 0.2)) / 0.25);
    if (out >= 1) return;
    final value = steps * _easeOutCubic(_clamp01((t - _drawFrom) / (_close - _drawFrom)));
    final alpha = math.min(1.0, t / 0.25) * (1 - out);
    final scale = 1 - 0.25 * out;

    canvas.save();
    canvas.scale(scale);
    _text(canvas, format(value.round()), size * 0.1, FontWeight.w800, Colors.white.withValues(alpha: alpha), -size * 0.012);
    _text(canvas, unit.toUpperCase(), size * 0.036, FontWeight.w700, StepsSky.end.withValues(alpha: alpha), size * 0.07);
    canvas.restore();
  }

  void _text(Canvas canvas, String text, double fontSize, FontWeight weight, Color color, double y) {
    final tp = TextPainter(
      text: TextSpan(text: text, style: TextStyle(fontSize: fontSize, fontWeight: weight, color: color, letterSpacing: fontSize > 20 ? -0.5 : 0.5)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(-tp.width / 2, y - tp.height / 2));
  }

  /// Après le tour d'honneur, quelques paillettes s'échappent de l'anneau.
  void _ambient(double t, double dt) {
    if (t < _lapTo) return;
    final k = size / 400;
    _twinkleDebt += dt * 7;
    while (_twinkleDebt >= 1) {
      _twinkleDebt -= 1;
      final a = _rand(0, _tau);
      final rr = _r + _rand(-_w, _w * 1.5);
      final v = _rand(6, 20) * k;
      _particles.add(_Particle(
        rr * math.cos(a),
        rr * math.sin(a),
        math.cos(a) * v,
        math.sin(a) * v - 6 * k,
        _rand(0.9, 1.8),
        _rand(1.2, 2.4) * k,
        _pick(),
        _rng.nextDouble() < 0.6,
        0.5,
      ));
    }
  }

  void _stepParticles(Canvas canvas, double dt) {
    final paint = Paint()..blendMode = BlendMode.plus;
    final alive = <_Particle>[];
    for (final p in _particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      final damp = math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      final k = p.life / p.max;
      // Les paillettes s'allument puis s'éteignent ; les étincelles faiblissent en continu.
      final alpha = p.star ? math.sin(math.pi * k) : 1 - k * k;
      paint.color = p.color.withValues(alpha: alpha.clamp(0.0, 1.0));
      if (p.star) {
        canvas.drawPath(_star(p.x, p.y, p.size * 2.6 * (0.6 + 0.4 * math.sin(math.pi * k))), paint);
      } else {
        canvas.drawCircle(Offset(p.x, p.y), p.size * (1 - 0.5 * k), paint);
      }
      alive.add(p);
    }
    _particles = alive;
  }

  /// Étoile à quatre branches effilées.
  Path _star(double x, double y, double s) {
    final n = s * 0.18;
    return Path()
      ..moveTo(x, y - s)
      ..quadraticBezierTo(x + n, y - n, x + s, y)
      ..quadraticBezierTo(x + n, y + n, x, y + s)
      ..quadraticBezierTo(x - n, y + n, x - s, y)
      ..quadraticBezierTo(x - n, y - n, x, y - s)
      ..close();
  }
}
