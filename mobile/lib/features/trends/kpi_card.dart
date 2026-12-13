import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/count_up.dart';
import '../../shared/flame.dart';
import '../../shared/ui.dart';

enum KpiIcon { cap, protein, fiber, flame, steps, fork, balance, down, up, scale, drop, target, streak }

class KpiSpark {
  const KpiSpark({required this.values, this.goal, required this.better});
  final List<double?> values;
  final double? goal;

  /// 'low' ou 'high' : le sens dans lequel c'est mieux.
  final String better;
}

class KpiDelta {
  const KpiDelta({required this.pct, required this.good, required this.label});
  final double pct;
  final bool good;
  final String label;
}

/// Un point clé de la période : une valeur, et selon le cas un anneau d'objectif, un mini-graphique, une évolution.
class Kpi {
  const Kpi({
    required this.key,
    required this.label,
    required this.value,
    required this.unit,
    required this.hint,
    required this.color,
    required this.icon,
    this.decimals = 0,
    this.signed = false,
    this.ratio,
    this.ratioLabel,
    this.spark,
    this.delta,
  });

  final String key, label, unit, hint;
  final double? value;
  final Color color;
  final KpiIcon icon;
  final int decimals;
  final bool signed;

  /// Part des jours où l'objectif est tenu (0–1) : dessinée en anneau.
  final double? ratio;

  /// Lecture de l'anneau pour les lecteurs d'écran ; par défaut « n % des jours ».
  final String? ratioLabel;
  final KpiSpark? spark;
  final KpiDelta? delta;
}

const _icons = {
  KpiIcon.cap: '<path d="M4 16a8 8 0 0 1 16 0"/><path d="M12 16l4.5-5"/><circle cx="12" cy="16" r="1.4"/>',
  KpiIcon.protein: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
  KpiIcon.fiber: '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z"/><path d="M5 19l8.5-8.5"/>',
  KpiIcon.flame: '<path d="M12 3c3 4 5.5 6 5.5 10a5.5 5.5 0 0 1-11 0c0-2.2 1-3.9 2.6-5.4 0 2 1 3.2 2.2 3.2-1-3-.4-5.6.7-7.8Z"/>',
  KpiIcon.steps: '<ellipse cx="8.5" cy="7.5" rx="2.6" ry="3.8"/><ellipse cx="8.5" cy="14.3" rx="2" ry="1.7"/><ellipse cx="15.5" cy="10.5" rx="2.6" ry="3.8"/><ellipse cx="15.5" cy="17.3" rx="2" ry="1.7"/>',
  KpiIcon.fork: '<path d="M7 3v7M5 3v5a2 2 0 0 0 4 0V3M7 10v11M17 3c-2.2 1.2-3 3.6-3 6.5 0 2 1 3.5 3 3.5v8"/>',
  KpiIcon.balance: '<path d="M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0L5 8M19 8l-2.5 6a3 3 0 0 0 5 0L19 8"/>',
  KpiIcon.down: '<path d="M3 7l7 7 4-4 7 7"/><path d="M21 12v5h-5"/>',
  KpiIcon.up: '<path d="M3 17l7-7 4 4 7-7"/><path d="M21 12V7h-5"/>',
  KpiIcon.scale: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z"/>',
  KpiIcon.drop: '<path d="M12 3.5c3.4 4.2 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.4-6 5.8-10.2Z"/>',
  KpiIcon.target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="0.8"/>',
};

double _seg(double t, double start, double dur, [Curve curve = Ease.spring]) => curve.transform(((t - start) / dur).clamp(0.0, 1.0));

/// 0 → 1 → 0 → 1… (animation « alternate »).
double _pingPong(double x) {
  final m = x % 2;
  return m <= 1 ? m : 2 - m;
}

/// Carte « point clé » animée : entrée en cascade, halo de sa couleur, reflet qui la balaie une fois,
/// anneau d'objectif qui se trace (et brille à 100 %), barres qui poussent une à une.
/// Tout attend que la carte arrive à l'écran : elle est sous le graphique, on la découvre en faisant défiler.
class KpiCard extends StatefulWidget {
  const KpiCard({super.key, required this.kpi, required this.index});

