import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/charts.dart';
import '../../shared/count_up.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';

double _seg(double t, double start, double dur, [Curve curve = Ease.spring]) => curve.transform(((t - start) / dur).clamp(0.0, 1.0));

enum _Range { m1, m3, m6, y1, all }

const _ranges = [
  (_Range.m1, '1M', '1M', 1),
  (_Range.m3, '3M', '3M', 3),
  (_Range.m6, '6M', '6M', 6),
  (_Range.y1, '1A', '1Y', 12),
  (_Range.all, 'Tout', 'All', null),
];

/// Parcours depuis la première pesée : poids actuel, évolution totale, progression vers l'objectif,
/// estimation d'arrivée et courbe de toutes les pesées. Un point de la courbe choisi ouvre son scan corporel.
class WeightJourney extends StatefulWidget {
  const WeightJourney({super.key, required this.logs, required this.target, required this.selected, required this.onPick});

  /// Toutes les pesées, dans l'ordre chronologique (au moins une).
  final List<WeightLog> logs;
  final double? target;

  /// Pesée mise en avant sur la courbe.
  final String? selected;
  final ValueChanged<String> onPick;

  @override
  State<WeightJourney> createState() => _WeightJourneyState();
}

class _WeightJourneyState extends State<WeightJourney> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 6));
  bool _started = false;
  _Range _range = _Range.all;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  WeightLog get _first => widget.logs.first;
  WeightLog get _last => widget.logs.last;
  double get _change => _last.weightKg - _first.weightKg;

  /// Objectif de perte (cible sous la première pesée) ou de prise de poids.
  bool get _losing => widget.target == null || widget.target! <= _first.weightKg;
  bool get _changeGood => _losing ? _change <= 0 : _change >= 0;

  double get _progress {
    final t = widget.target;
    final start = _first.weightKg;
    if (t == null || t == start) return t == null ? 0 : 100;
    return ((start - _last.weightKg) / (start - t) * 100).clamp(0.0, 100.0);
  }

  bool get _reached => widget.target != null && _progress >= 100;

  double? get _remaining {
    final t = widget.target;
    if (t == null) return null;
    final left = _losing ? _last.weightKg - t : t - _last.weightKg;
    return left > 0 ? left : null;
  }

  /// Rythme moyen sur les 8 dernières semaines (ou depuis le début s'il est plus récent), en kg/semaine.
  double? get _recentRate {
    final since = addDays(_last.date, -56);
    final ref = widget.logs.firstWhere((l) => l.date.compareTo(since) >= 0, orElse: () => _first);
    final days = fromIso(_last.date).difference(fromIso(ref.date)).inDays;
    return days >= 7 ? (_last.weightKg - ref.weightKg) / days * 7 : null;
  }

  String? get _eta {
    final rate = _recentRate;
    final left = _remaining;
    if (rate == null || left == null || _reached) return null;
    final towards = _losing ? -rate : rate;
    if (towards < 0.05) return null;
    final days = (left / towards * 7).round();
    if (days > 3 * 365) return null;
    return dateFormat('d MMMM y').format(fromIso(addDays(_last.date, days)));
  }

  List<LinePoint> get _points {
    final months = _ranges.firstWhere((r) => r.$1 == _range).$4;
    final logs = months == null ? widget.logs : widget.logs.where((l) => l.date.compareTo(addMonths(_last.date, -months)) >= 0).toList();
    // Une étiquette d'axe sur ~5 pour rester lisible.
    final every = math.max(1, (logs.length / 5).ceil());
    return [
      for (var i = 0; i < logs.length; i++)
        LinePoint(
          key: logs[i].date,
          axisLabel: i % every == 0 ? formatShortDay(logs[i].date) : '',
          title: formatLongDate(fromIso(logs[i].date)),
          value: logs[i].weightKg,
        ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final skip = reduceMotion(context);
    return InView(
      threshold: 0.2,
      builder: (context, inView) {
        if (inView && !_started) {
          _started = true;
          WidgetsBinding.instance.addPostFrameCallback((_) => _c.forward());
        }
        return AnimatedBuilder(
          animation: _c,
          builder: (context, _) => _build(skip ? 99.0 : (_started ? _c.value * 6 : -1.0)),
        );
      },
    );
  }

  Widget _build(double t) {
    final started = t >= 0;
    final pop = started ? _seg(t, 0.3, 0.6) : 0.0;
    final eta = _eta;
    final points = _points;
    final good = _changeGood ? C.okSoft : C.badSoft;

    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Eyebrow(tr('Poids actuel'), swatch: null),
              FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: CountUnit(value: started ? _last.weightKg : 0, decimals: 1, unit: 'kg', style: T.valueXl)),
              Padding(padding: const EdgeInsets.only(top: 2), child: Text(tr('Pesée du {date}', {'date': formatShortDay(_last.date)}), style: T.small)),
            ]),
          ),
          if (widget.logs.length > 1)
            Opacity(
              opacity: pop.clamp(0.0, 1.0),
              child: Transform.scale(
                scale: 0.6 + 0.4 * pop,
                alignment: Alignment.centerRight,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(color: (_changeGood ? C.ok : C.bad).withValues(alpha: 0.13), borderRadius: BorderRadius.circular(14)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Transform.rotate(angle: _change > 0 ? math.pi : 0, child: Svg('<path d="M12 5v14M6 13l6 6 6-6"/>', size: 22, color: good, stroke: 2.6)),
                    const SizedBox(width: 8),
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${n1(_change.abs())} kg', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, height: 1.15, color: good)),
                      Text(tr('depuis le {date}', {'date': formatShortDay(_first.date)}), style: TextStyle(fontSize: 11, height: 1.15, color: good.withValues(alpha: 0.85))),
                    ]),
                  ]),
                ),
              ),
            ),
        ]),

        if (widget.target != null) _journey(t),

        if (eta != null)
          _fadeUp(
            t,
            0.8,
            Container(
              margin: const EdgeInsets.only(top: 14),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), gradient: LinearGradient(colors: [C.ok.withValues(alpha: 0.14), C.ok.withValues(alpha: 0.03)])),
              child: Row(children: [
                Svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', size: 20, color: C.okSoft),
                const SizedBox(width: 10),
                Expanded(
                  child: Text.rich(TextSpan(children: [
                    TextSpan(text: '${tr('À ce rythme, objectif atteint vers le')} '),
                    TextSpan(text: eta, style: const TextStyle(fontWeight: FontWeight.w700)),
                    const TextSpan(text: '.'),
                  ]), style: const TextStyle(fontSize: 14)),
                ),
              ]),
            ),
          ),

        Padding(
          padding: const EdgeInsets.only(top: 18, bottom: 10),
          child: Segmented<_Range>(
            options: [for (final r in _ranges) (r.$1, I18n.instance.isEnglish ? r.$3 : r.$2)],
            value: _range,
            onChanged: (r) => setState(() => _range = r),
          ),
        ),
        if (points.length > 1) ...[
          LineChart(points: points, target: widget.target, selected: widget.selected, onPick: widget.onPick, label: tr('Évolution du poids')),
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Center(child: Text(tr('Touchez un point pour voir le scan corporel de cette pesée.'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: C.text2))),
          ),
        ] else
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Center(child: Text(tr('Une seule pesée sur cette plage.'), style: const TextStyle(fontSize: 12, color: C.text2))),
          ),
      ]),
    );
  }

  Widget _fadeUp(double t, double at, Widget child) {
    final v = t < 0 ? 0.0 : _seg(t, at, 0.5);
    return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - v) * 8), child: child));
  }

  // ── Parcours première pesée → objectif ──

  double _pingPong(double x) {
    final m = x % 2;
    return m <= 1 ? m : 2 - m;
  }

  Widget _journey(double t) {
    final fillT = t < 0 ? 0.0 : _seg(t, 0.2, 1.4);
    final progress = _progress * fillT;
    final pinAt = math.max(3.0, math.min(94.0, _progress)) * fillT;
    final bubble = t < 0 ? 0.0 : _seg(t, 1.4, 0.5);
    final remaining = _remaining;
    final target = widget.target!;

    return Padding(
      padding: const EdgeInsets.only(top: 44, bottom: 4),
      child: Semantics(
        label: tr('Départ {start} kg, actuel {current} kg, objectif {target} kg : {pct} % du chemin.', {'start': n1(_first.weightKg), 'current': n1(_last.weightKg), 'target': n1(target), 'pct': _progress.round()}),
        child: Column(children: [
          LayoutBuilder(builder: (context, box) {
            final width = box.maxWidth;
            final pulse = _reached && t > 1.6 ? _pingPong((t - 1.6) / 1.6) : 0.0;
            return SizedBox(
              height: 10,
              child: Stack(clipBehavior: Clip.none, children: [
                Container(decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(5))),
                Container(
                  width: width * progress / 100,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(5),
                    gradient: const LinearGradient(colors: [Color(0xFF1F9D55), Color(0xFF30D158), Color(0xFF7EE2A0)], stops: [0, 0.6, 1]),
                    boxShadow: [BoxShadow(color: C.ok.withValues(alpha: 0.45), blurRadius: 12)],
                  ),
                ),
                // première pesée
                Positioned(left: -4, top: -2, child: Container(width: 14, height: 14, decoration: BoxDecoration(color: const Color(0xFF1F9D55), shape: BoxShape.circle, border: Border.all(color: C.surface, width: 3)))),
                // objectif
                Positioned(
                  left: width - 21,
                  top: -10,
                  child: Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: C.surface, width: 2),
                      color: _reached ? null : C.surface2,
                      gradient: _reached ? const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFFFF1B8), Color(0xFFE0A526)]) : null,
                      boxShadow: _reached ? [BoxShadow(color: const Color(0xFFFFD23F).withValues(alpha: 0.4 + 0.45 * pulse), blurRadius: 8 + 12 * pulse)] : null,
                    ),
                    child: Svg('<path d="M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>', size: 17, color: _reached ? const Color(0xFF3A2A00) : C.text2, stroke: 1.8),
                  ),
                ),
                // position actuelle
                Positioned(
                  left: width * pinAt / 100 - 10,
                  top: -5,
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: Stack(clipBehavior: Clip.none, alignment: Alignment.center, children: [
                      Container(
                        width: 20,
                        height: 20,
                        decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle, border: Border.all(color: C.ok, width: 4), boxShadow: [BoxShadow(color: C.ok.withValues(alpha: 0.25), spreadRadius: 4)]),
                      ),
                      Positioned(
                        bottom: 28,
                        child: Opacity(
                          opacity: bubble.clamp(0.0, 1.0),
                          child: Transform.translate(
                            offset: Offset(0, (1 - bubble) * 6),
                            child: Transform.scale(
                              scale: 0.6 + 0.4 * bubble,
                              child: Column(mainAxisSize: MainAxisSize.min, children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(color: C.ok, borderRadius: BorderRadius.circular(8)),
                                  child: Text(n1(_last.weightKg), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF04290F)), softWrap: false),
                                ),
                                CustomPaint(size: const Size(8, 4), painter: _TipPainter()),
                              ]),
                            ),
                          ),
                        ),
                      ),
                    ]),
                  ),
                ),
              ]),
            );
          }),
          const SizedBox(height: 12),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(tr('Première pesée'), style: const TextStyle(fontSize: 13, color: C.text2)),
                Text('${n1(_first.weightKg)} kg', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
              ]),
            ),
            Column(children: [
              if (_reached)
                Text(tr('Objectif atteint !'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: C.okSoft))
              else ...[
                Text(tr('{n} % du chemin', {'n': _progress.round()}), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                if (remaining != null) Text(tr('plus que {n} kg', {'n': n1(remaining)}), style: const TextStyle(fontSize: 13, color: C.text2)),
              ],
            ]),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(tr('Objectif'), style: const TextStyle(fontSize: 13, color: C.text2)),
                Text('${n1(target)} kg', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
              ]),
            ),
          ]),
        ]),
      ),
    );
  }
}

class _TipPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawPath(
      Path()
        ..moveTo(0, 0)
        ..lineTo(size.width, 0)
        ..lineTo(size.width / 2, size.height)
        ..close(),
      Paint()..color = C.ok,
    );
  }

  @override
  bool shouldRepaint(_TipPainter old) => false;
}
