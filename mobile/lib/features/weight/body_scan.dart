import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/count_up.dart';
import '../../shared/ui.dart';
import '../trends/body_composition.dart';

/// Repère de la scène (360 × 460) : la silhouette (200 × 440) est centrée, décalée de [_ox] / [_oy].
const _ox = 80.0;
const _oy = 10.0;

/// Moitié droite de la silhouette, du haut du crâne à l'entrejambe (repère 200 × 440, axe x = 100).
/// La moitié gauche est son miroir ; le contour est lissé en spline de Catmull-Rom.
const _half = <(double, double)>[
  (100, 12), (111, 15), (117, 25), (118.5, 37), (116, 49), (111, 58), (108, 64), (109, 72), (121, 78), (137, 82),
  (147, 91), (151, 106), (153, 130), (156, 158), (160, 188), (164, 216), (168, 232), (168, 247), (163, 256), (157, 250),
  (154, 232), (150, 210), (145, 182), (141, 154), (138, 130), (135, 117), (132, 140), (128, 166), (127, 190), (132, 214),
  (136, 240), (135, 276), (129, 316), (130, 346), (125, 386), (121, 408), (128, 419), (125, 428), (109, 428), (106, 414),
  (108, 386), (110, 346), (107, 316), (105, 282), (102, 256), (100, 248), //
];

Path _silhouette() {
  final left = _half.sublist(1, _half.length - 1).reversed.map((p) => (200 - p.$1, p.$2));
  final pts = [..._half, ...left].map((p) => Offset(p.$1 + _ox, p.$2 + _oy)).toList();
  final n = pts.length;
  final path = Path()..moveTo(pts[0].dx, pts[0].dy);
  for (var i = 0; i < n; i++) {
    final p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    final c1 = Offset(p1.dx + (p2.dx - p0.dx) / 6, p1.dy + (p2.dy - p0.dy) / 6);
    final c2 = Offset(p2.dx - (p3.dx - p1.dx) / 6, p2.dy - (p3.dy - p1.dy) / 6);
    path.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, p2.dx, p2.dy);
  }
  return path..close();
}

final Path _body = _silhouette();
final ui.PathMetric _bodyMetric = _body.computeMetrics().first;

/// Points de la trame (un tous les 4,5, calée sur l'origine de la scène), limités à la silhouette.
final Float32List _dots = () {
  final box = _body.getBounds();
  final out = <double>[];
  for (var y = 2.25; y < 460; y += 4.5) {
    for (var x = 2.25; x < 360; x += 4.5) {
      if (x >= box.left - 1 && x <= box.right + 1 && y >= box.top - 1 && y <= box.bottom + 1) out.addAll([x, y]);
    }
  }
  return Float32List.fromList(out);
}();

enum _Side { left, right }

class _SpotDef {
  const _SpotDef(this.key, this.short, this.side, this.y, this.at, this.icon);
  final String key, short, icon;
  final _Side side;
  final double y;
  final Offset at;
}

