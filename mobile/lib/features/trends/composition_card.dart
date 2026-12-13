import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/charts.dart';
import '../../shared/count_up.dart';
import '../../shared/ui.dart';
import 'body_composition.dart';

/// Décomposition de Huawei Health : poids ≈ eau + protéines + graisse + minéraux osseux (en kg).
const _masses = [
  (key: 'water', label: 'Eau', color: Color(0xFF64D2FF)),
  (key: 'protein', label: 'Protéines', color: Color(0xFFFFD60A)),
  (key: 'fat', label: 'Graisse', color: Color(0xFFFF6482)),
  (key: 'bone', label: 'Os', color: Color(0xFFE5E5EA)),
];

typedef _Zone = ({double to, Color color, String label});

const List<_Zone> _bmiZones = [
  (to: 18.5, color: Color(0xFF64A8FF), label: 'Insuffisant'),
  (to: 25, color: Color(0xFF30D158), label: 'Normal'),
  (to: 30, color: Color(0xFFFF9F0A), label: 'Surpoids'),
  (to: 40, color: Color(0xFFFF453A), label: 'Obésité'),
];

/// Échelle des balances Huawei / Tanita : 1-9 normal, 10-14 élevé, 15 et plus très élevé.
const List<_Zone> _visceralZones = [
  (to: 9.5, color: Color(0xFF30D158), label: 'Normal'),
  (to: 14.5, color: Color(0xFFFF9F0A), label: 'Élevé'),
  (to: 30, color: Color(0xFFFF453A), label: 'Très élevé'),
];

typedef _Delta = ({String text, Color color, Color bg, bool up, bool same});

/// Avancement 0→1 d'une étape de la chorégraphie qui commence à [start] s et dure [dur] s.
double _seg(double t, double start, double dur, [Curve curve = Ease.spring]) => curve.transform(((t - start) / dur).clamp(0.0, 1.0));

bool _hasComposition(WeightLog l) => l.composition.isNotEmpty;

/// Composition corporelle sur la période : anneau eau / protéines / graisse / os, verdict (recomposition…),
/// jauges IMC et graisse viscérale, une tuile par mesure avec sa courbe, et le détail de la mesure choisie.
class CompositionCard extends StatefulWidget {
  const CompositionCard({super.key, required this.logs, required this.from, required this.losing, this.onAdd, this.periodLabel = 'sur la période'});

  /// Pesées de la période, plus quelques jours avant (pour trouver un relevé de référence), dans l'ordre.
  final List<WeightLog> logs;

  /// Début de la période (yyyy-MM-dd) : les pesées antérieures ne servent que de référence.
  final String from;

  /// Objectif de perte : l'IMC et le poids qui baissent sont alors une bonne nouvelle.
  final bool losing;
  final VoidCallback? onAdd;

  /// Libellé (français, traduit à l'affichage) de la comparaison avec le début de la période.
  final String periodLabel;

  @override
  State<CompositionCard> createState() => _CompositionCardState();
}

class _CompositionCardState extends State<CompositionCard> with TickerProviderStateMixin {
  /// Entrée : 4 s de chorégraphie (anneau, légende, verdict, jauges, tuiles).
  late final AnimationController _intro = AnimationController(vsync: this, duration: const Duration(seconds: 4));

  /// Ambiance en boucle : reflet du verdict, étincelles, pulsations, balance qui sautille.
  late final AnimationController _loop = AnimationController(vsync: this, duration: const Duration(milliseconds: 3600));
  bool _started = false;
  bool _comparePrevious = true;
  String? _picked;

  @override
  void dispose() {
    _intro.dispose();
    _loop.dispose();
    super.dispose();
  }

  // ── Données ──

  List<WeightLog> get _scaleLogs => widget.logs.where(_hasComposition).toList();
  List<WeightLog> get _inPeriod => _scaleLogs.where((l) => l.date.compareTo(widget.from) >= 0).toList();
  WeightLog? get _latest => _inPeriod.isEmpty ? null : _inPeriod.last;

  /// Relevé précédent : celui d'avant le dernier, éventuellement antérieur à la période.
  WeightLog? get _previous {
    final latest = _latest;
    if (latest == null) return null;
    final all = _scaleLogs;
    final i = all.indexOf(latest);
    return i > 0 ? all[i - 1] : null;
  }

  WeightLog? get _periodStart {
    final logs = _inPeriod;
    return logs.length > 1 ? logs.first : _previous;
  }

