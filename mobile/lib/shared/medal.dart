import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:path_drawing/path_drawing.dart';

import '../core/theme.dart';
import 'badge_art.dart';
import 'ui.dart';

Path _roundedPolygon(int sides, double radius, double rotation, double corner) {
  final pts = List.generate(sides, (i) {
    final a = rotation + (i * 2 * math.pi) / sides;
    return Offset(50 + radius * math.cos(a), 50 + radius * math.sin(a));
  });
  final side = (pts[1] - pts[0]).distance;
  final t = corner / side;
  final path = Path();
  for (var i = 0; i < sides; i++) {
    final p = pts[i];
    final prev = pts[(i + sides - 1) % sides];
    final next = pts[(i + 1) % sides];
    final a = Offset.lerp(p, prev, t)!;
    final b = Offset.lerp(p, next, t)!;
    if (i == 0) {
      path.moveTo(a.dx, a.dy);
    } else {
      path.lineTo(a.dx, a.dy);
    }
    path.quadraticBezierTo(p.dx, p.dy, b.dx, b.dy);
  }
  return path..close();
}

Path _sunburst(int points, double outer, double inner) {
  final path = Path();
  for (var i = 0; i < points * 2; i++) {
    final r = i.isOdd ? inner : outer;
    final a = (math.pi * i) / points - math.pi / 2;
    final x = 50 + r * math.cos(a), y = 50 + r * math.sin(a);
    i == 0 ? path.moveTo(x, y) : path.lineTo(x, y);
  }
  return path..close();
}

final Map<MedalShape, Path> medalShapes = {
  MedalShape.circle: Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 47)),
  MedalShape.hexagon: _roundedPolygon(6, 48, -math.pi / 2, 7),
  MedalShape.shield: parseSvgPathData('M50 3 L88 13 Q94 15 94 21 L94 56 Q94 80 50 97 Q6 80 6 56 L6 21 Q6 15 12 13 Z'),
  MedalShape.octagon: _roundedPolygon(8, 48, -math.pi / 2 + math.pi / 8, 5),
  MedalShape.burst: _sunburst(16, 47, 40.5),
};

/// Face intérieure : la même forme réduite autour du centre, laissant voir le cerclage de métal.
final Matrix4 _innerM = Matrix4.identity()
  ..translateByDouble(7, 7, 0, 1)
  ..scaleByDouble(0.86, 0.86, 1, 1);

final Path _flame = parseSvgPathData(
  'M50 26 C57 36 64 42 64 54 A14 14 0 0 1 36 54 C36 47 39 43 43 39 C43 46 46 49 49 49 C47 41 47 33 50 26 Z',
);
final Path _spark = parseSvgPathData('M50 27 L55.5 44.5 L73 50 L55.5 55.5 L50 73 L44.5 55.5 L27 50 L44.5 44.5 Z');
final Path _twinkle = parseSvgPathData(
  'M0 -5 C0.6 -1 1 -0.6 5 0 C1 0.6 0.6 1 0 5 C-0.6 1 -1 0.6 -5 0 C-1 -0.6 -0.6 -1 0 -5 Z',
);

class _Metal {
  const _Metal(this.rim, this.soft, this.engrave, this.light);
  final List<Color> rim, soft;
  final Color engrave, light;
}

/// Or poli et argent : reflets francs, comme un métal usiné sous une lumière de studio.
final _metals = {
  MedalMetal.gold: _Metal(
    [hex('#fff6cf'), hex('#eac65c'), hex('#a2711a'), hex('#f8e08f'), hex('#b07f1b'), hex('#f3d681')],
    [hex('#fff3c2'), hex('#e6b94b'), hex('#9a6a10')],
    const Color(0x8C503200),
    const Color(0x99FFF8DC),
  ),
  MedalMetal.silver: _Metal(
    [hex('#ffffff'), hex('#dcdce2'), hex('#8c8c95'), hex('#f6f6f9'), hex('#9b9ba4'), hex('#e6e6ea')],
    [hex('#ffffff'), hex('#cfcfd6'), hex('#7c7c85')],
    const Color(0x80282834),
    const Color(0xA6FFFFFF),
  ),
  MedalMetal.rose: _Metal(
    [hex('#fff0f3'), hex('#f4b7c4'), hex('#b9677a'), hex('#ffd9e1'), hex('#a85a6c'), hex('#f7c6d1')],
    [hex('#ffe9ee'), hex('#e8a2b3'), hex('#9c4e60')],
    const Color(0x8C5A1428),
    const Color(0x99FFEBF0),
  ),
};