/// Mesures placées sur le corps : point d'ancrage (repère de la scène) et hauteur de l'étiquette.
const _spots = [
  _SpotDef('bodyWaterPct', 'Eau', _Side.left, 112, Offset(163, 138),
      'M3 15c2 0 2-1.5 4.5-1.5S10 15 12 15s2.5-1.5 4.5-1.5S19 15 21 15M3 19.5c2 0 2-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5M12 3c1.8 2.2 3 3.8 3 5.3a3 3 0 0 1-6 0C9 6.8 10.2 5.2 12 3Z'),
  _SpotDef('bodyFatPct', 'Graisse', _Side.left, 222, Offset(158, 214), 'M12 3.5c3.4 4.2 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.4-6 5.8-10.2Z'),
  _SpotDef('boneMassKg', 'Os', _Side.left, 332, Offset(165, 372),
      'M8.2 5.6a2.4 2.4 0 1 0-2.6 2.6 2.4 2.4 0 1 0 2.9 2.9l4.4 4.4a2.4 2.4 0 1 0 2.9 2.9 2.4 2.4 0 1 0 2.6-2.6 2.4 2.4 0 1 0-2.9-2.9l-4.4-4.4a2.4 2.4 0 1 0-2.9-2.9Z'),
  _SpotDef('heartRateBpm', 'Cœur', _Side.right, 112, Offset(191, 134), 'M12 20s-7.5-4.6-7.5-10.4A4.1 4.1 0 0 1 12 7.3a4.1 4.1 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20ZM6 12.5h3l1.5-2.5 2.5 5 1.5-2.5H18'),
  _SpotDef('visceralFat', 'Viscérale', _Side.right, 222, Offset(183, 202), 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z'),
  _SpotDef('skeletalMuscleKg', 'Muscle', _Side.right, 332, Offset(199, 300), 'M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11'),
];

/// Mesures sans emplacement sur le corps : en pastilles sous la silhouette.
const _chipKeys = ['basalMetabolismKcal', 'proteinPct', 'bmi', 'fatFreeMassKg'];

/// Durée du balayage (s), synchronisée avec la barre « Analyse… ».
const _scanS = 1.8;

const _holo = Color(0xFFFF8A3D);
const _ease = Cubic(0.25, 0.1, 0.25, 1);
const _easeOut = Cubic(0, 0, 0.58, 1);
const _easeInOut = Cubic(0.45, 0, 0.55, 1);
const _trace = Cubic(0.65, 0, 0.35, 1);
const _pop = Cubic(0.34, 1.56, 0.64, 1);
const _calloutIn = Cubic(0.34, 1.4, 0.64, 1);

class _Delta {
  const _Delta(this.text, this.tone, this.up);
  final String text;

  /// 'ok', 'bad' ou 'none'.
  final String tone;
  final bool up;
}

/// Écart entre deux mesures, arrondi à [decimals] : « +0,3 kg », « −0,6 pt » ou « = ».
/// Vert s'il va dans le bon sens ; « goal » suit l'objectif de poids (baisse si on vise une perte).
_Delta _measureDelta(double now, double before, int decimals, String unit, String better, bool losing) {
  final p = math.pow(10, decimals);
  final d = ((now - before) * p).round() / p;
  if (d == 0) return const _Delta('=', 'none', true);
  final upIsGood = better == 'up' || (better == 'goal' && !losing);
  final f = numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}');
  return _Delta('${d > 0 ? '+' : '−'}${f.format(d.abs())}$unit', (d > 0) == upIsGood ? 'ok' : 'bad', d > 0);
}

Color _toneColor(String tone) => switch (tone) { 'ok' => C.okSoft, 'bad' => C.badSoft, _ => C.text2 };

/// Échelle des balances Huawei / Tanita : 1-9 normal, 10-14 élevé, 15 et plus très élevé.
({String label, Color color}) _visceralStatus(double v) => v < 9.5
    ? (label: tr('Normal'), color: const Color(0xFF7EE2A0))
    : v < 14.5
        ? (label: tr('Élevé'), color: const Color(0xFFFFC46B))
        : (label: tr('Très élevé'), color: const Color(0xFFFF8A80));

class _Measure {
  _Measure({required this.key, required this.label, required this.color, required this.value, required this.text, required this.unit, required this.delta});
  final String key, label, text, unit;
  final Color color;
  final double? value;
  final _Delta? delta;
}

/// Scan corporel d'une pesée : silhouette holographique balayée par un faisceau, mesures de la balance
/// accrochées aux zones du corps (graisse, eau, os, cœur, graisse viscérale, muscle), évolution par rapport
/// au relevé précédent. Chaque changement de pesée relance le balayage.
class BodyScan extends StatefulWidget {
  const BodyScan({super.key, required this.logs, required this.date, required this.losing});

  /// Toutes les pesées, dans l'ordre chronologique : sert à trouver les relevés précédents.
  final List<WeightLog> logs;

