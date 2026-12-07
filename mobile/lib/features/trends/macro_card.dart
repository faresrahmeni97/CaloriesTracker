import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/count_up.dart';
import '../../shared/ui.dart';

class _Macro {
  const _Macro(this.label, this.color, this.grams, this.kcal, this.goal, this.min, this.pct);
  final String label;
  final Color color;
  final double grams, kcal;
  final double? goal;
  final bool min;
  final int pct;
}

double _seg(double t, double start, double dur, [Curve curve = Ease.spring]) => curve.transform(((t - start) / dur).clamp(0.0, 1.0));

/// Répartition des calories : un anneau qui se dessine segment par segment (part de chaque macronutriment
/// dans les calories), puis chaque macro face à son objectif : minimum de protéines, maximum de glucides et lipides.
class MacroCard extends StatefulWidget {
  const MacroCard({super.key, required this.summary, required this.goals});

  final StatsSummary summary;
  final Goals? goals;

  @override
  State<MacroCard> createState() => _MacroCardState();
}

class _MacroCardState extends State<MacroCard> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 4));
  bool _started = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  List<_Macro> get _macros {
    final s = widget.summary;
    final g = widget.goals;
    final raw = [
      (tr('Protéines'), C.protein, s.avgProteinG, s.avgProteinG * 4, (g?.proteinMinG ?? 0) > 0 ? g!.proteinMinG : null, true),
      (tr('Glucides'), C.carbs, s.avgCarbsG, s.avgCarbsG * 4, g?.carbsMaxG, false),
      (tr('Lipides'), C.fat, s.avgFatG, s.avgFatG * 9, g?.fatMaxG, false),
    ];
    final total = raw.fold<double>(0, (a, m) => a + m.$4);
    final t = total == 0 ? 1 : total;
    return [for (final m in raw) _Macro(m.$1, m.$2, m.$3, m.$4, m.$5, m.$6, ((m.$4 / t) * 100).round())];
  }

  /// Statut face à l'objectif : un minimum se dépasse, un maximum se respecte.
  (String, String) _status(_Macro m) {
    if (m.goal == null || m.goal == 0) return ('—', 'none');
    final r = m.grams / m.goal!;
    if (m.min) {
      if (r >= 1) return ('✓ ${tr('Atteint')}', 'ok');
      return (tr('Manque {n} g', {'n': n0(m.goal! - m.grams)}), r >= 0.85 ? 'warn' : 'bad');
    }
    if (r <= 1) return ('✓ ${tr('Sous le max')}', 'ok');
    return ('+${n0(m.grams - m.goal!)} g', r <= 1.1 ? 'warn' : 'bad');
  }

  /// Échelle commune à la barre et au repère : l'objectif aux deux tiers, sauf si la valeur va plus loin.
  double _scale(_Macro m) => math.max(math.max(m.goal != null ? m.goal! * 1.5 : 0, m.grams * 1.1), 1);

  @override
  Widget build(BuildContext context) {
    final macros = _macros;
    final totalKcal = macros.fold<double>(0, (a, m) => a + m.kcal);
    final skip = reduceMotion(context);

    return InView(
      threshold: 0.25,
      builder: (context, inView) {
        if (inView && !_started) {
          _started = true;
          WidgetsBinding.instance.addPostFrameCallback((_) => _c.forward());
        }
        return AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final t = skip ? 99.0 : (_started ? _c.value * 4 : -1.0);
            return AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                LayoutBuilder(builder: (context, box) {
                  final narrow = box.maxWidth < 280;
                  final donut = SizedBox(
                    width: 132,
                    height: 132,
                    child: Semantics(
                      label: '${tr('Répartition des calories')} : ${macros.map((m) => '${m.label} ${m.pct} %').join(', ')}',
                      child: CustomPaint(painter: _DonutPainter(macros, totalKcal, t)),
                    ),
                  );
                  final legend = Column(children: [
                    for (var i = 0; i < macros.length; i++)
                      Padding(
                        padding: EdgeInsets.only(top: i == 0 ? 0 : 12),
                        child: _fadeUp(t, (250 + i * 120) / 1000, _legendRow(macros[i], t >= 0)),
                      ),
                  ]);
                  return narrow
                      ? Column(children: [donut, const SizedBox(height: 12), legend])
                      : Row(children: [donut, const SizedBox(width: 18), Expanded(child: legend)]);
                }),
                const Padding(
                  padding: EdgeInsets.only(top: 20, bottom: 10),
                  child: Text('FACE À VOS OBJECTIFS', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: C.text2)),
                ),
                for (var i = 0; i < macros.length; i++)
                  Padding(
                    padding: EdgeInsets.only(top: i == 0 ? 0 : 14),
                    child: _fadeUp(t, (500 + i * 120) / 1000, _goalRow(macros[i], t, i)),
                  ),
                Padding(
                  padding: const EdgeInsets.only(top: 18),
                  child: Text(tr("1 g de protéines ou de glucides apporte 4 kcal, 1 g de lipides 9 kcal : c'est ce qui fixe la part de chacun."), style: const TextStyle(fontSize: 12, color: C.text2, height: 1.4)),
                ),
              ]),
            );
          },
        );
      },
    );
  }

  Widget _fadeUp(double t, double at, Widget child) {
    final v = t < 0 ? 0.0 : _seg(t, at, 0.5);
    return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - v) * 8), child: child));
  }

  Widget _legendRow(_Macro m, bool started) {
    return Row(children: [
      Swatch(m.color),
      const SizedBox(width: 2),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(m.label, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
          Text('${n1(m.grams)} g · ${n0(m.kcal)} kcal', style: const TextStyle(fontSize: 12, color: C.text2)),
        ]),
      ),
      CountUnit(value: started ? m.pct.toDouble() : 0, unit: '', suffix: ' %', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: C.text)),
    ]);
  }

  Widget _goalRow(_Macro m, double t, int i) {
    final (text, tone) = _status(m);
    final (fg, bg) = switch (tone) {
      'ok' => (C.okSoft, C.ok.withValues(alpha: 0.15)),
      'warn' => (C.warn, C.warn.withValues(alpha: 0.13)),
      'bad' => (C.badSoft, C.bad.withValues(alpha: 0.15)),
      _ => (C.text2, C.surface2),
    };
    final scale = _scale(m);
    final fill = t < 0 ? 0.0 : math.min(1.0, m.grams / scale) * _seg(t, (600 + i * 120) / 1000, 1.1);
    final marker = m.goal != null && m.goal! > 0 ? (m.goal! / scale) : null;
    return Column(children: [
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Row(children: [Swatch(m.color), Text(m.label, style: const TextStyle(fontSize: 15))]),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
          decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
          child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: fg)),
        ),
      ]),
      const SizedBox(height: 6),
      Semantics(
        label: tr('{label} : {n} g par jour', {'label': m.label, 'n': n1(m.grams)}),
        child: SizedBox(
          height: 10,
          child: LayoutBuilder(builder: (context, box) {
            final w = box.maxWidth;
            return Stack(clipBehavior: Clip.none, children: [
              Container(decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(5))),
              Container(
                width: w * fill,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(5),
                  color: tone == 'bad' ? null : m.color,
                  // Au-delà du maximum : la fin de la barre vire au rouge.
                  gradient: tone == 'bad' ? LinearGradient(colors: [m.color, m.color, const Color(0xD9FF453A)], stops: const [0, 0.7, 1]) : null,
                ),
              ),
              if (marker != null)
                Positioned(
                  left: w * marker - 1,
                  top: -4,
                  bottom: -4,
                  child: Container(width: 2, decoration: BoxDecoration(color: C.text, borderRadius: BorderRadius.circular(1), boxShadow: const [BoxShadow(color: C.surface, spreadRadius: 2)])),
                ),
            ]);
          }),
        ),
      ),
      const SizedBox(height: 5),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Flexible(child: Text(tr('{n} g/j en moyenne', {'n': n1(m.grams)}), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: C.text2))),
        const SizedBox(width: 8),
        Text(m.goal != null && m.goal! > 0 ? '${m.min ? 'min.' : 'max.'} ${n0(m.goal)} g' : tr("pas d'objectif"), style: const TextStyle(fontSize: 12, color: C.text2)),
      ]),
    ]);
  }
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.macros, this.total, this.t);
  final List<_Macro> macros;
  final double total, t;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    const c = Offset(50, 50);
    const r = 42.0;
    final rect = Rect.fromCircle(center: c, radius: r);
    canvas.drawCircle(c, r, Paint()..style = PaintingStyle.stroke..strokeWidth = 13..color = C.surface2);

    const circ = 2 * math.pi * r;
    const gap = 3.0;
    var start = 0.0;
    final tot = total == 0 ? 1 : total;
    for (var i = 0; i < macros.length; i++) {
      final share = macros[i].kcal / tot;
      final len = math.max(0.0, share * circ - gap);
      final draw = t < 0 ? 0.0 : _seg(t, (150 + i * 280) / 1000, 0.9);
      final a0 = -math.pi / 2 + (start / circ) * math.pi * 2;
      final sweep = (len / circ) * math.pi * 2 * draw;
      if (sweep > 0) {
        canvas.drawArc(rect, a0, sweep, false, Paint()..style = PaintingStyle.stroke..strokeWidth = 13..strokeCap = StrokeCap.butt..color = macros[i].color);
      }
      start += share * circ;
    }

    void text(String s, double y, double size, FontWeight w, Color color) {
      final tp = TextPainter(text: TextSpan(text: s, style: TextStyle(fontSize: size, fontWeight: w, color: color)), textDirection: TextDirection.ltr)..layout();
      tp.paint(canvas, Offset(50 - tp.width / 2, y - tp.height / 2));
    }

    text(n0(total), 46, 17, FontWeight.w800, C.text);
    text(tr('kcal / jour'), 61, 7.5, FontWeight.w400, C.text2);
  }

  @override
  bool shouldRepaint(_DonutPainter old) => true;
}
