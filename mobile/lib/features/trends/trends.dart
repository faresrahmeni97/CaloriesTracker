import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/charts.dart';
import '../../shared/account_switcher.dart';
import '../../shared/page_scroll.dart';
import '../../shared/record_card.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';
import 'kpi_card.dart';
import 'macro_card.dart';

class _Metric {
  const _Metric(this.key, this.label, this.color, this.unit, this.decimals, this.value, this.avg, this.goal, this.goalLabel);
  final String key, label, unit, goalLabel;
  final Color color;
  final int decimals;
  final double Function(StatsBucket) value;
  final double Function(Stats) avg;
  final double? Function(Goals?) goal;
}

final _metrics = [
  _Metric('eaten', 'Calories', C.calories, 'kcal', 0, (b) => b.caloriesEaten, (s) => s.summary.avgCaloriesEaten, (g) => g?.dailyCaloriesMax, 'Plafond'),
  _Metric('burned', 'Actives', C.burned, 'kcal', 0, (b) => b.caloriesBurned, (s) => s.summary.avgCaloriesBurned, (g) => g?.activeCaloriesGoal, 'Objectif'),
  _Metric('steps', 'Pas', C.steps, 'pas', 0, (b) => b.steps, (s) => s.summary.avgSteps, (g) => g?.stepsGoal, 'Objectif'),
  _Metric('protein', 'Protéines', C.protein, 'g', 1, (b) => b.proteinG, (s) => s.summary.avgProteinG, (g) => g?.proteinMinG, 'Minimum'),
  _Metric('carbs', 'Glucides', C.carbs, 'g', 1, (b) => b.carbsG, (s) => s.summary.avgCarbsG, (g) => g?.carbsMaxG, 'Plafond'),
  _Metric('fat', 'Lipides', C.fat, 'g', 1, (b) => b.fatG, (s) => s.summary.avgFatG, (g) => g?.fatMaxG, 'Plafond'),
  _Metric('fiber', 'Fibres', C.fiber, 'g', 1, (b) => b.fiberG, (s) => s.summary.avgFiberG, (g) => g?.fiberMinG, 'Minimum'),
];

const _periods = [
  (StatsPeriod.week, 'S'),
  (StatsPeriod.month, 'M'),
  (StatsPeriod.sixMonths, '6M'),
  (StatsPeriod.year, 'A'),
];

const _periodsEn = {StatsPeriod.week: 'W', StatsPeriod.month: 'M', StatsPeriod.sixMonths: '6M', StatsPeriod.year: 'Y'};

const _previous = {
  StatsPeriod.week: 'vs sem. préc.',
  StatsPeriod.month: 'vs mois préc.',
  StatsPeriod.sixMonths: 'vs 6 mois préc.',
  StatsPeriod.year: 'vs an préc.',
};

/// Ordre des records sur la page : pas, calories actives et régularité d'abord.
const _recordOrder = [
  'max-steps',
  'max-burn',
  'longest-streak',
  'best-week-steps',
  'best-week-burn',
  'longest-steps-streak',
  'longest-perfect',
  'best-deficit',
  'lowest-weight',
];

/// Même date, une période plus tôt ou plus tard.
String _shift(String anchor, StatsPeriod period, int dir) => switch (period) {
      StatsPeriod.week => addDays(anchor, 7 * dir),
      StatsPeriod.month => addMonths(anchor, dir),
      StatsPeriod.sixMonths => addMonths(anchor, 6 * dir),
      StatsPeriod.year => addMonths(anchor, 12 * dir),
    };

class TrendsPage extends StatefulWidget {
  const TrendsPage({super.key});

  @override
  State<TrendsPage> createState() => _TrendsPageState();
}

class _TrendsPageState extends State<TrendsPage> {
  late final TrackingStore _store;
  final String _today = todayIso();
  StatsPeriod _period = StatsPeriod.week;
  late String _anchor = _today;
  String _metricKey = 'eaten';
  Stats? _stats;
  Stats? _prev;