  /// Date de la pesée affichée (yyyy-MM-dd).
  final String date;

  /// Objectif de perte : la baisse du poids et de l'IMC est alors une bonne nouvelle.
  final bool losing;

  @override
  State<BodyScan> createState() => _BodyScanState();
}

class _BodyScanState extends State<BodyScan> with SingleTickerProviderStateMixin {
  /// Secondes écoulées depuis le début du balayage : alimente le dessin de la scène.
  final _time = ValueNotifier<double>(0);

  /// Avancement de l'analyse en % (100 = terminé).
  final _pct = ValueNotifier<int>(0);
  late final Ticker _ticker = createTicker(_tick);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _restart());
  }

  @override
  void didUpdateWidget(BodyScan old) {
    super.didUpdateWidget(old);
    if (old.date != widget.date) _restart();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _time.dispose();
    _pct.dispose();
    super.dispose();
  }

  /// Chaque nouvelle pesée relance l'analyse : pourcentage qui monte, puis coche.
  void _restart() {
    if (!mounted) return;
    _ticker.stop();
    if (reduceMotion(context)) {
      _time.value = 30;
      _pct.value = 100;
      return;
    }
    _time.value = 0;
    _pct.value = 0;
    _ticker.start();
  }

  void _tick(Duration d) {
    final s = d.inMicroseconds / 1e6;
    _time.value = s;
    final t = (s / _scanS).clamp(0.0, 1.0);
    final pct = t >= 1 ? 100 : math.min(99, (_easeInOut.transform(t) * 100).round());
    if (pct != _pct.value) _pct.value = pct;
  }

  // ── Données ──

  int get _index {
    final i = widget.logs.indexWhere((l) => l.date == widget.date);
    return i >= 0 ? i : widget.logs.length - 1;
  }

  WeightLog get _log => widget.logs[_index];

  /// Dernière valeur connue d'une mesure avant la pesée affichée.
  double? _before(String key) {
    for (var i = _index - 1; i >= 0; i--) {
      final v = key == 'weightKg' ? widget.logs[i].weightKg : widget.logs[i].composition[key];
      if (v != null) return v;
    }
    return null;
  }

  _Measure _measure(String key) {
    final field = compositionFields.firstWhere((f) => f.key == key);
    final value = _log.composition[key];
    final before = value == null ? null : _before(key);
    final unit = field.unit.isEmpty ? '' : (field.unit == '%' ? '%' : ' ${tr(field.unit)}');
    return _Measure(
      key: key,
      label: field.label,
      color: field.color,
      value: value,
      text: value == null ? '' : field.format(value),
      unit: unit,
      delta: value == null || before == null ? null : _measureDelta(value, before, field.decimals, field.unit == '%' ? ' pt' : unit, field.better, widget.losing),
    );
  }

  int get _measured => _log.composition.isEmpty ? 0 : compositionFields.where((f) => _log.composition[f.key] != null).length;

  // ── Construction ──

  @override
  Widget build(BuildContext context) {
    final l = _log;
    final prev = _before('weightKg');
    final wd = prev == null ? null : _measureDelta(l.weightKg, prev, 1, ' kg', 'goal', widget.losing);
    final spots = [for (final s in _spots) _measure(s.key)];
    final chips = [for (final k in _chipKeys) _measure(k)].where((c) => c.value != null).toList();
    final measured = _measured;

    final label = [
      tr('Scan corporel'),
      '${numberFormat('#,##0.0').format(l.weightKg)} kg',
      for (final m in [...spots, ...chips].where((m) => m.value != null)) '${tr(m.label)} ${m.text}${m.unit}',
    ].join(', ');

    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF1F1410), C.surface], stops: [0, 0.55]),
        ),
        child: Stack(children: [
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(center: Alignment.topCenter, radius: 1.1, colors: [_holo.withValues(alpha: 0.16), Colors.transparent], stops: const [0, 0.6]),
                ),
              ),
            ),
          ),
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(center: const Alignment(0, 0.1), radius: 0.75, colors: [_holo.withValues(alpha: 0.1), Colors.transparent], stops: const [0, 1]),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              _header(l, wd),
              // Recréée à chaque pesée : le balayage et l'arrivée des mesures se rejouent.
              KeyedSubtree(key: ValueKey(l.date), child: _stage(spots, label)),
              _progress(measured),
              if (chips.isNotEmpty) _chips(chips),
              if (measured == 0)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(tr('Seul le poids a été relevé ce jour-là. Collez le relevé complet de votre balance pour voir graisse, muscle, eau…'), style: const TextStyle(fontSize: 13, color: C.text2)),
                ),
            ]),
          ),
        ]),
      ),
    );
  }

  Widget _header(WeightLog l, _Delta? wd) {
    return Row(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Eyebrow(tr('Scan corporel')),
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
              CountUp(key: ValueKey('w${l.date}'), value: l.weightKg, decimals: 1, duration: const Duration(milliseconds: 1200), style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w800, height: 1.05, color: C.text, fontFeatures: [ui.FontFeature.tabularFigures()])),
              const SizedBox(width: 4),
              const Text('KG', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: C.text2)),
            ])),
          ),
          Text(formatWeekdayDate(l.date), style: const TextStyle(fontSize: 13, color: C.text2)),
        ]),
      ),
      if (wd != null) _WeightPill(key: ValueKey('p${l.date}'), delta: wd),
    ]);
  }

  Widget _stage(List<_Measure> spots, String label) {
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 440),
        child: Padding(
          padding: const EdgeInsets.only(top: 8),
          child: LayoutBuilder(builder: (context, box) {
            final w = box.maxWidth;
            final h = w * 460 / 360;
            return Semantics(
              label: label,
              image: true,
              child: SizedBox(
                width: w,
                height: h,
                child: Stack(clipBehavior: Clip.none, children: [
                  Positioned.fill(
                    child: ExcludeSemantics(
                      child: RepaintBoundary(
                        child: CustomPaint(
                          painter: _ScenePainter(
                            time: _time,
                            measures: spots,
                            reduced: reduceMotion(context),
                          ),
                        ),
                      ),
                    ),
                  ),
                  for (var i = 0; i < _spots.length; i++)
                    Positioned(
                      top: (_spots[i].y - 22) / 460 * h,
                      left: _spots[i].side == _Side.left ? 0 : null,
                      right: _spots[i].side == _Side.right ? 0 : null,
                      width: 108 / 360 * w,
                      child: _Appear(
                        delay: Duration(milliseconds: (_scanS * 0.4 * 1000 + i * 90).round()),
                        duration: const Duration(milliseconds: 600),
                        child: _callout(_spots[i], spots[i]),
                      ),
                    ),
                ]),
              ),
            );
          }),
        ),
      ),
    );
  }

  Widget _callout(_SpotDef def, _Measure m) {
    final right = def.side == _Side.right;
    final c = m.color;
    final has = m.value != null;
    final em = !has
        ? null
        : m.delta != null
            ? Text(m.delta!.text, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: _toneColor(m.delta!.tone)), maxLines: 1)
            : def.key == 'visceralFat'
                ? () {
                    final st = _visceralStatus(m.value!);
                    return Text(st.label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: st.color), maxLines: 1);
                  }()
                : null;
    return Row(
      textDirection: right ? ui.TextDirection.rtl : ui.TextDirection.ltr,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 32,
          height: 32,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: has ? Color.alphaBlend(c.withValues(alpha: 0.14), const Color(0xD9141416)) : Colors.white.withValues(alpha: 0.04),
            border: Border.all(color: has ? c.withValues(alpha: 0.45) : Colors.white.withValues(alpha: 0.08)),
            boxShadow: has ? [BoxShadow(color: c.withValues(alpha: 0.25), blurRadius: 14)] : null,
          ),
          child: Svg('<path d="${def.icon}"/>', size: 17, color: has ? c : C.text3, stroke: 1.8),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            alignment: right ? Alignment.topRight : Alignment.topLeft,
            child: Column(crossAxisAlignment: right ? CrossAxisAlignment.end : CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Text(tr(def.short), style: const TextStyle(fontSize: 12, color: C.text2, height: 1.15), maxLines: 1),
              if (has) ...[
                Text.rich(
                  TextSpan(children: [
                    TextSpan(text: m.text),
                    TextSpan(text: m.unit, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: C.text2)),
                  ]),
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, height: 1.15, color: C.text),
                  maxLines: 1,
                ),
                if (em != null) em,
              ] else
                const Text('—', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, height: 1.15, color: C.text3)),
            ]),
          ),
        ),
      ],
    );
  }

  Widget _progress(int measured) {
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: ValueListenableBuilder<int>(
        valueListenable: _pct,
        builder: (context, pct, _) {
          final done = pct >= 100;
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            SizedBox(
              height: 20,
              child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                if (done)
                  _Appear(
                    key: const ValueKey('done'),
                    delay: Duration.zero,
                    duration: const Duration(milliseconds: 400),
                    pop: false,
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', size: 16, color: C.okSoft, stroke: 2.4),
                      const SizedBox(width: 6),
                      Text(measured > 0 ? tr('{n} mesures relevées', {'n': measured}) : tr('Pesée sans composition corporelle'), style: const TextStyle(fontSize: 13, color: C.text)),
                    ]),
                  )
                else ...[
                  Text(tr('Analyse…'), style: const TextStyle(fontSize: 13, color: C.text2)),
                  Text('$pct %', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Color(0xFFFFC48A))),
                ],
              ]),
            ),
            const SizedBox(height: 6),
            Container(
              height: 6,
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(color: C.surface3, borderRadius: BorderRadius.circular(3)),
              child: Align(
                alignment: Alignment.centerLeft,
                child: FractionallySizedBox(
                  widthFactor: done ? 1 : (pct / 100).clamp(0.0, 1.0),
                  child: Container(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(3),
                      gradient: LinearGradient(colors: done ? const [Color(0xFF1F9D55), Color(0xFF30D158)] : const [Color(0xFFFF6A1F), Color(0xFFFFB066)]),
                      boxShadow: [BoxShadow(color: (done ? C.ok : _holo).withValues(alpha: done ? 0.45 : 0.6), blurRadius: 10)],
                    ),
                  ),
                ),
              ),
            ),
          ]);
        },
      ),
    );
  }

  Widget _chips(List<_Measure> chips) {
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: LayoutBuilder(builder: (context, box) {
        final cols = math.max(1, ((box.maxWidth + 8) / (140 + 8)).floor());
        final w = (box.maxWidth - 8 * (cols - 1)) / cols;
        return Wrap(spacing: 8, runSpacing: 8, children: [
          for (var i = 0; i < chips.length; i++)
            SizedBox(
              width: w,
              child: _Appear(
                delay: Duration(milliseconds: (_scanS * 0.6 * 1000 + i * 80).round()),
                duration: const Duration(milliseconds: 550),
                child: _chip(chips[i]),
              ),
            ),
        ]);
      }),
    );
  }

  Widget _chip(_Measure c) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.05), borderRadius: BorderRadius.circular(14), border: Border.all(color: Colors.white.withValues(alpha: 0.05))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: c.color, boxShadow: [BoxShadow(color: c.color, blurRadius: 8)])),
          const SizedBox(width: 6),
          Expanded(child: Text(tr(c.label), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: C.text2))),
        ]),
        const SizedBox(height: 2),
        Text.rich(
          TextSpan(children: [
            TextSpan(text: c.text),
            TextSpan(text: c.unit, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: C.text2)),
          ]),
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: C.text),
        ),
        if (c.delta != null) Text(c.delta!.text, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: _toneColor(c.delta!.tone))),
      ]),
    );
  }
}