final _prism = [hex('#ff5a7a'), hex('#ffcc33'), hex('#6bff6b'), hex('#3de0ff'), hex('#a77bff')];

/// Cercles d'émail cloisonné (style enamel), en coordonnées 0–100. Plusieurs dispositions.
const _layouts = <List<List<double>>>[
  [[61, 60, 25], [41, 71, 17]],
  [[58, 41, 20], [62, 66, 21], [37, 62, 15]],
  [[50, 65, 26], [67, 43, 16]],
  [[40, 45, 19], [62, 59, 24]],
];

const _stars = [
  [12.0, 22.0, 1.1], [90.0, 30.0, 0.8], [82.0, 90.0, 1.0], [16.0, 80.0, 0.7],
  [50.0, 4.0, 0.9], [97.0, 62.0, 0.75], [4.0, 52.0, 0.85], [60.0, 98.0, 0.7],
];

const _guilloche = [8.0, 13.0, 18.0, 23.0, 28.0, 33.0, 38.0];

Shader _linear(List<Color> colors, Rect r, double x1, double y1, double x2, double y2) => LinearGradient(
      begin: Alignment(x1 * 2 - 1, y1 * 2 - 1),
      end: Alignment(x2 * 2 - 1, y2 * 2 - 1),
      colors: colors,
    ).createShader(r);

/// Corps de la médaille (statique). Le reflet « gloss » suit l'inclinaison.
class MedalBodyPainter extends CustomPainter {
  MedalBodyPainter(this.art, this.earned, this.gloss);

  final BadgeArt art;
  final bool earned;
  final Offset gloss;