  bool _loading = false;
  int _rev = -1;
  int _req = 0;

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _store.addListener(_onStore);
    _store.loadGoals().catchError((_) => null);
    _onStore();
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    super.dispose();
  }

  void _onStore() {
    if (_rev != _store.revision) {
      _rev = _store.revision;
      _load();
    } else if (mounted) {
      setState(() {});
    }
  }

  Future<void> _load() async {
    final id = ++_req;
    setState(() => _loading = true);
    try {
      final api = _store.api;
      final prevF = api.getStats(_period, _shift(_anchor, _period, -1), _today).then<Stats?>((s) => s).catchError((_) => null);
      final cur = await api.getStats(_period, _anchor, _today);
      final prev = await prevF;
      if (!mounted || id != _req) return;
      setState(() {
        _prev = prev;
        _stats = cur;
        _loading = false;
      });
    } on ApiException {
      if (mounted && id == _req) setState(() => _loading = false);
    }
  }

  _Metric get _metric => _metrics.firstWhere((m) => m.key == _metricKey);
  bool get _isCurrent => _stats == null || _stats!.to.compareTo(_today) >= 0;

  String _rangeLabel() {
    final s = _stats;
    if (s == null) return '';
    return switch (s.period) {
      StatsPeriod.week => '${formatShortDay(s.from)} – ${formatDayFull(s.to)}',
      StatsPeriod.month => formatMonth(s.from),
      StatsPeriod.sixMonths => '${formatMonthShort(s.from)} – ${formatMonth(s.to).toLowerCase()}',
      StatsPeriod.year => '${fromIso(s.from).year}',
    };
  }

  String _bucketTitle(StatsBucket b, Stats s) => switch (s.granularity) {
        'day' => formatDayFull(b.start),
        'week' => '${formatShortDay(b.start)} – ${formatShortDay(b.end)}',
        _ => formatMonth(b.start),
      };

  String _axisLabel(StatsBucket b, int i, Stats s) {
    switch (s.period) {
      case StatsPeriod.week:
        return formatWeekdayLetter(b.start);
      case StatsPeriod.month:
        final day = fromIso(b.start).day;
        return const [1, 8, 15, 22, 29].contains(day) ? '$day' : '';
      case StatsPeriod.sixMonths:
        final prev = i > 0 ? s.buckets[i - 1] : null;
        return prev == null || fromIso(prev.start).month != fromIso(b.start).month ? formatMonthShort(b.start) : '';
      case StatsPeriod.year:
        return formatMonthLetter(b.start);
    }
  }

  void _move(int dir) {
    final next = _shift(_anchor, _period, dir);
    _anchor = next.compareTo(_today) > 0 ? _today : next;
    _load();
  }

  List<Kpi> _kpis(Stats s) {
    final g = _store.goals;
    final sum = s.summary;
    final prev = _prev?.summary;
    final logged = sum.daysLogged;
    double ratio(num v) => logged > 0 ? v / logged : 0;
    List<double?> series(double Function(StatsBucket) f) => s.buckets.map((b) => b.daysLogged > 0 ? f(b) : null).toList();
    final vs = tr(_previous[s.period]!);

    /// Évolution par rapport à la période précédente, verte si elle va dans le bon sens.
    KpiDelta? delta(double cur, double? before, String better) {
      if (prev == null || prev.daysLogged == 0 || before == null || before == 0) return null;
      final pct = ((cur - before) / before.abs()) * 100;
      if (pct.abs() < 0.5) return KpiDelta(pct: 0, good: true, label: vs);
      return KpiDelta(pct: pct, good: better == 'high' ? pct > 0 : pct < 0, label: vs);
    }

    return [
      Kpi(key: 'cap', icon: KpiIcon.cap, label: tr('Sous le plafond'), value: sum.daysUnderCalorieMax.toDouble(), unit: '/ $logged j', hint: '≤ ${n0(g?.dailyCaloriesMax)} kcal', ratio: ratio(sum.daysUnderCalorieMax), color: C.calories),
      Kpi(key: 'protein', icon: KpiIcon.protein, label: tr('Protéines atteintes'), value: sum.daysProteinGoalMet.toDouble(), unit: '/ $logged j', hint: '≥ ${n0(g?.proteinMinG)} g', ratio: ratio(sum.daysProteinGoalMet), color: C.protein),
      Kpi(key: 'fiber', icon: KpiIcon.fiber, label: tr('Fibres atteintes'), value: sum.daysFiberGoalMet.toDouble(), unit: '/ $logged j', hint: '≥ ${n0(g?.fiberMinG)} g', ratio: ratio(sum.daysFiberGoalMet), color: C.fiber),
      Kpi(key: 'burn-goal', icon: KpiIcon.flame, label: tr('Objectif actif'), value: sum.daysBurnGoalMet.toDouble(), unit: '/ $logged j', hint: '≥ ${n0(g?.activeCaloriesGoal)} kcal', ratio: ratio(sum.daysBurnGoalMet), color: C.burned),
      Kpi(key: 'steps-goal', icon: KpiIcon.steps, label: tr('Objectif de pas'), value: sum.daysStepsGoalMet.toDouble(), unit: '/ ${sum.daysWithSteps} j', hint: '≥ ${n0(g?.stepsGoal)} pas', ratio: sum.daysWithSteps > 0 ? sum.daysStepsGoalMet / sum.daysWithSteps : 0, color: C.steps),
      // Moyennes par jour saisi (pas : par jour où ils ont été saisis) ; le total de la période passe en légende.
      Kpi(
        key: 'avg-eaten', icon: KpiIcon.fork, label: tr('Moyenne mangée'), value: sum.avgCaloriesEaten, unit: tr('kcal/j'), hint: '${n0(sum.totalCaloriesEaten)} kcal au total', color: C.calories,
        spark: KpiSpark(values: series((b) => b.caloriesEaten), goal: g?.dailyCaloriesMax, better: 'low'),
        delta: delta(sum.avgCaloriesEaten, prev?.avgCaloriesEaten, 'low'),
      ),
      Kpi(
        key: 'avg-burned', icon: KpiIcon.flame, label: tr('Moyenne brûlée'), value: sum.avgCaloriesBurned, unit: tr('kcal/j'), hint: '${n0(sum.totalCaloriesBurned)} kcal au total', color: C.burned,
        spark: KpiSpark(values: series((b) => b.caloriesBurned), goal: g?.activeCaloriesGoal, better: 'high'),
        delta: delta(sum.avgCaloriesBurned, prev?.avgCaloriesBurned, 'high'),
      ),
      Kpi(
        key: 'avg-steps', icon: KpiIcon.steps, label: tr('Moyenne de pas'), value: sum.avgSteps, unit: tr('pas/j'), hint: '${n0(sum.totalSteps)} pas au total', color: C.steps,
        spark: KpiSpark(values: s.buckets.map<double?>((b) => b.steps > 0 ? b.steps : null).toList(), goal: g?.stepsGoal, better: 'high'),
        delta: delta(sum.avgSteps, prev?.avgSteps, 'high'),
      ),
      Kpi(
        key: 'net', icon: KpiIcon.balance, label: tr('Bilan net moyen'), value: sum.avgNetCalories, unit: 'kcal', hint: tr('Mangées − actives, par jour'), color: C.carbs,
        spark: KpiSpark(values: series((b) => b.netCalories < 0 ? 0 : b.netCalories), better: 'low'),
        delta: delta(sum.avgNetCalories, prev?.avgNetCalories, 'low'),
      ),
      if (sum.estimatedDeficitKcal != null)
        Kpi(key: 'deficit', icon: KpiIcon.down, label: tr('Déficit estimé'), value: sum.estimatedDeficitKcal, unit: 'kcal', signed: true, hint: '≈ ${n1(sum.estimatedFatLossKg)} kg de graisse', color: C.ok),
      Kpi(key: 'streak', icon: KpiIcon.streak, label: tr('Série en cours'), value: s.currentStreakDays.toDouble(), unit: tr('jours'), hint: tr("Jours saisis d'affilée"), color: const Color(0xFFFF9F0A)),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final s = _stats;
    final m = _metric;
    final goals = _store.goals;
    final records = _records(context.watch<AchievementsStore>().data?.records ?? const []);

    return PageScroll(
      onRefresh: () async {
        await _load();
      },
      topExtra: _store.isOther ? 56 : 0,
      children: [
        PageTitle(tr('Tendances')),
        Segmented<StatsPeriod>(
          options: [for (final p in _periods) (p.$1, I18n.instance.isEnglish ? _periodsEn[p.$1]! : p.$2)],
          value: _period,
          onChanged: (p) {
            if (p == _period) return;
            _period = p;
            _load();
          },
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(0, 14, 0, 10),
          child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            IconBtn('‹', onTap: () => _move(-1), label: tr('Période précédente')),
            Text(_rangeLabel(), style: const TextStyle(fontWeight: FontWeight.w600)),
            IconBtn('›', onTap: _isCurrent ? null : () => _move(1), label: tr('Période suivante')),
          ]),
        ),
        SizedBox(
          height: 46,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.only(top: 2, bottom: 12),
            itemCount: _metrics.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, i) {
              final mm = _metrics[i];
              final on = mm.key == _metricKey;
              return Pressable(
                scale: 0.95,
                onTap: () {
                  HapticFeedback.selectionClick();
                  setState(() => _metricKey = mm.key);
                },
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                  decoration: BoxDecoration(color: on ? C.surface3 : C.surface, borderRadius: BorderRadius.circular(999)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Swatch(mm.color),
                    AnimatedDefaultTextStyle(
                      duration: const Duration(milliseconds: 200),
                      style: TextStyle(fontSize: 14, color: on ? C.text : C.text2, fontWeight: on ? FontWeight.w600 : FontWeight.w400),
                      child: Text(tr(mm.label)),
                    ),
                  ]),
                ),
              );
            },
          ),
        ),
        if (s == null)
          const Skeleton(height: 320)
        else ...[
          AnimatedOpacity(
            duration: const Duration(milliseconds: 200),
            opacity: _loading ? 0.6 : 1,
            child: AppCard(
              child: BarChart(
                points: [
                  for (var i = 0; i < s.buckets.length; i++)
                    BarPoint(
                      key: s.buckets[i].start,
                      axisLabel: _axisLabel(s.buckets[i], i, s),
                      title: _bucketTitle(s.buckets[i], s) + (s.granularity != 'day' && s.buckets[i].daysLogged > 0 ? ' · ${tr('{n} j saisis', {'n': s.buckets[i].daysLogged})}' : ''),
                      value: m.value(s.buckets[i]),
                      hasData: s.buckets[i].daysLogged > 0,
                    ),
                ],
                color: m.color,
                unit: tr(m.unit),
                decimals: m.decimals,
                goal: m.goal(goals),
                goalLabel: tr(m.goalLabel),
                valueLabel: tr(m.label) + (s.granularity == 'day' ? '' : ' · ${tr('moyenne/jour')}'),
                summaryLabel: tr('Moyenne par jour saisi'),
                summaryValue: s.summary.daysLogged > 0 ? m.avg(s) : null,
                rangeLabel: _rangeLabel(),
              ),
            ),
          ),
          if (records.isNotEmpty) ...[
            SectionTitle(tr('Records personnels')),
            _grid([for (final r in records) RecordCard(r, fresh: _inPeriod(r, s))]),
          ],
          if (s.summary.daysLogged > 0) ...[
            SectionTitle(tr('Répartition des calories')),
            MacroCard(key: ValueKey('macro${s.from}${s.period.name}'), summary: s.summary, goals: goals),
          ],
          SectionTitle(tr('Points clés'), small: '${s.summary.daysLogged} / ${s.summary.daysInPeriod} jours saisis'),
          // Recréées à chaque période : les animations d'entrée se rejouent quand on change de semaine ou de mois.
          KeyedSubtree(key: ValueKey('${s.from}${s.period.name}'), child: _grid([for (final (i, k) in _kpis(s).indexed) KpiCard(kpi: k, index: i)])),
          if (s.weight != null) ...[
            SectionTitle(tr('Poids')),
            // Le suivi complet (historique, scan corporel, composition) a son propre onglet.
            _weightLink(s.weight!),
          ],
        ],
      ],
    );
  }

  /// Carte vers l'onglet Poids : dernier poids et évolution sur la période.
  Widget _weightLink(WeightSummary w) {
    return Pressable(
      scale: 0.98,
      onTap: () => _store.goToTab(2),
      child: AppCard(
        child: Row(children: [
          Container(
            width: 40,
            height: 40,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: const Color(0xFFFF8A3D).withValues(alpha: 0.16), borderRadius: BorderRadius.circular(12)),
            child: const Svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z"/>', size: 22, color: Color(0xFFFF8A3D), stroke: 1.9),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(w.currentKg != null ? '${n1(w.currentKg)} kg' : tr('Aucune pesée'), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
              Text(
                w.periodChangeKg != null ? tr('{n} kg sur la période', {'n': signed1(_round1(w.periodChangeKg!))}) : tr('Historique, scan corporel et composition'),
                style: T.small,
              ),
            ]),
          ),
          const Text('›', style: TextStyle(fontSize: 24, color: C.text3)),
        ]),
      ),
    );
  }

  double _round1(double v) => (v * 10).round() / 10;

  /// Records de tout l'historique, calculés avec les trophées.
  List<PersonalRecord> _records(List<PersonalRecord> list) {
    int rank(PersonalRecord r) {
      final i = _recordOrder.indexOf(r.id);
      return i < 0 ? _recordOrder.length : i;
    }

    return [...list]..sort((a, b) => rank(a) - rank(b));
  }

  /// Record établi sur la période affichée (semaine du record : son lundi).
  bool _inPeriod(PersonalRecord r, Stats s) => r.date != null && r.date!.compareTo(s.from) >= 0 && r.date!.compareTo(s.to) <= 0;

  /// Grille de cartes, 2 colonnes (3 sur grand écran), cartes d'une même rangée à la même hauteur.
  Widget _grid(List<Widget> cards) {
    return LayoutBuilder(builder: (context, box) {
      final cols = box.maxWidth >= 640 ? 3 : 2;
      final rows = <Widget>[];
      for (var i = 0; i < cards.length; i += cols) {
        rows.add(IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (var c = 0; c < cols; c++) ...[
              if (c > 0) const SizedBox(width: 12),
              Expanded(child: i + c < cards.length ? cards[i + c] : const SizedBox.shrink()),
            ],
          ]),
        ));
        if (i + cols < cards.length) rows.add(const SizedBox(height: 12));
      }
      return Column(children: rows);
    });
  }
}
