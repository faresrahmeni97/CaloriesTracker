import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/charts.dart';
import '../../shared/count_up.dart';
import '../../shared/ui.dart';
import 'body_composition.dart';

double _seg(double t, double start, double dur, [Curve curve = Ease.spring]) => curve.transform(((t - start) / dur).clamp(0.0, 1.0));

class _Fact {
  const _Fact(this.label, this.value, this.unit, this.hint, this.tone);
  final String label, value, unit, hint, tone;
}

String _signedKg(double v) {
  final r = (v * 10).round() / 10;
  return '${r > 0 ? '+' : r < 0 ? '−' : ''}${n1(r.abs())}';
}

/// Poids : le parcours départ → actuel → objectif, avec un curseur qui glisse jusqu'à la position actuelle,
/// puis les repères utiles (évolution sur la période, rythme, IMC), une estimation d'arrivée et la courbe.
class WeightCard extends StatefulWidget {
  const WeightCard({super.key, required this.weight, required this.goals, required this.points, this.onAddWeight});

  final WeightSummary weight;
  final Goals? goals;
  final List<LinePoint> points;
  final VoidCallback? onAddWeight;

  @override
  State<WeightCard> createState() => _WeightCardState();
}

class _WeightCardState extends State<WeightCard> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 6));
  bool _started = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  WeightSummary get _w => widget.weight;
  bool get _losing => _w.targetKg == null || _w.targetKg! <= _w.initialKg;
  double get _progress => (_w.progressToTargetPct ?? 0).clamp(0.0, 100.0);
  bool get _reached => _w.targetKg != null && _progress >= 100;

  double? get _remaining {
    if (_w.currentKg == null || _w.targetKg == null) return null;
    final left = _losing ? _w.currentKg! - _w.targetKg! : _w.targetKg! - _w.currentKg!;
    return left > 0 ? left : null;
  }

  /// Variation moyenne par semaine depuis le début du régime.
  double? get _rate {
    final start = widget.goals?.startDate;
    if (start == null || start.isEmpty || _w.currentDate == null || _w.changeSinceStartKg == null) return null;
    final days = fromIso(_w.currentDate!).difference(fromIso(start.substring(0, 10))).inDays;
    return days >= 7 ? (_w.changeSinceStartKg! / days) * 7 : null;
  }

  String? get _eta {
    final rate = _rate;
    final left = _remaining;
    if (rate == null || left == null || _w.currentDate == null || _reached) return null;
    final towards = _losing ? -rate : rate;
    if (towards < 0.05) return null;
    final days = ((left / towards) * 7).round();
    if (days > 3 * 365) return null;
    return dateFormat('d MMMM y').format(fromIso(addDays(_w.currentDate!, days)));
  }

  String _tone(double change) {
    if (change.abs() < 0.05) return 'none';
    return (_losing ? change < 0 : change > 0) ? 'ok' : 'bad';
  }

  List<_Fact> get _facts {
    final facts = <_Fact>[];
    final period = _w.periodChangeKg;
    facts.add(period == null ? _Fact(tr('Sur la période'), '—', '', tr('pas de pesée'), 'none') : _Fact(tr('Sur la période'), _signedKg(period), 'kg', tr('pesées de la période'), _tone(period)));
    final rate = _rate;
    facts.add(rate == null ? _Fact(tr('Rythme'), '—', '', tr('moins d’une semaine'), 'none') : _Fact(tr('Rythme'), _signedKg(rate), tr('kg/sem'), tr('depuis le début'), _tone(rate)));
    final h = widget.goals?.heightCm;
    if (h != null && h > 0 && _w.currentKg != null) {
      final bmi = _w.currentKg! / math.pow(h / 100, 2);
      final (hint, tone) = bmi < 18.5 ? (tr('maigreur'), 'warn') : (bmi < 25 ? (tr('poids normal'), 'ok') : (bmi < 30 ? (tr('surpoids'), 'warn') : (tr('obésité'), 'bad')));
      facts.add(_Fact(tr('IMC'), n1(bmi), '', hint, tone));
    } else if (_w.latest?.composition['bmi'] case final bmi?) {
      final tone = bmi < 18.5 ? 'warn' : (bmi < 25 ? 'ok' : (bmi < 30 ? 'warn' : 'bad'));
      facts.add(_Fact(tr('IMC'), n1(bmi), '', tr('mesuré par la balance'), tone));
    } else {
      facts.add(_Fact(tr('IMC'), '—', '', tr('taille à renseigner'), 'none'));
    }
    return facts;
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
          builder: (context, _) {
            final t = skip ? 99.0 : (_started ? _c.value * 6 : -1.0);
            return _build(t);
          },
        );
      },
    );
  }

  Widget _build(double t) {
    final w = _w;
    final started = t >= 0;
    final change = w.changeSinceStartKg;
    final changeGood = _losing ? (change ?? 0) <= 0 : (change ?? 0) >= 0;
    final pop = started ? _seg(t, 0.3, 0.6) : 0.0;
    final hasPoints = widget.points.any((p) => p.value != null);
    final eta = _eta;
    final facts = _facts;

    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Eyebrow(tr('Poids actuel')),
              CountUnit(value: started ? w.currentKg : 0, decimals: 1, unit: 'kg', style: T.valueXl),
              if (w.currentDate != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(tr('Pesée du {date}', {'date': dateFormat('d MMM').format(fromIso(w.currentDate!))}), style: T.small)),
            ]),
          ),
          if (change != null)
            Opacity(
              opacity: pop.clamp(0.0, 1.0),
              child: Transform.scale(
                scale: 0.6 + 0.4 * pop,
                alignment: Alignment.centerRight,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(color: (changeGood ? C.ok : C.bad).withValues(alpha: 0.13), borderRadius: BorderRadius.circular(14)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Transform.rotate(angle: change > 0 ? math.pi : 0, child: Svg('<path d="M12 5v14M6 13l6 6 6-6"/>', size: 22, color: changeGood ? C.okSoft : C.badSoft, stroke: 2.6)),
                    const SizedBox(width: 8),
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${n1(change.abs())} kg', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, height: 1.15, color: changeGood ? C.okSoft : C.badSoft)),
                      Text(tr('depuis le début'), style: TextStyle(fontSize: 11, height: 1.15, color: (changeGood ? C.okSoft : C.badSoft).withValues(alpha: 0.85))),
                    ]),
                  ]),
                ),
              ),
            ),
        ]),

        if (w.targetKg != null) _journey(t),

        Padding(
          padding: const EdgeInsets.only(top: 18),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (var i = 0; i < facts.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              Expanded(child: _fadeUp(t, (450 + i * 110) / 1000, _fact(facts[i]))),
            ],
          ]),
        ),

        if (w.latest != null && w.latest!.composition.isNotEmpty) _fadeUp(t, 0.5, _composition(w.latest!, w.previous)),

        if (hasPoints && widget.onAddWeight != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: AppButton(tr('Saisir une pesée'), style: BtnStyle.secondary, onPressed: widget.onAddWeight),
          ),

        if (eta != null)
          _fadeUp(
            t,
            0.8,
            Container(
              margin: const EdgeInsets.only(top: 12),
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

        if (hasPoints)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              LineChart(points: widget.points, target: w.targetKg),
              if (w.targetKg != null)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Row(children: [
                    Container(width: 16, height: 0, decoration: BoxDecoration(border: Border(top: BorderSide(color: C.text.withValues(alpha: 0.6), width: 1.5)))),
                    const SizedBox(width: 8),
                    Text(tr('{label} : {value}', {'label': tr('Objectif'), 'value': '${n1(w.targetKg)} kg'}), style: T.small),
                  ]),
                ),
            ]),
          )
        else
          Container(
            margin: const EdgeInsets.only(top: 16),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: C.surface3, width: 1.5)),
            child: Row(children: [
              Svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z"/>', size: 28, color: C.text2, stroke: 1.8),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tr('Aucune pesée sur cette période'), style: const TextStyle(fontSize: 14)),
                  Text(tr('La courbe apparaît dès la première pesée.'), style: const TextStyle(fontSize: 12, color: C.text2)),
                ]),
              ),
              if (widget.onAddWeight != null) AppButton(tr('Peser'), style: BtnStyle.secondary, full: false, onPressed: widget.onAddWeight),
            ]),
          ),
      ]),
    );
  }

  Widget _fadeUp(double t, double at, Widget child) {
    final v = t < 0 ? 0.0 : _seg(t, at, 0.5);
    return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - v) * 8), child: child));
  }

  Widget _fact(_Fact f) {
    final color = switch (f.tone) { 'ok' => C.okSoft, 'warn' => C.warn, 'bad' => C.badSoft, _ => C.text };
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(12)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(f.label.toUpperCase(), style: T.eyebrow.copyWith(fontSize: 11), maxLines: 1, overflow: TextOverflow.ellipsis),
        const SizedBox(height: 2),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text.rich(TextSpan(children: [
            TextSpan(text: f.value),
            if (f.unit.isNotEmpty) TextSpan(text: ' ${f.unit}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: C.text2)),
          ]), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: color)),
        ),
        const SizedBox(height: 2),
        Text(f.hint, style: const TextStyle(fontSize: 11, color: C.text2), maxLines: 1, overflow: TextOverflow.ellipsis),
      ]),
    );
  }

  /// Évolution d'une mesure depuis le relevé précédent : (texte, couleur), null sans relevé précédent.
  (String, Color)? _delta(double now, double? before, int decimals, String unit, String better) {
    if (before == null) return null;
    final p = math.pow(10, decimals);
    final d = ((now - before) * p).round() / p;
    if (d == 0) return ('=', C.text2);
    final up = better == 'up' || (better == 'goal' && !_losing);
    final text = numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(d.abs());
    return ('${d > 0 ? '+' : '−'}$text$unit', (d > 0) == up ? C.okSoft : C.badSoft);
  }

  /// Mesures de la balance à la dernière pesée (les absentes sont omises), avec l'évolution depuis
  /// le relevé précédent : vert si elle va dans le bon sens, rouge sinon.
  Widget _composition(WeightLog latest, WeightLog? previous) {
    String unitOf(CompositionField f) => f.unitLabel.isEmpty ? '' : (f.unit == '%' ? '%' : ' ${f.unitLabel}');
    final items = <(String, String, String, (String, Color)?)>[
      if (previous != null) (tr('Poids'), n1(latest.weightKg), ' kg', _delta(latest.weightKg, previous.weightKg, 1, ' kg', 'goal')),
      for (final f in compositionFields)
        if (latest.composition[f.key] case final v?)
          // Écart en points pour les pourcentages.
          (tr(f.label), f.format(v), unitOf(f), _delta(v, previous?.composition[f.key], f.decimals, f.unit == '%' ? ' pt' : unitOf(f), f.better)),
    ];
    final short = dateFormat('d MMM');
    var subtitle = tr('Pesée du {date}', {'date': short.format(fromIso(latest.date))});
    if (previous != null) subtitle += ' · ${tr('vs {date}', {'date': short.format(fromIso(previous.date))})}';

    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(14)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(child: Eyebrow(tr('Composition corporelle'), style: T.eyebrow.copyWith(fontSize: 12))),
          Flexible(child: Text(subtitle, style: const TextStyle(fontSize: 12, color: C.text2), textAlign: TextAlign.right)),
        ]),
        const SizedBox(height: 10),
        LayoutBuilder(builder: (context, box) {
          final cols = (box.maxWidth / 104).floor().clamp(2, 5);
          final width = (box.maxWidth - (cols - 1) * 12) / cols;
          return Wrap(spacing: 12, runSpacing: 10, children: [
            for (final (label, value, unit, delta) in items)
              SizedBox(
                width: width,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(label, style: const TextStyle(fontSize: 11, color: C.text2), maxLines: 1, overflow: TextOverflow.ellipsis),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text.rich(TextSpan(children: [
                      TextSpan(text: value),
                      if (unit.isNotEmpty) TextSpan(text: unit, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: C.text2)),
                    ]), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                  ),
                  if (delta != null) Text(delta.$1, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: delta.$2)),
                ]),
              ),
          ]);
        }),
      ]),
    );
  }

  // ── Parcours départ → objectif ──

  Widget _journey(double t) {
    final w = _w;
    final fillT = t < 0 ? 0.0 : _seg(t, 0.2, 1.4);
    final progress = _progress * fillT;
    final pinAt = (math.max(3.0, math.min(94.0, _progress))) * fillT;
    final bubble = t < 0 ? 0.0 : _seg(t, 1.4, 0.5);
    final remaining = _remaining;

    return Padding(
      padding: const EdgeInsets.only(top: 44, bottom: 4),
      child: Semantics(
        label: tr('Départ {start} kg, actuel {current} kg, objectif {target} kg : {pct} % du chemin.', {'start': n1(w.initialKg), 'current': n1(w.currentKg), 'target': n1(w.targetKg), 'pct': _progress.round()}),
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
                // départ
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
                                  child: Text(n1(w.currentKg), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF04290F)), softWrap: false),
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
                Text(tr('Départ'), style: TextStyle(fontSize: 13, color: C.text2)),
                Text('${n1(w.initialKg)} kg', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
              ]),
            ),
            Column(children: [
              if (_reached)
                Text(tr('Objectif atteint !'), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: C.okSoft))
              else ...[
                Text(tr('{n} % du chemin', {'n': _progress.round()}), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                if (remaining != null) Text(tr('plus que {n} kg', {'n': n1(remaining)}), style: const TextStyle(fontSize: 13, color: C.text2)),
              ],
            ]),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(tr('Objectif'), style: TextStyle(fontSize: 13, color: C.text2)),
                Text('${n1(w.targetKg)} kg', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
              ]),
            ),
          ]),
        ]),
      ),
    );
  }

  double _pingPong(double x) {
    final m = x % 2;
    return m <= 1 ? m : 2 - m;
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
