import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/api/models.dart';
import '../core/theme.dart';

/// Décor animé de la célébration d'un trophée, propre à chaque famille (plein écran) :
///
/// steps        deux marcheurs laissent des empreintes lumineuses qui montent jusqu'à la médaille ;
/// activity     un brasier au bas de l'écran, des braises qui montent, la chaleur qui pulse ;
/// nutrition    les trois anneaux (calories, protéines, fibres) se ferment autour de la médaille et
///              lâchent feuilles et gouttes ;
/// weight       la légèreté : des bulles irisées montent et éclatent ;
/// consistency  un calendrier de pastilles s'allume jour après jour autour de la médaille, puis une onde.
///
/// Partout, une fine poussière d'or scintille.
typedef CelebrationKind = AchievementCategory;

class MedalGeom {
  const MedalGeom(this.x, this.y, this.r);
  final double x, y, r;
}

enum _Shape { dot, leaf, drop, bubble, ember }

class _P {
  _P({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.life,
    required this.size,
    required this.color,
    required this.shape,
    required this.glow,
    this.vr = 0,
    this.wobble = 0,
  })  : max = life,
        rot = _rand(0, _tau);

  double x, y, vx, vy, life, rot;
  final double max, size, vr, wobble;
  final Color color;
  final _Shape shape;
  final bool glow;
}

class _Print {
  _Print(this.x, this.y, this.angle, this.left, this.born);
  final double x, y, angle, born;
  final bool left;
}

const _tau = math.pi * 2;
final _gold = [hex('#fff1b8'), hex('#ffd76a'), hex('#e8b23a')];
final _embers = [hex('#fff1c4'), hex('#ffd23f'), hex('#ff9f0a'), hex('#ff5a1f')];
final _leaves = [hex('#7ddc00'), hex('#b8ff1f'), hex('#34c759'), hex('#a6ff00')];
final _nutrients = [
  (color: hex('#ff2a68'), hot: hex('#ffd6e3')),
  (color: hex('#b8ff1f'), hot: hex('#f3ffd0')),
  (color: hex('#2ee8ff'), hot: hex('#d6fbff')),
];
const _streak = 14;

final _rng = math.Random();
double _rand(double a, double b) => a + _rng.nextDouble() * (b - a);
T _pick<T>(List<T> l) => l[_rng.nextInt(l.length)];
double _clamp01(double v) => v.clamp(0.0, 1.0);
double _easeOutCubic(double x) => 1 - math.pow(1 - x, 3).toDouble();

class CelebrationFxEngine {
  CelebrationFxEngine(this.kind, this.medal);

  final CelebrationKind kind;
  final MedalGeom Function() medal;

  List<_P> _particles = [];
  List<_Print> _prints = [];
  final _fired = <String>{};
  double w = 0, h = 0;

  void reset() {
    _particles = [];
    _prints = [];
    _fired.clear();
  }

  /// Déclenche une fois un événement de la chronologie.
  bool _once(String key, double t, double at) {
    if (t < at || _fired.contains(key)) return false;
    _fired.add(key);
    return true;
  }

  Paint _fill(Color c, double a, {bool plus = false}) => Paint()
    ..color = c.withValues(alpha: a.clamp(0.0, 1.0))
    ..blendMode = plus ? BlendMode.plus : BlendMode.srcOver
    ..isAntiAlias = true;

  Paint _line(Color c, double a, double width, {bool plus = false}) => _fill(c, a, plus: plus)
    ..style = PaintingStyle.stroke
    ..strokeWidth = width
    ..strokeCap = StrokeCap.round;