  WeightLog? get _reference => _comparePrevious ? _previous : _periodStart;

  Map<String, double> _massesOf(WeightLog? l) {
    if (l == null) return {};
    double? pct(String k) => l.composition[k] == null ? null : l.weightKg * l.composition[k]! / 100;
    return {
      if (pct('bodyWaterPct') case final v?) 'water': v,
      if (pct('proteinPct') case final v?) 'protein': v,
      if (pct('bodyFatPct') case final v?) 'fat': v,
      if (l.composition['boneMassKg'] case final v?) 'bone': v,
    };
  }

  String _num(double v, int decimals) => numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(v);

  String _unitOf(String unit) => unit.isEmpty ? '' : (unit == '%' ? '%' : ' ${tr(unit)}');

  _Delta? _delta(double now, double? before, int decimals, String unit, String better) {
    if (before == null) return null;
    final p = math.pow(10, decimals);
    final d = ((now - before) * p).round() / p;
    if (d == 0) return (text: '=', color: C.text2, bg: Colors.white.withValues(alpha: 0.06), up: true, same: true);
    final upIsGood = better == 'up' || (better == 'goal' && !widget.losing);
    final good = (d > 0) == upIsGood;
    return (
      text: '${d > 0 ? '+' : '−'}${_num(d.abs(), decimals)}$unit',
      color: good ? C.okSoft : C.badSoft,
      bg: (good ? C.ok : C.bad).withValues(alpha: 0.14),
      up: d > 0,
      same: false,
    );
  }

  // ── Construction ──