/// Entrée d'un élément après [delay] : monte de 8 px en grossissant, avec un petit rebond.
class _Appear extends StatefulWidget {
  const _Appear({super.key, required this.delay, required this.duration, required this.child, this.pop = true});

  final Duration delay, duration;
  final Widget child;
  final bool pop;

  @override
  State<_Appear> createState() => _AppearState();
}

class _AppearState extends State<_Appear> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration);
  Timer? _timer;
  bool _skip = false;

  @override
  void initState() {
    super.initState();
    if (widget.delay == Duration.zero) {
      _c.forward();
    } else {
      _timer = Timer(widget.delay, () {
        if (!_skip) _c.forward();
      });
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (reduceMotion(context)) {
      _skip = true;
      _c.value = 1;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (_, child) {
        final v = widget.pop ? _calloutIn.transform(_c.value) : Curves.ease.transform(_c.value);
        if (!widget.pop) return Opacity(opacity: v.clamp(0.0, 1.0), child: child);
        return Opacity(
          opacity: v.clamp(0.0, 1.0),
          child: Transform.translate(offset: Offset(0, (1 - v) * 8), child: Transform.scale(scale: 0.9 + 0.1 * v, child: child)),
        );
      },
    );
  }
}

/// Écart de poids avec la pesée précédente : une pastille qui surgit.
class _WeightPill extends StatefulWidget {
  const _WeightPill({super.key, required this.delta});
  final _Delta delta;

