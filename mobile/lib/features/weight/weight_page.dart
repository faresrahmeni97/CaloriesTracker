import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import '../trends/composition_card.dart';
import '../trends/kpi_card.dart';
import '../trends/weigh_in_sheet.dart';
import 'body_scan.dart';
import 'weight_journey.dart';

/// L'API limite une lecture à 400 jours : l'historique se lit par tranches, du plus récent au plus ancien.
const _chunkDays = 399;
const _maxChunks = 12;

int _daysBetween(String from, String to) => fromIso(to).difference(fromIso(from)).inDays;

bool _hasComposition(WeightLog l) => l.composition.isNotEmpty;

double _r1(double v) => (v * 10).round() / 10;

/// Suivi du poids : parcours depuis la première pesée, scan corporel de la pesée choisie,
/// statistiques de tout l'historique, mois par mois, puis toutes les mesures de la balance.
class WeightPage extends StatefulWidget {
  const WeightPage({super.key});

  @override
  State<WeightPage> createState() => _WeightPageState();
}

class _Month {
  _Month({required this.key, required this.label, required this.count, required this.avg, required this.min, required this.max, required this.lo, required this.w, required this.at, required this.change, required this.tone});
  final String key, label;
  final int count;
  final double avg, min, max;

  /// Position et largeur de la plage min–max, en % de l'échelle de tout l'historique.
  final double lo, w, at;
  final String? change;

  /// 'ok', 'bad' ou ''.
  final String tone;
}

class _WeightPageState extends State<WeightPage> {
  late final TrackingStore _store;
  final String _today = todayIso();
  final _scanKey = GlobalKey();
  final _strip = ScrollController();

  List<WeightLog>? _logs;
  bool _failed = false;