  @override
  Widget build(BuildContext context) {
    final skip = reduceMotion(context);
    return InView(
      threshold: 0.15,
      builder: (context, inView) {
        if (inView && !_started) {
          _started = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted) return;
            _intro.forward();
            if (!skip) _loop.repeat();
          });
        }
        return AnimatedBuilder(
          animation: Listenable.merge([_intro, _loop]),
          builder: (context, _) {
            final t = skip ? 99.0 : (_started ? _intro.value * 4 : -1.0);
            final loop = skip ? 0.0 : _loop.value;
            final latest = _latest;
            return latest == null ? _empty(loop) : _card(latest, t, loop);
          },
        );
      },
    );
  }

  Widget _card(WeightLog latest, double t, double loop) {
    final started = t >= 0;
    final masses = _massesOf(latest);
    final before = _massesOf(_reference);
    final present = _masses.where((m) => masses[m.key] != null).toList();
    final total = present.fold<double>(0, (s, m) => s + masses[m.key]!);
    final ring = present.length >= 2;

    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        // ── Anneau + légende ──
        Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
          SizedBox(
            width: 140,
            height: 140,
            child: Stack(alignment: Alignment.center, children: [
              // Halo qui respire au centre.
              if (started)
                Opacity(
                  opacity: (math.sin(loop * 2 * math.pi) * 0.5 + 0.5) * 0.9 * _seg(t, 1.6, 0.6),
                  child: Container(
                    width: 104,
                    height: 104,
                    decoration: const BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(colors: [Color(0x3864D2FF), Color(0x0064D2FF)]),
                    ),
                  ),
                ),
              CustomPaint(
                size: const Size(140, 140),
                painter: _RingPainter(
                  segments: [for (final m in present) (frac: masses[m.key]! / total, color: m.color)],
                  progress: [for (var i = 0; i < present.length; i++) started ? _seg(t, 0.25 + i * 0.22, 0.9) : 0.0],
                  spin: started ? _seg(t, 0.1, 1.6, Curves.easeOutBack) : 0,
                ),
              ),
              Column(mainAxisSize: MainAxisSize.min, children: [
                CountUp(value: started ? latest.weightKg : 0, decimals: 1, duration: const Duration(milliseconds: 1400), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, height: 1.05)),
                const Text('kg', style: TextStyle(fontSize: 13, color: C.text2)),
              ]),
            ]),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: ring
                ? Column(children: [
                    for (var i = 0; i < present.length; i++)
                      _slideIn(
                        t,
                        0.5 + i * 0.12,
                        _legendRow(
                          present[i],
                          masses[present[i].key]!,
                          masses[present[i].key]! / total * (started ? _seg(t, 0.6 + i * 0.12, 1.1) : 0),
                          _delta(masses[present[i].key]!, before[present[i].key], present[i].key == 'bone' ? 2 : 1, ' kg', present[i].key == 'fat' ? 'down' : 'up'),
                        ),
                      ),
                  ])
                : Text(tr('La répartition apparaît avec la masse grasse, l’eau et les protéines.'), style: T.small),
          ),
        ]),

        // ── Verdict ──
        _verdict(latest, t, loop),

        // ── Jauges ──
        _gauges(latest, t),

        // ── Tuiles ──
        const SizedBox(height: 20),
        Row(children: [
          Expanded(child: Eyebrow(tr('Mesures'))),
          _modeToggle(),
        ]),
        Padding(
          padding: const EdgeInsets.fromLTRB(2, 6, 2, 10),
          child: Text(
            _reference == null
                ? tr('Pas encore de relevé à comparer : la prochaine pesée montrera l’évolution.')
                : tr('Comparé au relevé du {date}', {'date': dateFormat('d MMM').format(fromIso(_reference!.date))}),
            style: const TextStyle(fontSize: 12, color: C.text2),
          ),
        ),
        _tiles(latest, t, loop),

        // ── Détail ──
        _detail(),

        if (widget.onAdd != null)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: AppButton(tr('Saisir une pesée'), style: BtnStyle.secondary, onPressed: widget.onAdd),
          ),
      ]),
    );
  }

  Widget _slideIn(double t, double at, Widget child) {
    final v = t < 0 ? 0.0 : _seg(t, at, 0.55);
    return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.translate(offset: Offset((1 - v) * 14, 0), child: child));
  }

  Widget _fadeUp(double t, double at, Widget child, {double dy = 10}) {
    final v = t < 0 ? 0.0 : _seg(t, at, 0.5);
    return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - v) * dy), child: child));
  }

  Widget _pop(double t, double at, Widget child, {double dur = 0.6}) {
    final v = t < 0 ? 0.0 : _seg(t, at, dur, Curves.easeOutBack);
    return Opacity(opacity: (t < 0 ? 0.0 : _seg(t, at, dur * 0.5)).clamp(0.0, 1.0), child: Transform.scale(scale: 0.6 + 0.4 * v, child: child));
  }

  Widget _legendRow(({String key, String label, Color color}) m, double kg, double share, _Delta? delta) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Column(children: [
        Row(children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(color: m.color, shape: BoxShape.circle)),
          const SizedBox(width: 8),
          Expanded(child: Text(tr(m.label), style: const TextStyle(fontSize: 14), maxLines: 1, overflow: TextOverflow.ellipsis)),
          Text.rich(TextSpan(children: [
            TextSpan(text: _num(kg, m.key == 'bone' ? 2 : 1)),
            const TextSpan(text: ' kg', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: C.text2)),
          ]), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          if (delta != null)
            SizedBox(width: 56, child: Text(delta.text, textAlign: TextAlign.right, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: delta.color))),
        ]),
        const SizedBox(height: 4),
        ClipRRect(
          borderRadius: BorderRadius.circular(2),
          child: SizedBox(
            height: 4,
            child: Stack(children: [
              Container(color: C.surface2),
              FractionallySizedBox(widthFactor: share.clamp(0.0, 1.0), child: Container(color: m.color)),
            ]),
          ),
        ),
      ]),
    );
  }

  // ── Verdict ──

  Widget _verdict(WeightLog latest, double t, double loop) {
    final ref = _periodStart;
    String kind, title, text;
    if (ref == null) {
      kind = 'first';
      title = tr('Premier relevé enregistré');
      text = tr('Le prochain montrera comment votre corps évolue.');
    } else {
      double? fat(WeightLog l) => l.composition['bodyFatPct'] == null ? null : l.weightKg * l.composition['bodyFatPct']! / 100;
      double? muscle(WeightLog l) => l.composition['skeletalMuscleKg'] ?? l.composition['fatFreeMassKg'];
      final f0 = fat(ref), f1 = fat(latest), m0 = muscle(ref), m1 = muscle(latest);
      final since = dateFormat('d MMM').format(fromIso(ref.date));
      String kg(double v) => '${v > 0 ? '+' : '−'}${_num(v.abs(), 1)} kg';
      if (f0 == null || f1 == null) {
        kind = 'stable';
        title = tr('Évolution en cours');
        text = tr('Ajoutez la masse grasse pour voir la recomposition.');
      } else {
        final df = f1 - f0;
        final dm = m0 != null && m1 != null ? m1 - m0 : null;
        final parts = [tr('{n} de graisse', {'n': kg(df)})];
        if (dm != null && dm.abs() >= 0.05) parts.add(tr('{n} de muscle', {'n': kg(dm)}));
        text = tr('{list} depuis le {date}.', {'list': parts.join(', '), 'date': since});
        if (df <= -0.1 && dm != null && dm >= 0.05) {
          kind = 'recomp';
          title = tr('Recomposition en cours');
        } else if (df <= -0.1) {
          kind = 'down';
          title = tr('La graisse fond');
          if (dm != null && dm <= -0.1) text += ' ${tr('Protéines et renforcement aident à garder le muscle.')}';
        } else if (df >= 0.1) {
          kind = 'up';
          title = tr('Graisse en hausse');
          text += ' ${tr('Un relevé ne fait pas une tendance.')}';
        } else {
          kind = 'stable';
          title = tr('Composition stable');
        }
      }
    }

    final (List<Color> bg, Color iconColor, String icon) = switch (kind) {
      'recomp' => ([const Color(0x3330D158), const Color(0x29FFD60A)], const Color(0xFF3A2A00), '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
      'down' => ([const Color(0x2E30D158), const Color(0x0A30D158)], C.okSoft, '<path d="M12 4v14M6 12l6 6 6-6"/>'),
      'up' => ([const Color(0x2EFF9F0A), const Color(0x0AFF9F0A)], const Color(0xFFFFC46B), '<path d="M12 20V6M6 12l6-6 6 6"/>'),
      'first' => ([const Color(0x2964D2FF), const Color(0x1FBF5AF2)], C.okSoft, '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
      _ => ([C.surface2, C.surface2], const Color(0xFF64D2FF), '<path d="M4 12h16M4 7h16M4 17h16"/>'),
    };
    final recomp = kind == 'recomp';
    final bob = recomp ? math.sin(loop * 2 * math.pi) : 0.0;

    return Padding(
      padding: const EdgeInsets.only(top: 18),
      child: _pop(
        t,
        1.2,
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(gradient: LinearGradient(colors: bg)),
            child: Stack(clipBehavior: Clip.none, children: [
              // Reflet doré qui balaie la bannière.
              if (recomp)
                Positioned.fill(
                  child: FractionalTranslation(
                    translation: Offset(-1.2 + 2.4 * Curves.easeInOut.transform((loop / 0.45).clamp(0.0, 1.0)), 0),
                    child: const DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(colors: [Color(0x00FFF1B8), Color(0x47FFF1B8), Color(0x00FFF1B8)], stops: [0.3, 0.5, 0.7]),
                      ),
                    ),
                  ),
                ),
              if (recomp) Positioned.fill(child: CustomPaint(painter: _SparklePainter(loop))),
              Row(children: [
                Transform.translate(
                  offset: Offset(0, -3 * bob),
                  child: Transform.rotate(
                    angle: -0.1 * bob,
                    child: Container(
                      width: 38,
                      height: 38,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(12),
                        color: recomp ? null : Colors.white.withValues(alpha: 0.08),
                        gradient: recomp ? const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFFFF1B8), Color(0xFFE0A526)]) : null,
                      ),
                      child: Svg(icon, size: 22, color: iconColor, stroke: 2),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 2),
                    Text(text, style: const TextStyle(fontSize: 13, color: C.text2)),
                  ]),
                ),
              ]),
            ]),
          ),
        ),
      ),
    );
  }

  // ── Jauges ──

  Widget _gauges(WeightLog latest, double t) {
    final list = <({String label, double value, double min, double max, List<_Zone> zones})>[
      if (latest.composition['bmi'] case final v?) (label: tr('IMC'), value: v, min: 15, max: 40, zones: _bmiZones),
      if (latest.composition['visceralFat'] case final v?) (label: tr('Graisse viscérale'), value: v, min: 1, max: 30, zones: _visceralZones),
    ];
    if (list.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Row(children: [
        for (var i = 0; i < list.length; i++) ...[
          if (i > 0) const SizedBox(width: 10),
          Expanded(
            child: _fadeUp(t, 0.6 + i * 0.12, () {
              final g = list[i];
              final zone = g.zones.firstWhere((z) => g.value < z.to, orElse: () => g.zones.last);
              final frac = ((g.value.clamp(g.min, g.max) - g.min) / (g.max - g.min)).toDouble();
              final needle = t < 0 ? 0.0 : _seg(t, 0.7 + i * 0.2, 1.6, Curves.easeOutBack);
              return Container(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
                decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(16)),
                child: Semantics(
                  label: '${g.label} ${_num(g.value, 1)}, ${tr(zone.label)}',
                  child: Column(children: [
                    AspectRatio(
                      aspectRatio: 120 / 70,
                      child: CustomPaint(painter: _GaugePainter(zones: g.zones, min: g.min, max: g.max, active: zone, needle: frac * needle)),
                    ),
                    const SizedBox(height: 2),
                    Text(g.label, style: const TextStyle(fontSize: 11, color: C.text2)),
                    Text(_num(g.value, 1), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                    Text(tr(zone.label), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: zone.color)),
                  ]),
                ),
              );
            }()),
          ),
        ],
      ]),
    );
  }

  // ── Bascule « vs relevé précédent » / « sur la période » ──

  Widget _modeToggle() {
    Widget option(String label, bool on, VoidCallback tap) => Expanded(
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () {
              HapticFeedback.selectionClick();
              tap();
            },
            child: Center(
              child: AnimatedDefaultTextStyle(
                duration: const Duration(milliseconds: 250),
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: on ? C.text : C.text2),
                child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
              ),
            ),
          ),
        );
    return Container(
      width: 230,
      height: 30,
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(10)),
      child: Stack(children: [
        AnimatedAlign(
          alignment: _comparePrevious ? Alignment.centerLeft : Alignment.centerRight,
          duration: const Duration(milliseconds: 450),
          curve: Curves.easeOutBack,
          child: FractionallySizedBox(
            widthFactor: 0.5,
            heightFactor: 1,
            child: Container(
              decoration: BoxDecoration(
                color: C.surface3,
                borderRadius: BorderRadius.circular(8),
                boxShadow: const [BoxShadow(color: Color(0x4D000000), blurRadius: 8, offset: Offset(0, 2))],
              ),
            ),
          ),
        ),
        Row(children: [
          option(tr('vs relevé précédent'), _comparePrevious, () => setState(() => _comparePrevious = true)),
          option(tr(widget.periodLabel), !_comparePrevious, () => setState(() => _comparePrevious = false)),
        ]),
      ]),
    );
  }

  // ── Tuiles ──

  String? get _selectedKey {
    final latest = _latest;
    if (latest == null) return null;
    final keys = compositionFields.map((f) => f.key).where((k) => latest.composition[k] != null).toList();
    if (_picked != null && keys.contains(_picked)) return _picked;
    return keys.contains('bodyFatPct') ? 'bodyFatPct' : (keys.isEmpty ? null : keys.first);
  }

  Widget _tiles(WeightLog latest, double t, double loop) {
    final ref = _reference;
    final logs = _inPeriod;
    final fields = compositionFields.where((f) => latest.composition[f.key] != null).toList();
    final selected = _selectedKey;
    return LayoutBuilder(builder: (context, box) {
      final cols = (box.maxWidth / 150).floor().clamp(2, 4);
      final width = (box.maxWidth - (cols - 1) * 8) / cols;
      return Wrap(spacing: 8, runSpacing: 8, children: [
        for (var i = 0; i < fields.length; i++)
          SizedBox(
            width: width,
            child: () {
              final f = fields[i];
              final value = latest.composition[f.key]!;
              final unit = _unitOf(f.unit);
              final delta = _delta(value, ref?.composition[f.key], f.decimals, f.unit == '%' ? ' pt' : unit, f.better);
              final series = [for (final l in logs) l.composition[f.key]].whereType<double>().toList();
              final on = f.key == selected;
              final enter = t < 0 ? 0.0 : _seg(t, 0.3 + i * 0.06, 0.55, Curves.easeOutBack);
              return Opacity(
                opacity: (t < 0 ? 0.0 : _seg(t, 0.3 + i * 0.06, 0.3)).clamp(0.0, 1.0),
                child: Transform.translate(
                  offset: Offset(0, (1 - enter) * 14),
                  child: Transform.scale(
                    scale: 0.94 + 0.06 * enter,
                    child: Pressable(
                      haptic: true,
                      onTap: () => setState(() => _picked = f.key),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        height: 126,
                        decoration: BoxDecoration(
                          color: C.surface2,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: on ? f.color : Colors.transparent, width: 1.5),
                          boxShadow: on ? [BoxShadow(color: f.color.withValues(alpha: 0.25), blurRadius: 20, spreadRadius: 1)] : const [],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(13),
                          child: Stack(children: [
                            if (series.length >= 2)
                              Positioned(
                                left: 0,
                                right: 0,
                                bottom: 0,
                                height: 34,
                                child: CustomPaint(
                                  painter: _SparkPainter(
                                    series,
                                    f.color,
                                    draw: t < 0 ? 0 : _seg(t, 0.4 + i * 0.06, 1.1),
                                    fill: t < 0 ? 0 : _seg(t, 0.7 + i * 0.06, 0.8, Curves.easeOut),
                                    pulse: t < 1.3 ? 0 : (loop * 1.5) % 1,
                                  ),
                                ),
                              ),
                            Padding(
                              padding: const EdgeInsets.all(10),
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Row(children: [
                                  Container(width: 8, height: 8, decoration: BoxDecoration(color: f.color, shape: BoxShape.circle)),
                                  const SizedBox(width: 6),
                                  Expanded(child: Text(tr(f.label), style: const TextStyle(fontSize: 12, color: C.text2), maxLines: 1, overflow: TextOverflow.ellipsis)),
                                ]),
                                const SizedBox(height: 3),
                                FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
                                    CountUp(value: t >= 0 ? value : 0, decimals: f.decimals, duration: const Duration(milliseconds: 1100), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                                    if (unit.isNotEmpty) Text(unit, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: C.text2)),
                                  ]),
                                ),
                                const SizedBox(height: 3),
                                _pop(t, 1.0, _badge(delta), dur: 0.5),
                              ]),
                            ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            }(),
          ),
      ]);
    });
  }

  Widget _badge(_Delta? d) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(color: d?.bg ?? Colors.white.withValues(alpha: 0.06), borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (d != null && !d.same) ...[
          Transform.rotate(angle: d.up ? 0 : math.pi, child: Svg('<path d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/>', size: 10, color: d.color, stroke: 2, viewBox: 12)),
          const SizedBox(width: 3),
        ],
        Text(d?.text ?? '—', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: d?.color ?? C.text2)),
      ]),
    );
  }

  // ── Détail de la mesure choisie ──

  Widget _detail() {
    final key = _selectedKey;
    final f = compositionFields.where((f) => f.key == key).firstOrNull;
    if (f == null) return const SizedBox.shrink();
    final logs = _inPeriod.where((l) => l.composition[f.key] != null).toList();
    if (logs.isEmpty) return const SizedBox.shrink();
    final values = [for (final l in logs) l.composition[f.key]!];
    final unit = _unitOf(f.unit);
    String show(double v) => '${_num(v, f.decimals)}$unit';
    final every = math.max(1, (logs.length / 5).ceil());
    final short = dateFormat('d MMM');
    final long = dateFormat('d MMMM y');

    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 450),
      switchInCurve: Ease.spring,
      transitionBuilder: (child, a) => FadeTransition(
        opacity: a,
        child: SizeTransition(sizeFactor: a, axisAlignment: -1, child: child),
      ),
      child: Container(
        key: ValueKey(f.key),
        margin: const EdgeInsets.only(top: 12),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color.alphaBlend(f.color.withValues(alpha: 0.1), C.surface2), C.surface2]),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(width: 8, height: 8, decoration: BoxDecoration(color: f.color, shape: BoxShape.circle)),
            const SizedBox(width: 6),
            Expanded(child: Text(tr(f.label), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700))),
            Text(tr('{n} relevés', {'n': values.length}), style: const TextStyle(fontSize: 13, color: C.text2)),
          ]),
          if (logs.length > 1)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: LineChart(
                points: [
                  for (var i = 0; i < logs.length; i++)
                    LinePoint(
                      key: logs[i].date,
                      axisLabel: i % every == 0 || i == logs.length - 1 ? short.format(fromIso(logs[i].date)) : '',
                      title: long.format(fromIso(logs[i].date)),
                      value: logs[i].composition[f.key],
                    ),
                ],
                color: f.color,
                unit: unit.trim(),
                decimals: f.decimals,
                label: tr(f.label),
              ),
            ),
          const SizedBox(height: 8),
          Row(children: [
            for (final (label, v) in [(tr('Plus bas'), values.reduce(math.min)), (tr('Moyenne'), values.reduce((a, b) => a + b) / values.length), (tr('Plus haut'), values.reduce(math.max))])
              Expanded(
                child: Column(children: [
                  Text(label, style: const TextStyle(fontSize: 11, color: C.text2)),
                  Text(show(v), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                ]),
              ),
          ]),
        ]),
      ),
    );
  }

  // ── Aucun relevé : la balance sautille et « cherche » une valeur ──

  Widget _empty(double loop) {
    // Saut : écrasement, envol, réception (sur les 40 % finaux de la boucle).
    final h = loop < 0.6 ? 0.0 : (loop - 0.6) / 0.4;
    final lift = math.sin(h * math.pi) * 10;
    final squash = h < 0.15 ? 1 - math.sin(h / 0.15 * math.pi) * 0.07 : 1.0;
    final digits = ['--.-', '7-.-', '78.-', '78.4'][(loop * 4).floor().clamp(0, 3)];
    return AppCard(
      child: Column(children: [
        Transform.translate(
          offset: Offset(0, -lift),
          child: Transform.scale(
            scaleX: 2 - squash,
            scaleY: squash,
            alignment: Alignment.bottomCenter,
            child: Container(
              width: 76,
              height: 62,
              margin: const EdgeInsets.only(top: 12, bottom: 8),
              decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(18), border: Border.all(color: C.surface3, width: 2)),
              child: Column(children: [
                const SizedBox(height: 9),
                Container(
                  width: 40,
                  height: 18,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: const Color(0xFF0B2A33), borderRadius: BorderRadius.circular(6)),
                  child: Text(digits, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF64D2FF), shadows: [Shadow(color: Color(0xCC64D2FF), blurRadius: 6)])),
                ),
                const Spacer(),
                Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                  for (var i = 0; i < 2; i++) Container(width: 8, height: 8, decoration: const BoxDecoration(color: C.surface3, shape: BoxShape.circle)),
                ]),
                const SizedBox(height: 10),
              ]),
            ),
          ),
        ),
        Text(tr('Suivez votre composition corporelle'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700), textAlign: TextAlign.center),
        const SizedBox(height: 6),
        Text(
          tr('Masse grasse, muscle, eau, graisse viscérale… Collez le relevé de votre balance ou envoyez sa capture d’écran à Claude.'),
          style: const TextStyle(fontSize: 14, color: C.text2),
          textAlign: TextAlign.center,
        ),
        if (widget.onAdd != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: AppButton(tr('Saisir une pesée'), style: BtnStyle.secondary, full: false, onPressed: widget.onAdd),
          ),
      ]),
    );
  }
}