  void render(Canvas canvas, Size size, double t, double dt, {bool still = false}) {
    w = size.width;
    h = size.height;
    final m = medal();

    switch (kind) {
      case AchievementCategory.steps:
        _steps(canvas, t, m, still);
      case AchievementCategory.activity:
        _activity(canvas, t, dt, m, still);
      case AchievementCategory.nutrition:
        _nutrition(canvas, t, m, still);
      case AchievementCategory.weight:
        _weight(canvas, t, dt, m, still);
      case AchievementCategory.consistency:
        _consistency(canvas, t, m, still);
      case AchievementCategory.challenge:
        break;
    }

    // Poussière d'or, pour toutes les familles.
    if (!still && _rng.nextDouble() < dt * 14) {
      final a = _rand(0, _tau);
      final d = _rand(m.r * 1.1, m.r * 2.4);
      _spawn(m.x + math.cos(a) * d, m.y + math.sin(a) * d, _rand(-6, 6), _rand(-22, -6), _rand(1.2, 2.6), _rand(0.8, 2), _pick(_gold), _Shape.dot, true);
    }
    _stepParticles(canvas, t, dt);
  }

  // ── Pas : empreintes ──────────────────────────────────────────────────

  void _steps(Canvas canvas, double t, MedalGeom m, bool still) {
    const count = 9;
    // Deux trajets en courbe, depuis les coins bas de l'écran jusque sous la médaille.
    for (final side in const [-1, 1]) {
      final p0 = Offset(m.x + side * w * 0.42, h + 30);
      final p1 = Offset(m.x + side * w * 0.46, m.y + m.r * 1.6);
      final p2 = Offset(m.x + side * m.r * 0.35, m.y + m.r * 1.18);
      for (var i = 0; i < count; i++) {
        final at = 0.12 + i * 0.17 + (side > 0 ? 0.08 : 0);
        if (!still && !_once('print$side$i', t, at)) continue;
        if (still && i < count - 4) continue;
        final u = i / (count - 1);
        final x = math.pow(1 - u, 2) * p0.dx + 2 * (1 - u) * u * p1.dx + u * u * p2.dx;
        final y = math.pow(1 - u, 2) * p0.dy + 2 * (1 - u) * u * p1.dy + u * u * p2.dy;
        final tx = 2 * (1 - u) * (p1.dx - p0.dx) + 2 * u * (p2.dx - p1.dx);
        final ty = 2 * (1 - u) * (p1.dy - p0.dy) + 2 * u * (p2.dy - p1.dy);
        final angle = math.atan2(ty, tx) + math.pi / 2;
        final left = i.isEven;
        final off = (left ? -1 : 1) * 9;
        final px = x + math.cos(angle) * off;
        final py = y + math.sin(angle) * off;
        _prints.add(_Print(px, py, angle, left, still ? t - 0.3 : t));
        for (var k = 0; k < 5; k++) {
          _spawn(px, py, _rand(-30, 30), _rand(-40, -5), _rand(0.4, 0.9), _rand(0.8, 1.8), hex('#1ff2df'), _Shape.dot, true);
        }
      }
    }

    // Arrivée : une couronne d'étincelles turquoise et or autour de la médaille.
    if (_once('arrive', t, 1.75)) _ring(m, 46, [hex('#1ff2df'), hex('#ccfff9'), ..._gold], 140, 360);

    _prints = _prints.where((p) => t - p.born < 2.2).toList();
    for (final p in _prints) {
      final age = t - p.born;
      final a = still ? 0.8 : math.min(1.0, age * 6) * _clamp01(1 - (age - 1.2) / 1);
      _foot(canvas, p, a);
    }
  }

  void _foot(Canvas canvas, _Print p, double alpha) {
    canvas.save();
    canvas.translate(p.x, p.y);
    canvas.rotate(p.angle + (p.left ? -0.12 : 0.12));
    canvas.scale(p.left ? -1 : 1, 1);
    for (final (blur, a) in const [(2.2, 0.18), (1.0, 0.9)]) {
      final paint = _fill(blur > 1 ? hex('#00b3a6') : hex('#7dffe6'), alpha * a, plus: true);
      canvas.save();
      canvas.translate(0, -5);
      canvas.rotate(0.12);
      canvas.drawOval(Rect.fromCenter(center: Offset.zero, width: 9.2 * blur, height: 14 * blur), paint);
      canvas.restore();
      canvas.drawOval(Rect.fromCenter(center: Offset(0.6, 7), width: 7.2 * blur, height: 6.4 * blur), paint);
    }
    canvas.restore();
  }