  @override
  State<_WeightPill> createState() => _WeightPillState();
}

class _WeightPillState extends State<_WeightPill> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 550));
  late final Timer _timer = Timer(const Duration(milliseconds: 300), _c.forward);

  @override
  void initState() {
    super.initState();
    _timer;
  }

  @override
  void dispose() {
    _timer.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.delta;
    final color = d.tone == 'none' ? C.text2 : _toneColor(d.tone);
    final bg = d.tone == 'none' ? Colors.white.withValues(alpha: 0.06) : (d.tone == 'ok' ? C.ok : C.bad).withValues(alpha: 0.13);
    final skip = reduceMotion(context);
    return AnimatedBuilder(
      animation: _c,
      builder: (_, child) {
        final v = skip ? 1.0 : _pop.transform(_c.value);
        return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.scale(scale: 0.4 + 0.6 * v, alignment: Alignment.topRight, child: child));
      },
      child: Container(
        padding: EdgeInsets.fromLTRB(d.text == '=' ? 11 : 26, 7, 11, 7),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
        child: Stack(clipBehavior: Clip.none, children: [
          if (d.text != '=')
            Positioned(
              left: -17,
              top: 4,
              child: Transform.rotate(angle: d.up ? 0 : math.pi, child: Svg('<path d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/>', size: 12, color: color, stroke: 2.2, viewBox: 12)),
            ),
          Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(d.text, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: color, height: 1.2)),
            Text(tr('vs pesée précédente'), style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: color.withValues(alpha: 0.85), height: 1.2)),
          ]),
        ]),
      ),
    );
  }
}