// ── Peintres ──

/// Anneau segmenté : chaque segment se dessine à son tour pendant que l'anneau tourne jusqu'en haut.
class _RingPainter extends CustomPainter {
  _RingPainter({required this.segments, required this.progress, required this.spin});

  final List<({double frac, Color color})> segments;
  final List<double> progress;
  final double spin;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 13.0;
    final c = size.center(Offset.zero);
    final r = size.width / 2 - stroke / 2 - 2;
    canvas.drawCircle(c, r, Paint()..style = PaintingStyle.stroke..strokeWidth = stroke..color = C.surface2);
    if (segments.isEmpty) return;

    canvas.save();
    canvas.translate(c.dx, c.dy);
    // De -250° (et 86 %) jusqu'à -90° avec un léger dépassement.
    canvas.rotate((-250 + 160 * spin) * math.pi / 180);
    canvas.scale(0.86 + 0.14 * spin);
    final rect = Rect.fromCircle(center: Offset.zero, radius: r);
    // Écart entre segments, bouts arrondis compris.
    final gap = (stroke + 5) / r;
    var start = 0.0;
    for (var i = 0; i < segments.length; i++) {
      final full = segments[i].frac * 2 * math.pi;
      final sweep = math.max(0.004, full - gap) * progress[i];
      if (progress[i] > 0) {
        canvas.drawArc(
          rect,
          start + gap / 2,
          sweep,
          false,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = stroke
            ..strokeCap = StrokeCap.round
            ..color = segments[i].color,
        );
      }
      start += full;
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_RingPainter old) => true;
}