  // ── Activité : brasier et braises ─────────────────────────────────────

  void _activity(Canvas canvas, double t, double dt, MedalGeom m, bool still) {
    // Foyer au bas de l'écran, qui respire.
    final pulse = 0.85 + 0.15 * math.sin(t * 5.3) * math.sin(t * 2.1);
    final c = Offset(m.x, h + 40);
    final radius = h * 0.55 * pulse;
    canvas.drawRect(
      Rect.fromLTWH(0, 0, w, h),
      Paint()
        ..shader = RadialGradient(
          colors: const [Color(0x8CFFBE3C), Color(0x47FF6414), Color(0x00FF2800)],
          stops: const [0, 0.35, 1],
        ).createShader(Rect.fromCircle(center: c, radius: radius))
        ..color = Colors.white.withValues(alpha: still ? 1 : _clamp01(t * 2))
        ..blendMode = BlendMode.plus,
    );

    // Chaleur autour de la médaille.
    final hr = Rect.fromCircle(center: Offset(m.x, m.y), radius: m.r * 1.9);
    canvas.drawRect(
      hr,
      Paint()
        ..shader = RadialGradient(
          colors: [const Color(0xFFFF8C1E).withValues(alpha: 0.3 * pulse), const Color(0x00FF5000)],
          stops: [(m.r * 0.8) / (m.r * 1.9), 1],
        ).createShader(hr)
        ..blendMode = BlendMode.plus,
    );

    // Braises qui montent en ondulant.
    final rate = still ? 0.0 : 70.0;
    final n = (rate * dt + _rng.nextDouble() * 0.5).round();
    for (var i = 0; i < n; i++) {
      _spawn(m.x + _rand(-0.5, 0.5) * w * (0.4 + _rng.nextDouble() * 0.6), h + 10, _rand(-15, 15), _rand(-280, -120), _rand(1.6, 3.2), _rand(1, 3.2), _pick(_embers), _Shape.ember, true, wobble: _rand(1, 3));
    }
    if (still && _particles.isEmpty) {
      for (var i = 0; i < 60; i++) {
        _spawn(_rand(0, w), _rand(h * 0.3, h), 0, 0, 1, _rand(1, 3), _pick(_embers), _Shape.ember, true);
      }
    }
    if (_once('flare', t, 0.65)) _ring(m, 60, _embers, 120, 420);
  }

  // ── Nutrition : les trois anneaux se ferment ──────────────────────────

  void _nutrition(Canvas canvas, double t, MedalGeom m, bool still) {
    final center = Offset(m.x, m.y);
    for (var i = 0; i < _nutrients.length; i++) {
      final n = _nutrients[i];
      final r = m.r * (1.2 + i * 0.13);
      final p = still ? 1.0 : _easeOutCubic(_clamp01((t - 0.2 - i * 0.18) / 0.9));
      canvas.drawCircle(center, r, _line(n.color, 0.14, 9, plus: true));
      if (p <= 0) continue;
      const start = -math.pi / 2;
      final end = _tau * p;
      final rect = Rect.fromCircle(center: center, radius: r);
      canvas.drawArc(rect, start, end, false, _line(n.color, 0.18, 20, plus: true));
      // Corps de l'anneau sans fusion additive : chaque couleur reste pure (pas de vert qui tire au jaune).
      canvas.drawArc(rect, start, end, false, _line(n.color, 1, 9));
      if (p < 1) {
        final a = start + end;
        final hp = Offset(m.x + r * math.cos(a), m.y + r * math.sin(a));
        canvas.drawCircle(
          hp,
          16,
          Paint()
            ..shader = RadialGradient(colors: [n.hot.withValues(alpha: 0.9), n.hot.withValues(alpha: 0)])
                .createShader(Rect.fromCircle(center: hp, radius: 16))
            ..blendMode = BlendMode.plus,
        );
      }
      // Fermeture : feuilles et gouttes jaillissent du haut de l'anneau.
      if (_once('close$i', t, 1.1 + i * 0.18)) {
        for (var k = 0; k < 16; k++) {
          final leaf = k % 3 != 0;
          _spawn(m.x + _rand(-6, 6), m.y - r, _rand(-160, 160), _rand(-220, -60), _rand(1.6, 2.8), leaf ? _rand(4, 7) : _rand(2, 3.5), leaf ? _pick(_leaves) : n.color, leaf ? _Shape.leaf : _Shape.drop, !leaf, vr: _rand(-6, 6));
        }
      }
    }
  }