/// Étape [delay] s → [delay] + [dur] s d'une animation, courbée par [curve] ; 0 avant, 1 après.
double _step(double s, double delay, double dur, Curve curve) => curve.transform(((s - delay) / dur).clamp(0.0, 1.0));

/// Avancement 0..1 d'une animation en boucle qui démarre à [delay] ; null avant son départ.
double? _loop(double s, double delay, double dur) => s < delay ? null : ((s - delay) % dur) / dur;

/// La scène : sol lumineux, silhouette, trame, faisceau, liaisons et points d'ancrage des mesures.
class _ScenePainter extends CustomPainter {
  _ScenePainter({required this.time, required this.measures, required this.reduced}) : super(repaint: time);

  final ValueNotifier<double> time;
  final List<_Measure> measures;
  final bool reduced;

  @override
  void paint(Canvas canvas, Size size) {
    final s = time.value;
    canvas.save();
    canvas.scale(size.width / 360);

    // Sol : faisceau, plateau lumineux, anneaux qui pulsent.
    final beam = _step(s, 0, 1.2, _ease);
    final beamRect = const Rect.fromLTRB(120, 40, 240, 452);
    canvas.drawPath(
      Path()
        ..moveTo(120, 452)
        ..lineTo(150, 40)
        ..lineTo(210, 40)
        ..lineTo(240, 452)
        ..close(),
      Paint()..shader = ui.Gradient.linear(beamRect.bottomCenter, beamRect.topCenter, [_holo.withValues(alpha: 0.22 * beam), _holo.withValues(alpha: 0)]),
    );
    canvas.save();
    canvas.translate(180, 446);
    canvas.scale(120, 16);
    canvas.drawCircle(Offset.zero, 1, Paint()..shader = ui.Gradient.radial(Offset.zero, 1, [_holo.withValues(alpha: 0.45), _holo.withValues(alpha: 0)]));
    canvas.restore();
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = _holo.withValues(alpha: 0.55);
    canvas.drawOval(Rect.fromCenter(center: const Offset(180, 446), width: 184, height: 24), ring);
    _dashedOval(canvas, Rect.fromCenter(center: const Offset(180, 446), width: 124, height: 16), Paint()..style = PaintingStyle.stroke..strokeWidth = 1.2..color = _holo.withValues(alpha: 0.8), 3, 5, reduced ? 0 : (s / 8 % 1) * 64);
    if (!reduced) {
      final u = _loop(s, 0, 2.8)!;
      final e = _easeOut.transform(u);
      final sc = 0.6 + 0.75 * e;
      canvas.drawOval(
        Rect.fromCenter(center: const Offset(180, 446), width: 184 * sc, height: 24 * sc),
        Paint()..style = PaintingStyle.stroke..strokeWidth = 1.5 * sc..color = const Color(0xFFFFC48A).withValues(alpha: 0.8 * (1 - e)),
      );
    }

    // Silhouette : halo qui respire, remplissage, trame et bande de balayage découpées au corps.
    var halo = 0.55;
    if (!reduced) {
      final u = _loop(s, 1.2, 3.6);
      if (u != null) halo = u < 0.5 ? 0.4 + 0.35 * _easeInOut.transform(u * 2) : 0.75 - 0.35 * _easeInOut.transform((u - 0.5) * 2);
    }
    canvas.drawPath(_body, Paint()..style = PaintingStyle.stroke..strokeWidth = 5..color = _holo.withValues(alpha: halo)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5));