  final Kpi kpi;
  final int index;

  @override
  State<KpiCard> createState() => _KpiCardState();
}

class _KpiCardState extends State<KpiCard> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 3600));
  bool _started = false;

  bool get _done => (widget.kpi.ratio ?? 0) >= 1 && (widget.kpi.value ?? 0) > 0;

  void _start() {
    if (_started) return;
    _started = true;
    _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final skip = reduceMotion(context);
    return InView(
      threshold: 0.2,
      builder: (context, inView) {
        if (inView) WidgetsBinding.instance.addPostFrameCallback((_) => _start());
        return AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final t = skip ? 99.0 : (_started ? _c.value * 3600 : -1.0);
            return _card(t);
          },
        );
      },
    );
  }

  Widget _card(double t) {
    final k = widget.kpi;
    final i = widget.index;
    final base = i * 0.05;
    final started = t >= 0;
    final enter = started ? _seg(t, base, 0.65) : 0.0;
    final pop = started ? _seg(t, 0.15 + base, 0.7) : 0.0;
    final sheen = started ? _seg(t, 0.35 + base, 1.1, Curves.easeOut) : 0.0;
    final pulse = _done && started && t > 1.4 ? 0.75 + 0.25 * Curves.easeInOut.transform(_pingPong((t - 1.4) / 2.6)) : 0.8;

    return Opacity(
      opacity: enter.clamp(0.0, 1.0),
      child: Transform.translate(
        offset: Offset(0, (1 - enter) * 16),
        child: Transform.scale(
          scale: 0.96 + 0.04 * enter,
          child: Pressable(
            scale: 0.97,
            onTap: () {},
            child: ClipRRect(
              borderRadius: BorderRadius.circular(radius),
              child: Container(
                color: C.surface,
                child: Stack(
                  children: [
                    // Halo de la couleur du point clé, dans le coin de l'icône.
                    Positioned.fill(
                      child: Opacity(
                        opacity: _done ? pulse.clamp(0.0, 1.0) : 0.8,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: RadialGradient(center: Alignment.topRight, radius: 1.1, colors: [k.color.withValues(alpha: 0.24), Colors.transparent], stops: const [0, 0.62]),
                          ),
                        ),
                      ),
                    ),
                    // Un reflet balaie la carte une fois, à son arrivée.
                    if (sheen > 0 && sheen < 1)
                      Positioned.fill(child: CustomPaint(painter: _SheenPainter(sheen))),
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                        Row(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                          Expanded(child: Padding(padding: const EdgeInsets.only(top: 2), child: Text(k.label.toUpperCase(), style: T.eyebrow, maxLines: 2, overflow: TextOverflow.ellipsis))),
                          const SizedBox(width: 8),
                          Transform.translate(
                            offset: const Offset(4, -4),
                            child: Transform.scale(
                              scale: 0.4 + 0.6 * pop,
                              child: Transform.rotate(
                                angle: -0.35 * (1 - pop),
                                child: Opacity(
                                  opacity: pop.clamp(0.0, 1.0),
                                  child: Container(
                                    width: 30,
                                    height: 30,
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(color: k.color.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(9)),
                                    child: k.icon == KpiIcon.streak ? const Flame(intensity: 1, size: 14) : Svg(_icons[k.icon]!, size: 18, color: k.color),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ]),
                        const SizedBox(height: 4),
                        Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.centerLeft,
                                child: CountUnit(value: started ? k.value : 0, decimals: k.decimals, signed: k.signed, unit: k.unit),
                              ),
                              if (k.delta != null) _delta(k.delta!, started ? _seg(t, 0.6 + base, 0.5) : 0),
                            ]),
                          ),
                          if (k.ratio != null) SizedBox(width: 46, height: 46, child: _ring(t, base)),
                        ]),
                        if (k.spark != null && k.spark!.values.length >= 2)
                          Padding(
                            padding: const EdgeInsets.only(top: 10),
                            child: SizedBox(height: 30, child: CustomPaint(size: const Size(double.infinity, 30), painter: _SparkPainter(k.spark!, k.color, t))),
                          ),
                        Padding(padding: const EdgeInsets.only(top: 6), child: Text(k.hint, style: T.small)),
                      ]),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _delta(KpiDelta d, double v) {
    final text = tr('{n} %', {'n': n0(d.pct.abs())});
    final arrow = d.pct > 0 ? '▲' : (d.pct < 0 ? '▼' : '=');
    final color = d.good ? C.okSoft : C.badSoft;
    return Opacity(
      opacity: v.clamp(0.0, 1.0),
      child: Transform.translate(
        offset: Offset(0, (1 - v) * 6),
        child: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
            decoration: BoxDecoration(color: (d.good ? C.ok : C.bad).withValues(alpha: 0.15), borderRadius: BorderRadius.circular(999)),
            child: Semantics(
              label: tr('${d.pct > 0 ? 'en hausse' : d.pct < 0 ? 'en baisse' : 'stable'} de {n} % {vs}', {'n': n0(d.pct.abs()), 'vs': d.label}),
              child: Text.rich(
                TextSpan(children: [
                  TextSpan(text: '$arrow $text ', style: TextStyle(fontWeight: FontWeight.w700, color: color)),
                  TextSpan(text: d.label, style: TextStyle(fontWeight: FontWeight.w500, color: color.withValues(alpha: 0.75))),
                ]),
                style: const TextStyle(fontSize: 12),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _ring(double t, double base) {
    final k = widget.kpi;
    final draw = t < 0 ? 0.0 : _seg(t, 0.25 + base, 1.2);
    final check = t < 0 ? 0.0 : _seg(t, 1.2 + base, 0.5, Curves.easeOut);
    return Semantics(
      label: k.ratioLabel ?? tr('{n} % des jours', {'n': ((k.ratio ?? 0) * 100).round()}),
      child: Stack(clipBehavior: Clip.none, alignment: Alignment.center, children: [
      CustomPaint(size: const Size(46, 46), painter: _MiniRingPainter(k.color, (k.ratio ?? 0).clamp(0.0, 1.0), draw, _done, check)),
      if (!_done) Text('${((k.ratio ?? 0) * 100).round()}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, height: 1)),
      if (_done && t > 0)
        for (final (top, right, delay) in const [(-6.0, -4.0, 0.0), (36.0, -8.0, 0.8), (-2.0, 38.0, 1.6)])
          Positioned(top: top, right: right, child: _Sparkle(t: t, delay: delay)),
    ]));
  }
}

class _Sparkle extends StatelessWidget {
  const _Sparkle({required this.t, required this.delay});
  final double t, delay;

  @override
  Widget build(BuildContext context) {
    final p = ((t - delay) / 2.4) % 1;
    final v = p < 0.55 ? 0.0 : (p < 0.75 ? (p - 0.55) / 0.2 : 1 - (p - 0.75) / 0.25);
    return Opacity(
      opacity: v.clamp(0.0, 1.0),
      child: Transform.rotate(angle: v * math.pi / 4, child: Transform.scale(scale: v, child: const SizedBox(width: 8, height: 8, child: CustomPaint(painter: _StarPainter()))))
    );
  }
}

class _StarPainter extends CustomPainter {
  const _StarPainter();

  @override
  void paint(Canvas canvas, Size s) {
    final p = Path()
      ..moveTo(4, 0)
      ..lineTo(4.96, 3.04)
      ..lineTo(8, 4)
      ..lineTo(4.96, 4.96)
      ..lineTo(4, 8)
      ..lineTo(3.04, 4.96)
      ..lineTo(0, 4)
      ..lineTo(3.04, 3.04)
      ..close();
    canvas.drawPath(p, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(_StarPainter old) => false;
}

class _SheenPainter extends CustomPainter {
  _SheenPainter(this.t);
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width * 0.45;
    final left = -size.width * 0.6 + t * size.width * 1.8;
    final r = Rect.fromLTWH(left, 0, w, size.height);
    canvas.drawRect(
      r,
      Paint()..shader = LinearGradient(colors: [Colors.transparent, Colors.white.withValues(alpha: 0.07), Colors.transparent], begin: const Alignment(-1, -0.3), end: const Alignment(1, 0.3)).createShader(r),
    );
  }

  @override
  bool shouldRepaint(_SheenPainter old) => old.t != t;
}

class _MiniRingPainter extends CustomPainter {
  _MiniRingPainter(this.color, this.ratio, this.draw, this.done, this.check);
  final Color color;
  final double ratio, draw, check;
  final bool done;

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 40;
    canvas.scale(k);
    const c = Offset(20, 20);
    final track = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4.5
      ..color = color.withValues(alpha: 0.2);
    canvas.drawCircle(c, 16, track);
    final sweep = ratio * math.pi * 2 * draw;
    if (sweep > 0.01) {
      if (done) {
        canvas.drawArc(
          Rect.fromCircle(center: c, radius: 16),
          -math.pi / 2,
          sweep,
          false,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 4.5
            ..strokeCap = StrokeCap.round
            ..color = color
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.5),
        );
      }
      canvas.drawArc(
        Rect.fromCircle(center: c, radius: 16),
        -math.pi / 2,
        sweep,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4.5
          ..strokeCap = StrokeCap.round
          ..color = color,
      );
    }
    if (done && check > 0) {
      final p = Path()
        ..moveTo(14, 20.5)
        ..lineTo(18, 24.5)
        ..lineTo(26, 16);
      final m = p.computeMetrics().first;
      canvas.drawPath(
        m.extractPath(0, m.length * check),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..color = color,
      );
    }
  }

  @override
  bool shouldRepaint(_MiniRingPainter old) => true;
}

/// Barres de la période, mises à l'échelle avec la ligne d'objectif ; elles poussent une à une.
class _SparkPainter extends CustomPainter {
  _SparkPainter(this.spark, this.color, this.t);
  final KpiSpark spark;
  final Color color;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final vals = spark.values;
    final n = vals.length;
    final mx = (math.max(spark.goal ?? 0, vals.fold<double>(0, (m, v) => math.max(m, v ?? 0))) * 1.1);
    final max = mx == 0 ? 1.0 : mx;
    final gap = n > 20 ? 0.8 : 2.0;
    final w = (100 - gap * (n - 1)) / n;
    // Toutes les barres arrivent en moins d'une seconde, quelle que soit la période.
    final step = math.min(45.0, 700 / n) / 1000;
    canvas.scale(size.width / 100, 1);

    for (var i = 0; i < n; i++) {
      final v = vals[i];
      final empty = v == null || v == 0;
      final met = !empty && spark.goal != null && (spark.better == 'low' ? v <= spark.goal! : v >= spark.goal!);
      final h = empty ? 1.5 : math.max(1.5, (v / max) * 30);
      final grow = t < 0 ? 0.0 : _seg(t, 0.2 + i * step, 0.6);
      final hh = h * grow;
      final x = i * (w + gap);
      final paint = Paint()
        ..color = empty ? C.surface3.withValues(alpha: 0.6) : color.withValues(alpha: met ? 1 : 0.4);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, 30 - hh, w, hh), const Radius.circular(1)), paint);
    }
    if (spark.goal != null && spark.goal! > 0) {
      final y = 30 - (spark.goal! / max) * 30;
      final p = Paint()
        ..color = C.text.withValues(alpha: 0.45)
        ..strokeWidth = 1 / (size.width / 100);
      for (double x = 0; x < 100; x += 6 / (size.width / 100)) {
        canvas.drawLine(Offset(x, y), Offset(math.min(100, x + 3 / (size.width / 100)), y), p);
      }
    }
  }

  @override
  bool shouldRepaint(_SparkPainter old) => old.t != t || old.spark != spark;
}