  // ── Poids : bulles légères ────────────────────────────────────────────

  static final _bubbleColors = [hex('#e0a3ff'), hex('#ff9fd0'), hex('#a8d8ff')];

  void _weight(Canvas canvas, double t, double dt, MedalGeom m, bool still) {
    final gr = Rect.fromCircle(center: Offset(m.x, m.y), radius: m.r * 2);
    canvas.drawRect(
      gr,
      Paint()
        ..shader = RadialGradient(
          colors: const [Color(0x38B46EFF), Color(0x00785000 | 0x0000FF)],
          stops: [0.3, 1],
        ).createShader(gr)
        ..blendMode = BlendMode.plus,
    );

    final rate = still ? 0.0 : 16.0;
    final n = (rate * dt + _rng.nextDouble() * 0.5).round();
    for (var i = 0; i < n; i++) {
      _spawn(_rand(0, w), h + 20, 0, _rand(-120, -45), _rand(4, 8), _rand(4, 16), _pick(_bubbleColors), _Shape.bubble, false, wobble: _rand(0.6, 1.6));
    }
    if (still && _particles.isEmpty) {
      for (var i = 0; i < 26; i++) {
        _spawn(_rand(0, w), _rand(0, h), 0, 0, 5, _rand(4, 16), _pick(_bubbleColors), _Shape.bubble, false);
      }
    }
    // La médaille s'élève : une gerbe de bulles s'échappe de dessous.
    if (_once('lift', t, 0.25)) {
      for (var k = 0; k < 22; k++) {
        _spawn(m.x + _rand(-m.r, m.r), m.y + m.r * _rand(0.6, 1.3), _rand(-20, 20), _rand(-160, -70), _rand(1.5, 3), _rand(3, 10), _pick([hex('#e0a3ff'), hex('#ff9fd0')]), _Shape.bubble, false, wobble: _rand(1, 2));
      }
    }
  }

  // ── Régularité : les jours s'allument ─────────────────────────────────

  void _consistency(Canvas canvas, double t, MedalGeom m, bool still) {
    final r = m.r * 1.42;
    final done = 0.25 + _streak * 0.075;
    for (var i = 0; i < _streak; i++) {
      final a = -math.pi / 2 + (i / _streak) * _tau;
      final p = Offset(m.x + r * math.cos(a), m.y + r * math.sin(a));
      final at = 0.25 + i * 0.075;
      final lit = still || t >= at;
      // Après le tour complet, une lumière court de pastille en pastille : la série continue.
      final chase = t > done + 0.4 ? 0.5 + 0.5 * math.cos((t - done) * 4 - i * 0.6) : 1.0;
      final color = HSLColor.fromAHSL(1, 200 + (i / _streak) * 50, 1, 0.65).toColor();
      canvas.drawCircle(p, lit ? 12 : 6, _fill(color, lit ? 0.25 * chase : 0.08, plus: true));
      canvas.drawCircle(p, 5, _fill(color, lit ? 0.55 + 0.45 * chase : 0.25, plus: true));
      if (lit && _once('day$i', t, at) && !still) {
        for (var k = 0; k < 6; k++) {
          _spawn(p.dx, p.dy, _rand(-60, 60), _rand(-60, 60), _rand(0.3, 0.7), _rand(0.8, 1.8), color, _Shape.dot, true);
        }
      }
    }
    // Série complète : onde bleue et gerbe d'étincelles.
    final wave = (t - done) / 0.8;
    if (!still && wave > 0 && wave < 1) {
      canvas.drawCircle(Offset(m.x, m.y), r * (1 + 1.4 * _easeOutCubic(wave)), _line(hex('#7ec4ff'), 0.7 * (1 - wave), 5 * (1 - wave) + 1, plus: true));
    }
    if (_once('streak', t, done)) _ring(m, 50, [hex('#7ec4ff'), hex('#a8a4ff'), ..._gold], 140, 380);
  }