  /// Pesée choisie (puce ou point de la courbe) ; par défaut la dernière avec composition corporelle.
  String? _picked;
  bool _allMonths = false;
  int _rev = -1;
  String? _owner;
  int _req = 0;
  String? _lastCentered;

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _owner = _store.viewed?.ownerId;
    _store.addListener(_onStore);
    _store.loadGoals().catchError((_) => null);
    _onStore();
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    _strip.dispose();
    super.dispose();
  }

  void _onStore() {
    final owner = _store.viewed?.ownerId;
    if (owner != _owner) {
      // Autre suivi consulté : on repart de la dernière pesée.
      _owner = owner;
      _picked = null;
      _logs = null;
      _rev = -1;
    }
    if (_rev != _store.revision) {
      _rev = _store.revision;
      _load();
    } else if (mounted) {
      setState(() {});
    }
  }

  /// Toutes les pesées depuis la première : on remonte tranche par tranche tant qu'on trouve des pesées
  /// (ou qu'on n'a pas atteint le début du régime).
  Future<List<WeightLog>> _loadAll() async {
    final raw = _store.goals?.startDate;
    final start = raw == null || raw.length < 10 ? null : raw.substring(0, 10);
    final all = <WeightLog>[];
    var to = _today;
    for (var n = 0; n < _maxChunks; n++) {
      final from = addDays(to, -_chunkDays);
      final logs = await _store.api.getWeights(from, to);
      all.addAll(logs);
      final more = n + 1 < _maxChunks && (logs.isNotEmpty || (start != null && from.compareTo(start) > 0));
      if (!more) break;
      to = addDays(from, -1);
    }
    all.sort((a, b) => a.date.compareTo(b.date));
    return all;
  }

  Future<void> _load() async {
    final id = ++_req;
    if (mounted) setState(() => _failed = false);
    try {
      final logs = await _loadAll();
      if (mounted && id == _req) setState(() => _logs = logs);
    } catch (_) {
      if (mounted && id == _req) setState(() => _failed = true);
    }
  }

  // ── Données ──

  double? get _target => _store.goals?.targetWeightKg;

  int get _index {
    final logs = _logs ?? const <WeightLog>[];
    final i = logs.indexWhere((l) => l.date == _picked);
    if (i >= 0) return i;
    for (var j = logs.length - 1; j >= 0; j--) {
      if (_hasComposition(logs[j])) return j;
    }
    return logs.length - 1;
  }

  String? get _selected => (_logs?.isEmpty ?? true) ? null : _logs![_index].date;

  /// Objectif de perte (cible sous la première pesée) ou de prise de poids.
  bool get _losing {
    final t = _target;
    final first = (_logs?.isEmpty ?? true) ? null : _logs!.first;
    return t == null || first == null || t <= first.weightKg;
  }

  void _pick(String date) => setState(() => _picked = date);

  void _step(int dir) {
    final i = _index + dir;
    if (_logs != null && i >= 0 && i < _logs!.length) _pick(_logs![i].date);
  }

  void _pickFromChart(String date) {
    _pick(date);
    final ctx = _scanKey.currentContext;
    if (ctx != null) Scrollable.ensureVisible(ctx, duration: const Duration(milliseconds: 500), curve: Ease.spring, alignment: 0.02);
  }

  void _add() => openWeighInSheet(context, _today);

  /// La puce choisie reste visible dans le ruban.
  void _centerPill(String? date) {
    if (date == null || date == _lastCentered) return;
    _lastCentered = date;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final logs = _logs;
      if (!mounted || logs == null || !_strip.hasClients) return;
      final i = logs.indexWhere((l) => l.date == date);
      if (i < 0) return;
      final pos = _strip.position;
      final target = (_pillGap / 2 + (i + 0.5) * (_pillW + _pillGap) - pos.viewportDimension / 2).clamp(0.0, pos.maxScrollExtent);
      if ((target - pos.pixels).abs() < 1) return;
      if (reduceMotion(context)) {
        _strip.jumpTo(target);
      } else {
        _strip.animateTo(target, duration: const Duration(milliseconds: 400), curve: Ease.spring);
      }
    });
  }

  String _short(String iso) => formatShortDay(iso);

  List<Kpi> _kpis(List<WeightLog> logs) {
    final first = logs.first;
    final last = logs.last;
    final span = _daysBetween(first.date, last.date);
    final losing = _losing;
    Color color(double d) => d.abs() < 0.05 ? C.weight : ((losing ? d < 0 : d > 0) ? C.ok : C.bad);
    String since(String iso) => tr('depuis le {date}', {'date': _short(iso)});

    final change = last.weightKg - first.weightKg;
    final items = <Kpi>[
      Kpi(key: 'total', icon: change > 0 ? KpiIcon.up : KpiIcon.down, label: tr('Évolution totale'), value: _r1(change), decimals: 1, signed: true, unit: 'kg', hint: since(first.date), color: color(change)),
    ];

    if (span >= 7) {
      final rate = change / span * 7;
      items.add(Kpi(key: 'rate', icon: KpiIcon.cap, label: tr('Rythme moyen'), value: (rate * 100).round() / 100, decimals: 2, signed: true, unit: tr('kg/sem'), hint: tr('sur {n} semaines', {'n': (span / 7).round()}), color: color(rate)));
    }

    items.add(Kpi(key: 'count', icon: KpiIcon.scale, label: tr('Pesées'), value: logs.length.toDouble(), unit: '', hint: tr('sur {n} jours de suivi', {'n': span + 1}), color: C.weight));

    final t = _target;
    if (t != null) {
      final start = first.weightKg;
      final left = losing ? last.weightKg - t : t - last.weightKg;
      final ratio = start == t ? 1.0 : ((start - last.weightKg) / (start - t)).clamp(0.0, 1.0);
      items.add(Kpi(
        key: 'goal',
        icon: KpiIcon.target,
        label: tr('Objectif'),
        value: _r1(math.max(0, left)),
        decimals: 1,
        unit: 'kg',
        hint: tr('restants, cible {n} kg', {'n': n1(t)}),
        ratio: ratio,
        ratioLabel: tr('{n} % du chemin', {'n': (ratio * 100).round()}),
        color: C.ok,
      ));
    }

    final low = logs.reduce((a, b) => b.weightKg < a.weightKg ? b : a);
    final high = logs.reduce((a, b) => b.weightKg > a.weightKg ? b : a);
    items.addAll([
      Kpi(key: 'low', icon: KpiIcon.down, label: tr('Plus bas'), value: low.weightKg, decimals: 1, unit: 'kg', hint: tr('le {date}', {'date': _short(low.date)}), color: const Color(0xFF64D2FF)),
      Kpi(key: 'high', icon: KpiIcon.up, label: tr('Plus haut'), value: high.weightKg, decimals: 1, unit: 'kg', hint: tr('le {date}', {'date': _short(high.date)}), color: const Color(0xFFFF9F0A)),
    ]);

    // 30 derniers jours : depuis la dernière pesée d'il y a un mois (ou la plus ancienne du mois).
    final monthAgo = addDays(last.date, -30);
    final ref = logs.reversed.cast<WeightLog?>().firstWhere((l) => l!.date.compareTo(monthAgo) <= 0, orElse: () => null) ?? logs.firstWhere((l) => l.date.compareTo(monthAgo) >= 0);
    if (ref != last) {
      final d = last.weightKg - ref.weightKg;
      final n = logs.where((l) => l.date.compareTo(monthAgo) > 0).length;
      items.add(Kpi(key: 'month', icon: d > 0 ? KpiIcon.up : KpiIcon.down, label: tr('30 derniers jours'), value: _r1(d), decimals: 1, signed: true, unit: 'kg', hint: tr(n > 1 ? '{n} pesées' : '{n} pesée', {'n': n}), color: color(d)));
    }

    // Composition : entre le premier et le dernier relevé de balance.
    double? fatMass(WeightLog l) => l.composition['bodyFatPct'] == null ? null : l.weightKg * l.composition['bodyFatPct']! / 100;
    final fat = logs.where((l) => l.composition['bodyFatPct'] != null).toList();
    if (fat.length > 1) {
      items.add(Kpi(key: 'fat', icon: KpiIcon.drop, label: tr('Masse grasse'), value: _r1(fatMass(fat.last)! - fatMass(fat.first)!), decimals: 1, signed: true, unit: 'kg', hint: since(fat.first.date), color: const Color(0xFFFF6482)));
    }
    final muscle = logs.where((l) => l.composition['skeletalMuscleKg'] != null).toList();
    if (muscle.length > 1) {
      items.add(Kpi(key: 'muscle', icon: KpiIcon.protein, label: tr('Muscle squelettique'), value: _r1(muscle.last.composition['skeletalMuscleKg']! - muscle.first.composition['skeletalMuscleKg']!), decimals: 1, signed: true, unit: 'kg', hint: since(muscle.first.date), color: const Color(0xFF30D158)));
    }
    return items;
  }

  /// Mois du plus récent au plus ancien : moyenne, plage min–max sur l'échelle de tout l'historique.
  List<_Month> _months(List<WeightLog> logs) {
    if (logs.isEmpty) return const [];
    final lo = logs.map((l) => l.weightKg).reduce(math.min);
    final hi = logs.map((l) => l.weightKg).reduce(math.max);
    double scale(double v) => hi == lo ? 50 : (v - lo) / (hi - lo) * 100;
    final groups = <String, List<WeightLog>>{};
    for (final l in logs) {
      groups.putIfAbsent(l.date.substring(0, 7), () => []).add(l);
    }
    final losing = _losing;
    double? prevAvg;
    final rows = <_Month>[];
    for (final e in groups.entries) {
      final values = e.value.map((l) => l.weightKg).toList();
      final avg = values.reduce((a, b) => a + b) / values.length;
      final min = values.reduce(math.min);
      final max = values.reduce(math.max);
      final d = prevAvg == null ? null : _r1(avg - prevAvg);
      prevAvg = avg;
      rows.add(_Month(
        key: e.key,
        label: formatMonth('${e.key}-01'),
        count: e.value.length,
        avg: avg,
        min: min,
        max: max,
        lo: scale(min),
        w: scale(max) - scale(min),
        at: scale(avg),
        change: d == null ? null : (d == 0 ? '=' : '${d > 0 ? '+' : '−'}${n1(d.abs())} kg'),
        tone: d == null || d == 0 ? '' : ((losing ? d < 0 : d > 0) ? 'ok' : 'bad'),
      ));
    }
    return rows.reversed.toList();
  }

  // ── Construction ──

  @override
  Widget build(BuildContext context) {
    final logs = _logs;
    return PageScroll(
      onRefresh: _load,
      topExtra: _store.isOther ? 56 : 0,
      children: [
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.center, children: [
          LargeTitle(tr('Poids')),
          if (_store.canWrite)
            Semantics(
              button: true,
              label: tr('Saisir une pesée'),
              child: Pressable(
                scale: 0.9,
                haptic: true,
                onTap: _add,
                child: Container(
                  width: 38,
                  height: 38,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(color: C.surface2, shape: BoxShape.circle),
                  child: const Svg('<path d="M12 5v14M5 12h14"/>', size: 22, color: C.calories, stroke: 2.4),
                ),
              ),
            ),
        ]),
        const SizedBox(height: 8),
        if (logs != null)
          ..._content(logs)
        else if (_failed)
          ErrorBanner(tr('Impossible de charger les pesées.'))
        else ...const [Skeleton(height: 320), SizedBox(height: 16), Skeleton(height: 520)],
      ],
    );
  }

  List<Widget> _content(List<WeightLog> logs) {
    if (logs.isEmpty) {
      return [
        CompositionCard(logs: const [], from: _today, losing: true, onAdd: _store.canWrite ? _add : null),
      ];
    }
    final selected = _selected!;
    final index = _index;
    _centerPill(selected);
    final losing = _losing;
    final months = _months(logs);

    return [
      WeightJourney(logs: logs, target: _target, selected: selected, onPick: _pickFromChart),

      // ── Scan corporel de la pesée choisie ──
      KeyedSubtree(
        key: _scanKey,
        child: SectionTitle(tr('Scan corporel'), small: tr('Pesée {i} sur {n}', {'i': index + 1, 'n': logs.length})),
      ),
      _picker(logs, selected, index),
      BodyScan(logs: logs, date: selected, losing: losing),

      // ── Statistiques de tout l'historique ──
      SectionTitle(tr('Statistiques'), small: tr('depuis le {date}', {'date': _short(logs.first.date)})),
      KeyedSubtree(key: ValueKey('kpis${logs.length}${logs.last.date}'), child: _kpiGrid(_kpis(logs))),

      if (months.length > 1) ...[
        SectionTitle(tr('Mois par mois')),
        AppCard(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          child: Column(children: [
            for (var i = 0; i < (_allMonths ? months.length : math.min(6, months.length)); i++) ...[
              if (i > 0) const Divider(height: 0.5, thickness: 0.5, color: C.hairline),
              Rise(key: ValueKey('m${months[i].key}'), delay: Duration(milliseconds: i * 50), duration: const Duration(milliseconds: 450), dy: 8, child: _monthRow(months[i])),
            ],
            if (months.length > 6)
              Padding(
                padding: const EdgeInsets.only(top: 4, bottom: 8),
                child: AppButton(tr(_allMonths ? 'Afficher moins' : 'Afficher tous les mois'), style: BtnStyle.ghost, full: false, onPressed: () => setState(() => _allMonths = !_allMonths)),
              ),
          ]),
        ),
      ],

      // ── Toutes les mesures de la balance, à la date choisie ──
      SectionTitle(tr('Composition corporelle'), small: tr('au {date}', {'date': _short(selected)})),
      CompositionCard(
        logs: logs.sublist(0, index + 1),
        from: logs.first.date,
        losing: losing,
        periodLabel: 'depuis le début',
        onAdd: _store.canWrite ? _add : null,
      ),
    ];
  }

  // ── Choix de la pesée ──

  static const _pillW = 58.0;
  static const _pillGap = 8.0;

  Widget _picker(List<WeightLog> logs, String selected, int index) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(children: [
        IconBtn('‹', onTap: index == 0 ? null : () => _step(-1), label: tr('Pesée précédente')),
        const SizedBox(width: 6),
        Expanded(
          child: SizedBox(
            height: 86,
            child: LayoutBuilder(builder: (context, box) {
              final fade = math.min(0.5, 14 / math.max(1, box.maxWidth));
              return ShaderMask(
                blendMode: BlendMode.dstIn,
                shaderCallback: (r) => LinearGradient(colors: const [Colors.transparent, Colors.black, Colors.black, Colors.transparent], stops: [0, fade, 1 - fade, 1]).createShader(r),
                // Largeur fixe par puce : l'étendue du ruban est exacte, la puce choisie peut être centrée.
                child: ListView.builder(
                  controller: _strip,
                  scrollDirection: Axis.horizontal,
                  physics: const BouncingScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(_pillGap / 2, 6, _pillGap / 2, 6),
                  itemExtent: _pillW + _pillGap,
                  itemCount: logs.length,
                  itemBuilder: (_, i) => Center(child: _pill(logs[i], logs[i].date == selected)),
                ),
              );
            }),
          ),
        ),
        const SizedBox(width: 6),
        IconBtn('›', onTap: index == logs.length - 1 ? null : () => _step(1), label: tr('Pesée suivante')),
      ]),
    );
  }

  Widget _pill(WeightLog l, bool on) {
    final full = _hasComposition(l);
    const orange = Color(0xFFFF8A3D);
    return Semantics(
      button: true,
      selected: on,
      label: '${formatShortDay(l.date)}, ${n1(l.weightKg)} kg',
      child: Pressable(
        scale: 0.94,
        onTap: () {
          HapticFeedback.selectionClick();
          _pick(l.date);
        },
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 250),
          width: _pillW,
          decoration: BoxDecoration(
            color: on ? null : C.surface,
            gradient: on ? LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [orange.withValues(alpha: 0.28), orange.withValues(alpha: 0.1)]) : null,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: on ? orange : Colors.transparent, width: 1.5),
            boxShadow: on ? [BoxShadow(color: orange.withValues(alpha: 0.3), blurRadius: 18, offset: const Offset(0, 4))] : null,
          ),
          child: Stack(alignment: Alignment.bottomCenter, children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(0, 7, 0, 9),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Text('${fromIso(l.date).day}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, height: 1.15)),
                Text(formatMonthShort(l.date).toUpperCase(), style: const TextStyle(fontSize: 11, color: C.text2, height: 1.15)),
                const SizedBox(height: 4),
                Text(n1(l.weightKg), style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, height: 1.15, color: on ? const Color(0xFFFFC48A) : C.text2)),
              ]),
            ),
            Positioned(
              bottom: 4,
              child: Container(
                width: 4,
                height: 4,
                decoration: BoxDecoration(shape: BoxShape.circle, color: full ? orange : C.surface3, boxShadow: full ? [const BoxShadow(color: orange, blurRadius: 6)] : null),
              ),
            ),
          ]),
        ),
      ),
    );
  }

  // ── Mois par mois ──

  Widget _monthRow(_Month m) {
    final tone = switch (m.tone) { 'ok' => C.okSoft, 'bad' => C.badSoft, _ => C.text2 };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(children: [
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(m.label, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700), maxLines: 1),
          Text(tr(m.count > 1 ? '{n} pesées' : '{n} pesée', {'n': m.count}), style: const TextStyle(fontSize: 12, color: C.text2)),
        ]),
        const SizedBox(width: 14),
        Expanded(
          child: Semantics(
            image: true,
            label: tr('De {min} à {max} kg', {'min': n1(m.min), 'max': n1(m.max)}),
            child: SizedBox(
              height: 12,
              child: LayoutBuilder(builder: (context, box) {
                final w = box.maxWidth;
                final spanW = math.max(8.0, w * m.w / 100);
                return Stack(clipBehavior: Clip.none, children: [
                  Positioned(left: 0, right: 0, top: 2, height: 8, child: Container(decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(4)))),
                  Positioned(
                    left: math.min(w * m.lo / 100, w - spanW),
                    width: spanW,
                    top: 2,
                    height: 8,
                    child: Container(
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(4),
                        gradient: LinearGradient(colors: [const Color(0xFFE5E5EA).withValues(alpha: 0.35), const Color(0xFFE5E5EA).withValues(alpha: 0.6)]),
                      ),
                    ),
                  ),
                  Positioned(
                    left: w * m.at / 100 - 6,
                    top: 0,
                    child: Container(width: 12, height: 12, decoration: BoxDecoration(shape: BoxShape.circle, color: C.weight, border: Border.all(color: C.surface, width: 2.5))),
                  ),
                ]);
              }),
            ),
          ),
        ),
        const SizedBox(width: 14),
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 76),
          child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text.rich(
              TextSpan(children: [
                TextSpan(text: n1(m.avg)),
                const TextSpan(text: ' kg', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w400, color: C.text2)),
              ]),
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              maxLines: 1,
            ),
            Text(m.change ?? tr('moyenne'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: m.change == null ? C.text2 : tone)),
          ]),
        ),
      ]),
    );
  }

  Widget _kpiGrid(List<Kpi> kpis) {
    return LayoutBuilder(builder: (context, box) {
      final cols = box.maxWidth >= 640 ? 3 : 2;
      final rows = <Widget>[];
      for (var i = 0; i < kpis.length; i += cols) {
        rows.add(IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (var c = 0; c < cols; c++) ...[
              if (c > 0) const SizedBox(width: 12),
              Expanded(child: i + c < kpis.length ? KpiCard(kpi: kpis[i + c], index: i + c) : const SizedBox.shrink()),
            ],
          ]),
        ));
        if (i + cols < kpis.length) rows.add(const SizedBox(height: 12));
      }
      return Column(children: rows);
    });
  }
}