/// Demi-cercle par zones (la zone courante en couleur pleine) et aiguille qui balaie de gauche à droite.
class _GaugePainter extends CustomPainter {
  _GaugePainter({required this.zones, required this.min, required this.max, required this.active, required this.needle});

  final List<_Zone> zones;
  final double min, max;
  final _Zone active;

  /// Position de l'aiguille, 0 (gauche) → 1 (droite) ; peut dépasser un peu pendant le rebond.
  final double needle;

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 120;
    final c = Offset(60 * k, 62 * k);
    final r = 42 * k;
    final rect = Rect.fromCircle(center: c, radius: r);
    double angle(double v) => math.pi + (v - min) / (max - min) * math.pi;
    const pad = 0.06;
    var from = min;
    for (final z in zones) {
      final a0 = angle(from) + (from == min ? 0 : pad);
      final a1 = angle(z.to) - (z.to == max ? 0 : pad);
      canvas.drawArc(
        rect,
        a0,
        a1 - a0,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 8 * k
          ..strokeCap = StrokeCap.round
          ..color = z.color.withValues(alpha: z == active ? 1 : 0.28),
      );
      from = z.to;
    }
    final a = math.pi + needle * math.pi;
    final tip = c + Offset(math.cos(a), math.sin(a)) * (r);
    canvas.drawLine(c, tip, Paint()..color = C.text..strokeWidth = 3 * k..strokeCap = StrokeCap.round);
    canvas.drawCircle(c, 4.5 * k, Paint()..color = C.text);
    canvas.drawCircle(c, 4.5 * k, Paint()..style = PaintingStyle.stroke..strokeWidth = 2.5 * k..color = C.surface2);
  }

  @override
  bool shouldRepaint(_GaugePainter old) => true;
}