  // ── Particules ────────────────────────────────────────────────────────

  /// Gerbe en couronne autour de la médaille.
  void _ring(MedalGeom m, int count, List<Color> colors, double vMin, double vMax) {
    for (var k = 0; k < count; k++) {
      final a = _rand(0, _tau);
      final v = _rand(vMin, vMax);
      _spawn(m.x + math.cos(a) * m.r, m.y + math.sin(a) * m.r, math.cos(a) * v, math.sin(a) * v, _rand(0.6, 1.5), _rand(1, 2.6), _pick(colors), _Shape.dot, true);
    }
  }

  void _spawn(double x, double y, double vx, double vy, double life, double size, Color color, _Shape shape, bool glow, {double vr = 0, double wobble = 0}) {
    if (_particles.length > 700) return;
    _particles.add(_P(x: x, y: y, vx: vx, vy: vy, life: life, size: size, color: color, shape: shape, glow: glow, vr: vr, wobble: wobble));
  }

  void _stepParticles(Canvas canvas, double t, double dt) {
    final alive = <_P>[];
    for (final p in _particles) {
      p.life -= dt;
      if (p.life <= 0 || p.y < -40) continue;
      alive.add(p);
      switch (p.shape) {
        case _Shape.dot:
          final drag = math.exp(-2.2 * dt);
          p.vx *= drag;
          p.vy *= drag;
        case _Shape.leaf || _Shape.drop:
          p.vy += 260 * dt;
          p.vx *= math.exp(-1.2 * dt);
          p.rot += p.vr * dt;
        default:
          // Braises et bulles : montée qui ondule.
          p.x += math.sin(t * p.wobble * 2 + p.rot) * 18 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      final fade = _clamp01(p.life / math.min(p.max, 0.8));
      switch (p.shape) {
        case _Shape.dot || _Shape.ember:
          final flicker = p.shape == _Shape.ember ? 0.6 + 0.4 * math.sin(t * 20 + p.rot * 7) : 0.6 + 0.4 * math.sin(t * 12 + p.rot * 5);
          canvas.drawCircle(Offset(p.x, p.y), p.size, _fill(p.color, fade * flicker, plus: p.glow));
          if (p.shape == _Shape.ember) {
            canvas.drawCircle(Offset(p.x, p.y), p.size * 3, _fill(p.color, fade * 0.18, plus: true));
          }
        case _Shape.leaf:
          canvas.save();
          canvas.translate(p.x, p.y);
          canvas.rotate(p.rot);
          canvas.drawOval(Rect.fromCenter(center: Offset.zero, width: p.size * 2, height: p.size * 0.84), _fill(p.color, fade * 0.95));
          canvas.drawLine(Offset(-p.size, 0), Offset(p.size, 0), _line(const Color(0xFF003C00), 0.5, 0.6));
          canvas.restore();
        case _Shape.drop:
          canvas.drawCircle(Offset(p.x, p.y), p.size, _fill(p.color, fade, plus: p.glow));
        case _Shape.bubble:
          final a = math.min(1.0, fade * 1.5) * 0.85;
          canvas.drawCircle(Offset(p.x, p.y), p.size, _fill(p.color, 0.08));
          canvas.drawCircle(Offset(p.x, p.y), p.size, _line(p.color, a, 1));
          canvas.drawCircle(Offset(p.x - p.size * 0.35, p.y - p.size * 0.35), math.max(0.8, p.size * 0.18), _fill(Colors.white, 0.8 * a));
      }
    }
    _particles = alive;
  }
}
