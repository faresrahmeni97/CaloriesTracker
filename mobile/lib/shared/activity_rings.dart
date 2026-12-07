import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/api/models.dart';
import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import 'ui.dart';

class RingData {
  const RingData({required this.key, required this.label, required this.value, required this.goal, required this.color, required this.colorEnd});

  final String key, label;
  final double value, goal;
  final Color color, colorEnd;

  double get progress => goal > 0 ? math.max(0, value / goal) : 0;
}

/// Les trois anneaux du jour : calories (plafond), protéines (minimum), fibres (minimum).
List<RingData> dayRings(DailyEntry? entry, Goals? goals) => [
      RingData(
        key: 'kcal',
        label: 'Calories',
        value: entry?.caloriesEaten ?? 0,
        goal: goals?.dailyCaloriesMax ?? 1,
        color: C.calories,
        colorEnd: C.caloriesEnd,
      ),
      RingData(
        key: 'prot',
        label: 'Protéines',
        value: entry?.proteinG ?? 0,
        goal: (goals?.proteinMinG ?? 0) > 0 ? goals!.proteinMinG : 1,
        color: C.protein,
        colorEnd: C.proteinEnd,
      ),
      RingData(
        key: 'fib',
        label: 'Fibres',
        value: entry?.fiberG ?? 0,
        goal: (goals?.fiberMinG ?? 0) > 0 ? goals!.fiberMinG : 1,
        color: C.fiber,
        colorEnd: C.fiberEnd,
      ),
    ];

/// Anneaux concentriques façon Activity (iOS) : piste à 22 %, arc arrondi en dégradé conique,
/// second tour avec ombre portée quand on dépasse 100 %. Tracé animé au montage, puis fluide
/// à chaque changement de valeur.
class ActivityRings extends StatefulWidget {
  const ActivityRings({super.key, required this.data, this.size = 180, this.thickness = 0.12, this.animate = true});

  final List<RingData> data;
  final double size;

  /// Épaisseur relative (fraction de la taille).
  final double thickness;
  final bool animate;

  @override
  State<ActivityRings> createState() => _ActivityRingsState();
}

class _ActivityRingsState extends State<ActivityRings> with SingleTickerProviderStateMixin {
  late final AnimationController _c;
  late List<double> _from;
  late List<double> _to;

  static const _total = 1.3 + 0.36;

  @override
  void initState() {
    super.initState();
    _to = widget.data.map((r) => r.progress).toList();
    _from = List.filled(_to.length, 0);
    _c = AnimationController(vsync: this, duration: Duration(milliseconds: (_total * 1000).round()));
    if (widget.animate) {
      // Un temps de pose : le tracé démarre une fois l'écran affiché.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _c.forward();
      });
    } else {
      _c.value = 1;
    }
  }

  @override
  void didUpdateWidget(ActivityRings old) {
    super.didUpdateWidget(old);
    final next = widget.data.map((r) => r.progress).toList();
    var changed = next.length != _to.length;
    if (!changed) {
      for (var i = 0; i < next.length; i++) {
        if ((next[i] - _to[i]).abs() > 1e-6) changed = true;
      }
    }
    if (!changed) return;
    // Repart de ce qui est affiché à cet instant : le changement est continu.
    _from = _valuesAt(_c.value, next.length);
    _to = next;
    _c
      ..duration = const Duration(milliseconds: 900)
      ..forward(from: 0);
    _stagger = false;
  }

  bool _stagger = true;

  List<double> _valuesAt(double t, int n) {
    return List.generate(n, (i) {
      final from = i < _from.length ? _from[i] : 0.0;
      final to = i < _to.length ? _to[i] : 0.0;
      final e = _eased(t, i, n);
      return from + (to - from) * e;
    });
  }

  double _eased(double t, int i, int n) {
    if (!_stagger) return Ease.spring.transform(t.clamp(0.0, 1.0));
    final delay = i * 0.12 / _total;
    final span = 1.3 / _total;
    return Ease.spring.transform(((t - delay) / span).clamp(0.0, 1.0));
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final n = widget.data.length;
    final skip = reduceMotion(context);
    return Semantics(
      label: widget.data.map((r) => tr('{label} {value} sur {goal}', {'label': tr(r.label), 'value': r.value.round(), 'goal': r.goal.round()})).join(', '),
      child: SizedBox(
        width: widget.size,
        height: widget.size,
        child: RepaintBoundary(
          child: AnimatedBuilder(
            animation: _c,
            builder: (_, __) {
              final values = skip ? _to : List.generate(n, (i) {
                    final from = i < _from.length ? _from[i] : 0.0;
                    final to = i < _to.length ? _to[i] : 0.0;
                    return from + (to - from) * _eased(_c.value, i, n);
                  });
              return CustomPaint(painter: _RingsPainter(widget.data, values, widget.thickness));
            },
          ),
        ),
      ),
    );
  }
}

class _RingsPainter extends CustomPainter {
  _RingsPainter(this.data, this.values, this.thickness);

  final List<RingData> data;
  final List<double> values;
  final double thickness;

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = math.max(3.0, size.width * thickness);
    final gap = math.max(1.0, stroke * 0.12);
    final c = Offset(size.width / 2, size.height / 2);

    for (var i = 0; i < data.length; i++) {
      final ring = data[i];
      final r = size.width / 2 - stroke / 2 - i * (stroke + gap);
      if (r <= 0) break;
      final p = values[i];

      canvas.drawCircle(
        c,
        r,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..color = ring.color.withValues(alpha: 0.22),
      );

      // Un arc à 0 reste invisible (pas de point fantôme du cap arrondi).
      final first = math.min(p, 1.0);
      final over = p > 1 ? math.min(p - 1, 1.0) : 0.0;
      if (first > 0.001) {
        final sweep = first * math.pi * 2;
        final rect = Rect.fromCircle(center: c, radius: r);
        final paint = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeCap = StrokeCap.round
          ..shader = SweepGradient(
            startAngle: 0,
            endAngle: math.max(sweep, 0.01),
            colors: [ring.color, ring.colorEnd],
            transform: const GradientRotation(-math.pi / 2),
          ).createShader(rect);
        canvas.drawArc(rect, -math.pi / 2, sweep, false, paint);
      }
      if (over > 0.001) {
        final sweep = over * math.pi * 2;
        final rect = Rect.fromCircle(center: c, radius: r);
        // Ombre portée sous le second tour : il passe visiblement au-dessus du premier.
        canvas.drawArc(
          rect,
          -math.pi / 2,
          sweep,
          false,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = stroke
            ..strokeCap = StrokeCap.round
            ..color = Colors.black.withValues(alpha: 0.75)
            ..maskFilter = MaskFilter.blur(BlurStyle.normal, stroke * 0.2),
        );
        canvas.drawArc(
          rect,
          -math.pi / 2,
          sweep,
          false,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = stroke
            ..strokeCap = StrokeCap.round
            ..color = ring.colorEnd,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_RingsPainter old) => true;
}