/// Courbe miniature d'une tuile : trait qui se dessine, dégradé dessous, point final qui pulse.
class _SparkPainter extends CustomPainter {
  _SparkPainter(this.values, this.color, {required this.draw, required this.fill, required this.pulse});

  final List<double> values;
  final Color color;
  final double draw, fill, pulse;

  @override
  void paint(Canvas canvas, Size size) {
    final lo = values.reduce(math.min), hi = values.reduce(math.max);
    final span = hi - lo == 0 ? 1.0 : hi - lo;
    final pts = [
      for (var i = 0; i < values.length; i++)
        Offset(i / (values.length - 1) * size.width, 6 + (1 - (values[i] - lo) / span) * (size.height - 10)),
    ];
    final line = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (final p in pts.skip(1)) {
      line.lineTo(p.dx, p.dy);
    }
    if (fill > 0) {
      final area = Path.from(line)
        ..lineTo(size.width, size.height)
        ..lineTo(0, size.height)
        ..close();
      canvas.drawPath(
        area,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [color.withValues(alpha: 0.35 * fill), color.withValues(alpha: 0)],
          ).createShader(Offset.zero & size),
      );
    }
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round
      ..color = color;
    for (final m in line.computeMetrics()) {
      canvas.drawPath(m.extractPath(0, m.length * draw), stroke);
    }
    if (draw >= 1) {
      final end = Offset(math.min(pts.last.dx, size.width - 4), pts.last.dy);
      if (pulse > 0) canvas.drawCircle(end, 3.5 + 8 * pulse, Paint()..color = color.withValues(alpha: 0.5 * (1 - pulse)));
      canvas.drawCircle(end, 3.5, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(_SparkPainter old) => true;
}

/// Étincelles dorées qui scintillent à droite de la bannière « recomposition ».
class _SparklePainter extends CustomPainter {
  _SparklePainter(this.t);

  final double t;

  static const _spots = [(0.62, 0.18, 0.0), (0.78, 0.6, 0.23), (0.88, 0.25, 0.5), (0.7, 0.78, 0.73), (0.94, 0.7, 0.36), (0.55, 0.5, 0.86)];

  @override
  void paint(Canvas canvas, Size size) {
    for (final (x, y, delay) in _spots) {
      final p = (t + 1 - delay) % 1;
      final v = math.sin(p * math.pi);
      if (v <= 0.02) continue;
      final s = 3 * (0.4 + 0.8 * v);
      final c = Offset(x * size.width, y * size.height);
      canvas.save();
      canvas.translate(c.dx, c.dy);
      canvas.rotate(p * math.pi / 4);
      final star = Path()
        ..moveTo(0, -s)
        ..lineTo(s * 0.24, -s * 0.24)
        ..lineTo(s, 0)
        ..lineTo(s * 0.24, s * 0.24)
        ..lineTo(0, s)
        ..lineTo(-s * 0.24, s * 0.24)
        ..lineTo(-s, 0)
        ..lineTo(-s * 0.24, -s * 0.24)
        ..close();
      canvas.drawPath(star, Paint()..color = const Color(0xFFFFF1B8).withValues(alpha: v));
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_SparklePainter old) => true;
}
