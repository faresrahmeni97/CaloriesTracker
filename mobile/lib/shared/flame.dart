import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:path_drawing/path_drawing.dart';

import '../core/i18n/i18n.dart';
import 'ui.dart';

enum BurnKey { out, ember, warm, fire, blaze, inferno }

class BurnLevel {
  const BurnLevel(this.key, this.label);
  final BurnKey key;
  final String label;
}

/// Palier de la flamme selon calories actives / objectif actif.
BurnLevel burnLevel(double ratio) {
  if (ratio <= 0) return BurnLevel(BurnKey.out, tr('Éteint'));
  if (ratio < 0.5) return BurnLevel(BurnKey.ember, tr('Braises'));
  if (ratio < 1) return BurnLevel(BurnKey.warm, tr('Ça chauffe'));
  if (ratio < 2) return BurnLevel(BurnKey.fire, tr('En feu'));
  if (ratio < 3) return BurnLevel(BurnKey.blaze, tr('Brasier'));
  return BurnLevel(BurnKey.inferno, tr('Incandescent'));
}

final Path _outer = parseSvgPathData(
  'M30 4 C38 20 52 30 52 50 C52 66 42 76 30 76 C18 76 8 66 8 50 C8 38 16 32 20 22 C22 32 26 36 28 36 C26 24 26 14 30 4 Z',
);

/// Interpolation par morceaux avec ease-in-out entre images clés (comme `@keyframes`).
List<double> _keyframes(List<List<double>> frames, double phase) {
  final n = frames.length - 1;
  final x = (phase % 1) * n;
  final i = x.floor().clamp(0, n - 1);
  final t = Curves.easeInOut.transform(x - i);
  final a = frames[i], b = frames[i + 1];
  return List.generate(a.length, (k) => a[k] + (b[k] - a[k]) * t);
}

/// Flamme vivante : plus on brûle de calories par rapport à l'objectif, plus elle est haute,
/// rapide et lumineuse ; au-delà de 100 % elle lâche des étincelles, au-delà de 300 % son cœur blanchit.
/// Avec « Réduire les animations », elle reste immobile : la taille et le libellé portent l'information.
class Flame extends StatefulWidget {
  const Flame({super.key, this.intensity = 0, this.size = 56});

  /// Calories actives / objectif actif (1 = objectif atteint).
  final double intensity;
  final double size;

  @override
  State<Flame> createState() => _FlameState();
}

class _FlameState extends State<Flame> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 3600));

  @override
  void initState() {
    super.initState();
    _c.repeat();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final i = math.max(0.0, widget.intensity.isNaN ? 0.0 : widget.intensity);
    final level = burnLevel(i);
    final still = reduceMotion(context) || level.key == BurnKey.out;
    final size = widget.size;
    final w = size, h = size * 1.33;

    Widget paint = RepaintBoundary(
      child: AnimatedBuilder(
        animation: _c,
        builder: (_, __) => CustomPaint(
          size: Size(w, h),
          painter: _FlamePainter(i, still ? 0 : _c.value * 3600, still),
        ),
      ),
    );
    if (level.key == BurnKey.out) {
      paint = Opacity(
        opacity: 0.35,
        child: ColorFiltered(
          colorFilter: const ColorFilter.matrix([
            0.2126, 0.7152, 0.0722, 0, 0,
            0.2126, 0.7152, 0.0722, 0, 0,
            0.2126, 0.7152, 0.0722, 0, 0,
            0, 0, 0, 1, 0,
          ]),
          child: paint,
        ),
      );
    }
    return Semantics(
      label: tr("Flamme : {level}, {pct} % de l'objectif actif", {'level': tr(level.label).toLowerCase(), 'pct': (i * 100).round()}),
      child: SizedBox(width: w, height: h, child: paint),
    );
  }
}

class _FlamePainter extends CustomPainter {
  _FlamePainter(this.i, this.t, this.still);

  final double i, t;
  final bool still;

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 60;
    canvas.scale(k, size.height / 80);