  static const _bounds = Rect.fromLTWH(0, 0, 100, 100);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 100, size.height / 100);

    final shape = medalShapes[art.shape]!;
    final inner = shape.transform(_innerM.storage);
    final metal = _metals[art.metal]!;
    final bounds = shape.getBounds();

    if (earned) {
      // Ombre portée de la pièce.
      canvas.drawPath(
        shape.shift(const Offset(0, 3)),
        Paint()
          ..color = Colors.black.withValues(alpha: 0.45)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
      );
    }

    // Cerclage
    canvas.drawPath(
      shape,
      Paint()..shader = earned ? _linear(metal.rim, bounds, 0, 0, 1, 1) : null
        ..color = earned ? Colors.white : const Color(0xFF0C0C0D),
    );
    canvas.drawPath(
      shape,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = earned ? 0.6 : 2.2
        ..color = earned ? const Color(0x66000000) : const Color(0xFF3A3A3C),
    );

    // Face
    canvas.save();
    canvas.clipPath(inner);
    _face(canvas, metal);
    if (art.image == null) _glyph(canvas, metal);
    canvas.restore();

    // Biseau et fil intérieur
    if (earned) {
      canvas.drawPath(
        inner,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.4
          ..color = const Color(0x61000000),
      );
    }
    canvas.drawPath(
      inner,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = earned ? 1.3 : 1.6
        ..shader = earned ? _linear(metal.soft, _bounds, 0, 0, 0.3, 1) : null
        ..color = earned ? Colors.white : const Color(0xFF3A3A3C),
    );

    if (earned) {
      // Vernis : un reflet doux qui suit l'inclinaison.
      final ib = inner.getBounds();
      canvas.drawPath(
        inner,
        Paint()
          ..shader = RadialGradient(
            center: Alignment(gloss.dx * 2 - 1, gloss.dy * 2 - 1),
            radius: 0.7,
            colors: [Colors.white.withValues(alpha: 0.5), Colors.white.withValues(alpha: 0)],
            stops: const [0, 0.55],
          ).createShader(ib),
      );
    }
    canvas.restore();
  }

  Color get _wire => earned ? Colors.white : const Color(0xFF3A3A3C);

  Paint _soft(_Metal m) => Paint()
    ..shader = _linear(m.soft, _bounds, 0, 0, 0.3, 1)
    ..style = PaintingStyle.stroke;

  void _emboss(Canvas canvas, Path path, Paint paint) {
    if (!earned) return;
    canvas.save();
    canvas.translate(0, 0.9);
    canvas.drawPath(
      path,
      Paint()
        ..style = paint.style
        ..strokeWidth = paint.strokeWidth
        ..strokeJoin = paint.strokeJoin
        ..color = const Color(0x99000000)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.5),
    );
    canvas.restore();
  }

  void _face(Canvas canvas, _Metal metal) {
    final fill = Paint();
    switch (art.style) {
      case MedalStyle.enamel:
        fill.shader = earned ? _linear(const [Colors.white, Color(0xFFDEDEE6)], _bounds, 0, 0, 0.4, 1) : null;
        fill.color = earned ? Colors.white : const Color(0xFF0C0C0D);
        canvas.drawRect(_bounds, fill);
        final circles = _layouts[art.seed % _layouts.length];
        for (final c in circles) {
          final rect = Rect.fromCircle(center: Offset(c[0], c[1]), radius: c[2]);
          if (earned) {
            canvas.drawCircle(
              rect.center,
              c[2],
              Paint()..shader = _linear(_enamelColors, rect, 0.15, 0, 0.85, 1),
            );
          }
        }
        for (final c in circles) {
          final p = Path()..addOval(Rect.fromCircle(center: Offset(c[0], c[1]), radius: c[2]));
          final stroke = _soft(metal)..strokeWidth = 1.3;
          if (!earned) stroke.shader = null;
          if (!earned) stroke.color = _wire;
          _emboss(canvas, p, stroke);
          canvas.drawPath(p, stroke);
        }
      case MedalStyle.split:
        canvas.drawRect(
          _bounds,
          Paint()
            ..shader = earned ? _linear(_enamelColors, _bounds, 0.15, 0, 0.85, 1) : null
            ..color = earned ? Colors.white : const Color(0xFF0C0C0D),
        );
        final band = Path()
          ..moveTo(0, 71)
          ..lineTo(100, 51)
          ..lineTo(100, 100)
          ..lineTo(0, 100)
          ..close();
        canvas.drawPath(
          band,
          Paint()
            ..shader = earned ? _linear(metal.rim, band.getBounds(), 0, 0, 1, 1) : null
            ..color = earned ? Colors.white : const Color(0xFF0C0C0D),
        );
        if (earned) {
          canvas.drawLine(const Offset(0, 71), const Offset(100, 51), Paint()..color = const Color(0x59000000)..strokeWidth = 2);
        }
        final edge = _soft(metal)..strokeWidth = 1.2;
        if (!earned) edge.shader = null;
        if (!earned) edge.color = _wire;
        canvas.drawLine(const Offset(0, 71), const Offset(100, 51), edge);
        // Bandeau gravé : deux filets parallèles au biseau, et le thème du défi
        for (final o in const [3.5, 15.5]) {
          if (earned) {
            canvas.drawLine(
              Offset(0, 71 + o + 0.5),
              Offset(100, 51 + o + 0.5),
              Paint()..color = metal.light..strokeWidth = 0.7,
            );
          }
          canvas.drawLine(
            Offset(0, 71 + o),
            Offset(100, 51 + o),
            Paint()..color = earned ? metal.engrave : const Color(0xFF3A3A3C)..strokeWidth = 0.7,
          );
        }
        final text = art.band;
        if (text != null) {
          canvas.save();
          canvas.translate(50, 70.5);
          canvas.rotate(-11.3 * math.pi / 180);
          if (earned) _text(canvas, text, const Offset(0, 0.5), 6, FontWeight.w800, 0.8, Paint()..color = metal.light);
          _text(canvas, text, Offset.zero, 6, FontWeight.w800, 0.8, Paint()..color = earned ? metal.engrave : const Color(0xFF4A4A4E));
          canvas.restore();
        }
      case MedalStyle.dark:
        _darkFace(canvas);
        if (earned) {
          final g = Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 0.6
            ..color = const Color(0xFFFFD98A).withValues(alpha: 0.05);
          for (final r in _guilloche) {
            canvas.drawCircle(const Offset(50, 50), r, g);
          }
        }
      case MedalStyle.half:
        _darkFace(canvas);
        canvas.drawRect(
          const Rect.fromLTWH(0, 0, 100, 50),
          Paint()
            ..shader = earned ? _linear(metal.rim, const Rect.fromLTWH(0, 0, 100, 50), 0, 0, 1, 1) : null
            ..color = earned ? Colors.white : const Color(0xFF0C0C0D),
        );
        for (var k = 0; k < art.chevrons; k++) {
          final apex = 60.0 + k * 7;
          final p = Path()
            ..moveTo(0, apex + 50)
            ..lineTo(50, apex)
            ..lineTo(100, apex + 50);
          final s = _soft(metal)
            ..strokeWidth = 1.6
            ..strokeJoin = StrokeJoin.miter;
          if (!earned) {
            s.shader = null;
            s.color = _wire;
          }
          _emboss(canvas, p, s);
          canvas.drawPath(p, s);
        }
        if (earned) {
          canvas.drawLine(const Offset(0, 50.8), const Offset(100, 50.8), Paint()..color = const Color(0x73000000)..strokeWidth = 1.6);
        }
        final l = _soft(metal)..strokeWidth = 1.1;
        if (!earned) {
          l.shader = null;
          l.color = _wire;
        }
        canvas.drawLine(const Offset(0, 50), const Offset(100, 50), l);
    }
  }

  void _darkFace(Canvas canvas) {
    // Sous l'autocollant d'un trophée personnel : laque rose.
    if (art.image != null && earned) {
      canvas.drawRect(
        _bounds,
        Paint()
          ..shader = const RadialGradient(
            center: Alignment(0, -0.16),
            radius: 0.6,
            colors: [Color(0xFFFF7FB8), Color(0xFFD81B60), Color(0xFF5C0A2E)],
            stops: [0, 0.6, 1],
          ).createShader(_bounds),
      );
      return;
    }
    canvas.drawRect(
      _bounds,
      Paint()
        ..shader = earned
            ? const RadialGradient(
                center: Alignment(-0.3, -0.44),
                radius: 0.9,
                colors: [Color(0xFF3B362F), Color(0xFF1D1A16), Color(0xFF0C0B09)],
                stops: [0, 0.55, 1],
              ).createShader(_bounds)
            : null
        ..color = const Color(0xFF0C0C0D),
    );
  }

  List<Color> get _enamelColors => art.prism ? _prism : (art.stops ?? [art.from, art.to]);

  // ── Chiffre ou pictogramme ─────────────────────────────────────────────

  _GlyphMode get _mode => switch (art.style) {
        MedalStyle.dark => _GlyphMode.solid,
        MedalStyle.half => _GlyphMode.engraved,
        _ => _GlyphMode.wire,
      };

  void _glyph(Canvas canvas, _Metal metal) {
    canvas.save();
    switch (art.style) {
      case MedalStyle.split:
        canvas.translate(50, 50);
        canvas.translate(-5, -11);
        canvas.scale(0.8);
        canvas.translate(-50, -50);
      case MedalStyle.half:
        canvas.translate(50, 27);
        canvas.scale(0.42);
        canvas.translate(-50, -50);
      default:
        break;
    }

    final mode = _mode;
    final engraved = mode == _GlyphMode.engraved;
    Paint fillPaint() {
      if (!earned) return Paint()..color = Colors.transparent;
      if (engraved) return Paint()..color = metal.engrave;
      return Paint()..shader = _linear(metal.soft, _bounds, 0, 0, 0.3, 1);
    }

    Paint strokePaint(double w) {
      if (!earned) {
        return Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = w
          ..color = const Color(0xFF5A5A5F);
      }
      if (engraved) return Paint()..style = PaintingStyle.stroke..strokeWidth = 0..color = Colors.transparent;
      return Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = w
        ..color = mode == _GlyphMode.wire ? const Color(0x996E4600) : Colors.transparent;
    }

    void drawShape(Path p) {
      if (earned && !engraved) {
        canvas.save();
        canvas.translate(0, 0.9);
        canvas.drawPath(
          p,
          Paint()
            ..color = const Color(0x99000000)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.5),
        );
        canvas.restore();
      }
      if (earned) canvas.drawPath(p, fillPaint());
      final s = strokePaint(earned ? 0.5 : 1);
      if (s.color.a > 0) canvas.drawPath(p, s);
    }

    void drawLine(Path p, double w) {
      final lw = !earned ? 1.4 : (engraved ? 4.5 : (mode == _GlyphMode.wire ? 2.2 : 4.5));
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = lw
        ..strokeCap = StrokeCap.butt;
      if (!earned) {
        paint.color = const Color(0xFF5A5A5F);
      } else if (engraved) {
        paint.color = metal.engrave;
      } else {
        paint.shader = _linear(metal.soft, _bounds, 0, 0, 0.3, 1);
        canvas.save();
        canvas.translate(0, 0.9);
        canvas.drawPath(
          p,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = lw
            ..color = const Color(0x99000000)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.5),
        );
        canvas.restore();
      }
      canvas.drawPath(p, paint);
    }

    switch (art.icon) {
      case MedalIcon.flame:
        drawShape(_flame);
      case MedalIcon.spark:
        drawShape(_spark);
      case MedalIcon.steps:
        final feet = Path();
        for (final f in const [
          [-12.0, 41.0, 47.0, 41.0, 39.0, 7.5, 11.0, 41.0, 58.0, 6.0, 5.0],
          [12.0, 59.0, 53.0, 59.0, 45.0, 7.5, 11.0, 59.0, 64.0, 6.0, 5.0],
        ]) {
          final m = Matrix4.identity()
            ..translateByDouble(f[1], f[2], 0, 1)
            ..rotateZ(f[0] * math.pi / 180)
            ..translateByDouble(-f[1], -f[2], 0, 1);
          feet.addPath(
            Path()
              ..addOval(Rect.fromCenter(center: Offset(f[3], f[4]), width: f[5] * 2, height: f[6] * 2))
              ..addOval(Rect.fromCenter(center: Offset(f[7], f[8]), width: f[9] * 2, height: f[10] * 2)),
            Offset.zero,
            matrix4: m.storage,
          );
        }
        drawShape(feet);
      case MedalIcon.rings:
        drawLine(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 21)), 0);
        drawLine(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 14)), 0);
        drawLine(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 7)), 0);
      case MedalIcon.target:
        drawLine(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 20)), 0);
        drawLine(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 12)), 0);
        drawShape(Path()..addOval(Rect.fromCircle(center: const Offset(50, 50), radius: 4.5)));
      case null:
        _numeral(canvas, metal, mode, engraved);
    }
    canvas.restore();
  }

  void _numeral(Canvas canvas, _Metal metal, _GlyphMode mode, bool engraved) {
    final text = art.text ?? '';
    final n = text.length;
    final double fs;
    if (mode == _GlyphMode.solid) {
      fs = n <= 2 ? 40 : (n == 3 ? 32 : (n == 4 ? 26 : 22));
    } else {
      fs = n <= 1 ? 68 : (n == 2 ? 54 : (n == 3 ? 40 : 32));
    }
    final weight = mode == _GlyphMode.solid
        ? FontWeight.w800
        : (art.style == MedalStyle.split ? FontWeight.w400 : FontWeight.w300);
    final spacing = mode == _GlyphMode.solid ? -0.5 : -1.5;
    const center = Offset(50, 51);

    if (!earned) {
      _text(canvas, text, center, fs, weight, spacing,
          Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = const Color(0xFF5A5A5F));
      return;
    }
    if (engraved) {
      _text(canvas, text, center, fs, weight, spacing, Paint()..color = metal.engrave);
      return;
    }
    // Ombre en relief, puis fil d'or avec un liseré sombre qui détache le chiffre de l'émail clair.
    _text(canvas, text, center + const Offset(0, 0.9), fs, weight, spacing,
        Paint()..color = const Color(0x99000000)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 0.5));
    _text(canvas, text, center, fs, weight, spacing, Paint()..shader = _linear(metal.soft, _bounds, 0, 0, 0.3, 1));
    if (mode == _GlyphMode.wire) {
      _text(canvas, text, center, fs, weight, spacing,
          Paint()..style = PaintingStyle.stroke..strokeWidth = 0.5..color = const Color(0x996E4600));
    }
  }

  void _text(Canvas canvas, String text, Offset center, double fs, FontWeight w, double spacing, Paint paint) {
    final tp = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(fontSize: fs, fontWeight: w, letterSpacing: spacing, foreground: paint, height: 1),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, center - Offset(tp.width / 2, tp.height / 2));
  }

  @override
  bool shouldRepaint(MedalBodyPainter old) => old.art != art || old.earned != earned || old.gloss != gloss;
}