    final mat = _step(s, 0, 1.1, Curves.easeOut);
    final bb = _body.getBounds();
    canvas.drawPath(
      _body,
      Paint()
        ..shader = ui.Gradient.linear(bb.topCenter, bb.bottomCenter, [
          const Color(0xFFFFB066).withValues(alpha: 0.34 * mat),
          const Color(0xFFFF7A2E).withValues(alpha: 0.2 * mat),
          const Color(0xFFFF5A1F).withValues(alpha: 0.1 * mat),
        ], const [0, 0.55, 1]),
    );

    canvas.save();
    canvas.clipPath(_body);
    final dots = 0.55 * _step(s, 0.3, 1.4, Curves.easeOut);
    if (dots > 0) {
      canvas.drawRawPoints(ui.PointMode.points, _dots, Paint()..color = const Color(0xFFFFC48A).withValues(alpha: dots)..strokeWidth = 1.7..strokeCap = StrokeCap.round);
    }
    void band(double y, double alpha) {
      final r = Rect.fromLTWH(0, y, 360, 70);
      canvas.drawRect(
        r,
        Paint()
          ..shader = ui.Gradient.linear(r.topCenter, r.bottomCenter, [
            const Color(0xFFFF9A4D).withValues(alpha: 0),
            const Color(0xFFFFB066).withValues(alpha: 0.55 * alpha),
            const Color(0xFFFFF1E0).withValues(alpha: 0.95 * alpha),
          ], const [0, 0.85, 1]),
      );
    }