    final flicker = 1.8 / (1 + math.min(i, 3) * 0.45);
    final glow = math.min(0.95, 0.12 + i * 0.3);
    final core = i >= 3 ? const Color(0xFFCFE9FF) : const Color(0xFFFFF1B8);

    // Halo qui respire.
    final gp = still ? 0.0 : (t / (flicker * 1.7));
    final gscale = still ? 1.0 : 0.92 + 0.16 * Curves.easeInOut.transform(1 - (2 * ((gp % 1) - 0.5)).abs());
    canvas.save();
    canvas.translate(30, 58);
    canvas.scale(gscale);
    final glowRect = Rect.fromCenter(center: Offset.zero, width: 60, height: 52);
    canvas.drawOval(
      glowRect,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(0, 0.2),
          radius: 0.5,
          colors: [const Color(0xFFFF9F0A).withValues(alpha: 0.9 * glow), const Color(0xFFFF453A).withValues(alpha: 0)],
        ).createShader(glowRect),
    );
    canvas.restore();

    // Taille selon l'intensité.
    final s = i <= 0 ? 0.55 : 0.55 + 0.45 * math.min(i, 1);
    final tall = 1 + math.min(math.max(i - 1, 0), 2) * 0.09;
    canvas.save();
    canvas.translate(30, 76);
    canvas.scale(s, s * tall);
    canvas.translate(-30, -76);

    final bounds = _outer.getBounds();
    void layer(Gradient g, List<double> f) {
      canvas.save();
      canvas.translate(30, 76);
      final m = Matrix4.identity()..scaleByDouble(f[0], f[1], 1, 1);
      if (f.length > 2) {
        final skew = Matrix4.identity()..setEntry(0, 1, math.tan(f[2] * math.pi / 180));
        m.multiply(skew);
      }
      canvas.transform(m.storage);
      canvas.translate(-30, -76);
      canvas.drawPath(_outer, Paint()..shader = g.createShader(bounds));
      canvas.restore();
    }

    final p = still ? 0.0 : t / flicker;
    final outerF = still ? [1.0, 1.0, 0.0] : _keyframes(const [[1, 1, 0], [0.97, 1.06, -2], [1.02, 0.95, 1.5], [0.98, 1.04, -1], [1, 1, 0]], p + 0.0);
    final midF = still ? [0.72, 0.72] : _keyframes(const [[0.72, 0.72], [0.68, 0.8], [0.72, 0.72]], p + 0.3 / flicker);
    final coreF = still ? [0.44, 0.5] : _keyframes(const [[0.44, 0.5], [0.4, 0.58], [0.44, 0.5]], p + 0.6 / flicker);

    layer(
      const LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xFFFF2D1A), Color(0xFFFF6A00), Color(0xFFFFB020)], stops: [0, 0.6, 1]),
      outerF,
    );
    layer(const LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xFFFF8A00), Color(0xFFFFD60A)]), midF);
    layer(LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [core, const Color(0xE6FFFFFF)]), coreF);
    canvas.restore();

    // Étincelles : au-delà de l'objectif, la flamme en lâche.
    if (!still) {
      final n = i < 1 ? 0 : math.min(16, (i * 5).round());
      final paint = Paint();
      for (var k = 0; k < n; k++) {
        final x = 20.0 + ((k * 37) % 21);
        final dx = (((k * 53) % 21) - 10).toDouble();
        final r = 0.8 + (k % 3) * 0.45;
        final dur = 0.9 + ((k * 13) % 9) / 10;
        final delay = ((k * 27) % 17) / 10;
        if (t < delay) continue;
        final ph = ((t - delay) % dur) / dur;
        final opacity = ph < 0.15 ? ph / 0.15 : 1 - (ph - 0.15) / 0.85;
        paint.color = const Color(0xFFFFD60A).withValues(alpha: opacity.clamp(0.0, 1.0));
        canvas.drawCircle(Offset(x + dx * ph, 60 - 58 * ph), r, paint);
      }
    }
  }

  @override
  bool shouldRepaint(_FlamePainter old) => old.t != t || old.i != i || old.still != still;
}