enum _GlyphMode { wire, solid, engraved }

/// Reflet qui balaie la médaille et étincelles : la seule couche animée.
class MedalFxPainter extends CustomPainter {
  MedalFxPainter({required this.art, required this.time, required this.period, required this.delay, required this.stars}) : super();

  final BadgeArt art;
  final double time, period, delay;
  final bool stars;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 100, size.height / 100);
    final inner = medalShapes[art.shape]!.transform(_innerM.storage);

    // Reflet : skewX(-18°), translateX de 0 à 200 sur les premiers 28 % de la période.
    final t = time - delay;
    if (t >= 0) {
      final ph = (t % period) / period;
      final k = ph >= 0.28 ? 1.0 : Curves.easeInOut.transform(ph / 0.28);
      final tx = 200 * k;
      if (k > 0 && k < 1) {
        canvas.save();
        canvas.clipPath(inner);
        final m = Matrix4.identity()..setEntry(0, 1, math.tan(-18 * math.pi / 180));
        canvas.transform(m.storage);
        final r = Rect.fromLTWH(-60 + tx, -10, 38, 120);
        canvas.drawRect(
          r,
          Paint()
            ..shader = LinearGradient(
              colors: [Colors.white.withValues(alpha: 0), Colors.white.withValues(alpha: 0.6), Colors.white.withValues(alpha: 0)],
            ).createShader(r),
        );
        canvas.restore();
      }
    }

    if (stars) {
      for (var i = 0; i < math.min(art.stars, _stars.length); i++) {
        final s = _stars[i];
        final st = time - (i * 0.9 + delay / 3);
        if (st < 0) continue;
        final ph = (st % 3.6) / 3.6;
        if (ph < 0.6) continue;
        double scale, opacity, rot;
        if (ph < 0.75) {
          final u = Curves.easeInOut.transform((ph - 0.6) / 0.15);
          scale = s[2] * u;
          opacity = u;
          rot = 45 * u;
        } else {
          final u = Curves.easeInOut.transform((ph - 0.75) / 0.25);
          scale = s[2] * (1 - u);
          opacity = 1 - u;
          rot = 45 * (1 - u);
        }
        canvas.save();
        canvas.translate(s[0], s[1]);
        canvas.scale(scale);
        canvas.rotate(rot * math.pi / 180);
        canvas.drawPath(_twinkle, Paint()..color = Colors.white.withValues(alpha: opacity));
        canvas.restore();
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(MedalFxPainter old) => old.time != time;
}

/// Médaille dans l'esprit des récompenses Apple Fitness : cerclage de métal poli, émail cloisonné,
/// chiffres en fil d'or ou pictogrammes en or massif. Une fois gagnée, un reflet la balaie de temps
/// en temps (plus souvent avec shine), les défis scintillent, et elle s'incline sous le doigt (tilt).
/// À gagner : simple gravure grise des mêmes formes.
class Medal extends StatefulWidget {
  const Medal({super.key, required this.art, this.earned = true, this.size = 96, this.shine = false, this.tilt = false, this.label});

  final BadgeArt art;
  final bool earned;
  final double size;

  /// Médaille mise en avant : le reflet passe plus souvent et elle scintille.
  final bool shine;

  /// S'incline sous le doigt, le reflet suit.
  final bool tilt;
  final String? label;

  @override
  State<Medal> createState() => _MedalState();
}

class _MedalState extends State<Medal> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 3600));
  Offset _angle = Offset.zero;
  bool _tilting = false;
  bool _running = false;

  double get _period => widget.shine ? 4.5 : 8.0 + (widget.art.seed % 5);
  double get _delay => widget.shine ? 0.8 : (widget.art.seed % 70) / 10;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _setRunning(bool v) {
    if (v == _running) return;
    _running = v;
    if (v && widget.earned && !reduceMotion(context)) {
      _c.repeat();
    } else {
      _c.stop();
    }
  }

  void _move(PointerEvent e) {
    if (!widget.tilt || !widget.earned) return;
    final box = context.findRenderObject() as RenderBox;
    final p = box.globalToLocal(e.position);
    setState(() {
      _tilting = true;
      _angle = Offset(p.dx / box.size.width - 0.5, p.dy / box.size.height - 0.5);
    });
  }

  void _leave() => setState(() {
        _tilting = false;
        _angle = Offset.zero;
      });

  @override
  Widget build(BuildContext context) {
    final art = widget.art;
    final earned = widget.earned;
    final size = widget.size;
    final stars = earned && (art.sparkle || widget.shine);

    // Deux couches : le corps (ombres, émail, gravure) ne se redessine que si la médaille change ou
    // s'incline, et reste en cache ; seul le reflet est animé, dans sa propre couche.
    final body = TweenAnimationBuilder<Offset>(
      tween: Tween(end: _angle),
      duration: Duration(milliseconds: _tilting ? 80 : 500),
      curve: _tilting ? Curves.linear : Ease.spring,
      builder: (context, a, _) {
        final m = Matrix4.identity()
          ..setEntry(3, 2, 1 / 600)
          ..rotateX(-a.dy * 18 * math.pi / 180)
          ..rotateY(a.dx * 18 * math.pi / 180);
        return Transform(
          alignment: Alignment.center,
          transform: m,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              RepaintBoundary(
                child: CustomPaint(
                  size: Size(size, size),
                  painter: MedalBodyPainter(art, earned, Offset(0.32 - a.dx * 0.35, 0.22 - a.dy * 0.35)),
                ),
              ),
              if (earned)
                RepaintBoundary(
                  child: CustomPaint(
                    size: Size(size, size),
                    painter: _FxLayer(_c, () => _running, art, _period, _delay, stars),
                  ),
                ),
              // Autocollant : il déborde de la médaille ; grisé tant qu'il reste à gagner.
              if (art.image case final image?)
                Positioned(
                  left: -size * 0.07,
                  top: -size * 0.09,
                  width: size * 1.14,
                  height: size * 1.14,
                  child: earned
                      ? Image.asset(image, fit: BoxFit.contain)
                      : Opacity(
                          opacity: 0.35,
                          child: ColorFiltered(colorFilter: const ColorFilter.matrix(_grayscale), child: Image.asset(image, fit: BoxFit.contain)),
                        ),
                ),
            ],
          ),
        );
      },
    );

    return Semantics(
      label: widget.label,
      image: true,
      excludeSemantics: widget.label != null,
      child: InView(
        once: false,
        threshold: 0.05,
        builder: (context, visible) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _setRunning(visible);
          });
          return Listener(
            onPointerMove: _move,
            onPointerDown: _move,
            onPointerUp: (_) => _leave(),
            onPointerCancel: (_) => _leave(),
            child: SizedBox(width: size, height: size, child: body),
          );
        },
      ),
    );
  }
}

const _grayscale = <double>[
  0.2126, 0.7152, 0.0722, 0, 0, //
  0.2126, 0.7152, 0.0722, 0, 0, //
  0.2126, 0.7152, 0.0722, 0, 0, //
  0, 0, 0, 1, 0,
];

/// Couche animée : se redessine à chaque image du contrôleur sans toucher au corps de la médaille.
class _FxLayer extends CustomPainter {
  _FxLayer(this.clock, this.running, this.art, this.period, this.delay, this.stars) : super(repaint: clock);

  final AnimationController clock;
  final bool Function() running;
  final BadgeArt art;
  final double period, delay;
  final bool stars;

  @override
  void paint(Canvas canvas, Size size) {
    if (!running()) return;
    MedalFxPainter(art: art, time: clock.value * 3600, period: period, delay: delay, stars: stars).paint(canvas, size);
  }

  @override
  bool shouldRepaint(_FxLayer old) => old.art != art || old.stars != stars;
}