    if (!reduced) {
      if (s < _scanS) band(-70 + 520 * _step(s, 0, _scanS, _easeInOut), 1);
      final idle = _loop(s, 4.5, 2.6);
      if (idle != null) band(-70 + 520 * _easeInOut.transform(idle), 0.45);
    }
    canvas.restore();

    // Contour qui se trace.
    final tr = _step(s, 0, 1.6, _trace);
    canvas.drawPath(
      _bodyMetric.extractPath(0, _bodyMetric.length * tr),
      Paint()..style = PaintingStyle.stroke..strokeWidth = 1.2..strokeJoin = StrokeJoin.round..color = const Color(0xFFFFC48A),
    );

    // Laser du balayage.
    if (!reduced && s < _scanS) {
      final u = s / _scanS;
      final a = u < 0.08 ? u / 0.08 * 0.9 : (u < 0.9 ? 0.9 : (1 - u) / 0.1 * 0.9);
      final y = 10 + 435 * _easeInOut.transform(u);
      canvas.drawLine(Offset(40, y), Offset(320, y), Paint()..strokeWidth = 3..color = _holo.withValues(alpha: a)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3));
      canvas.drawLine(Offset(40, y), Offset(320, y), Paint()..strokeWidth = 1.2..color = const Color(0xFFFFF1E0).withValues(alpha: a));
    }

    // Liaisons étiquette → zone du corps, puis points d'ancrage.
    for (var i = 0; i < _spots.length; i++) {
      final m = measures[i];
      if (m.value == null) continue;
      final def = _spots[i];
      final x0 = def.side == _Side.left ? 106.0 : 254.0;
      final x1 = def.side == _Side.left ? 122.0 : 238.0;
      final y = def.y - 6;
      final wire = Path()
        ..moveTo(x0, y)
        ..lineTo(x1, y)
        ..lineTo(def.at.dx, def.at.dy);
      final p = _step(s, _scanS + i * 0.09, 0.6, _easeOut);
      if (p > 0) {
        final metric = wire.computeMetrics().first;
        canvas.drawPath(metric.extractPath(0, metric.length * p), Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = m.color.withValues(alpha: 0.75));
      }
      if (!reduced) {
        final u = _loop(s, _scanS + 0.3 + i * 0.09, 2.4);
        if (u != null) {
          final e = u < 0.7 ? _easeOut.transform(u / 0.7) : 1.0;
          canvas.drawCircle(def.at, 7 * (0.5 + 1.7 * e), Paint()..color = m.color.withValues(alpha: 0.55 * (1 - e)));
        }
      }
      final pop = _step(s, _scanS + i * 0.09, 0.45, _pop);
      if (pop > 0) {
        final r = 3.2 * (0.4 + 0.6 * pop);
        canvas.drawCircle(def.at, r, Paint()..color = m.color.withValues(alpha: pop.clamp(0.0, 1.0)));
        canvas.drawCircle(def.at, r, Paint()..style = PaintingStyle.stroke..strokeWidth = 1.2..color = const Color(0xFF1C1C1E).withValues(alpha: pop.clamp(0.0, 1.0)));
      }
    }
    canvas.restore();
  }

  /// Ellipse en tirets (longueur [dash], vide [gap]) décalée de [offset] : l'anneau intérieur tourne.
  void _dashedOval(Canvas canvas, Rect rect, Paint paint, double dash, double gap, double offset) {
    final metric = (Path()..addOval(rect)).computeMetrics().first;
    final period = dash + gap;
    for (var d = -offset; d < metric.length; d += period) {
      final a = math.max(0.0, d), b = math.min(metric.length, d + dash);
      if (b > a) canvas.drawPath(metric.extractPath(a, b), paint);
    }
  }

  @override
  bool shouldRepaint(_ScenePainter old) => old.measures != measures || old.reduced != reduced;
}
