import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/auth/auth_service.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/activity_rings.dart';
import '../../shared/steps_award_fx.dart';
import '../../shared/badge_art.dart';
import '../../shared/count_up.dart';
import '../../shared/flame.dart';
import '../../shared/medal.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ring_variants.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';
import '../entry/entry_editor.dart';

class _Macro {
  const _Macro(this.label, this.color, this.value, this.goal, this.min);
  final String label;
  final Color color;
  final double value;
  final double? goal;
  final bool min;
}

class _Motivation {
  const _Motivation(this.tone, this.title, this.text);
  final String tone; // fire | ok | info
  final String title, text;
}

class SummaryPage extends StatefulWidget {
  const SummaryPage({super.key});

  @override
  State<SummaryPage> createState() => _SummaryPageState();
}

class _SummaryPageState extends State<SummaryPage> {
  late final TrackingStore _store;
  final String _today = todayIso();
  late String _weekStart;
  List<DailyEntry> _entries = [];
  Stats? _stats;
  bool _loading = true;
  int _rev = -1;
  int _req = 0;

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _weekStart = startOfWeek(_store.selectedDate);
    _store.addListener(_onStore);
    _store.loadGoals().catchError((_) => null);
    _onStore();
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    super.dispose();
  }

  /// Recharge à chaque changement de semaine ou après une saisie ; garde la bande alignée sur le jour choisi.
  void _onStore() {
    final ws = startOfWeek(_store.selectedDate);
    final weekChanged = ws != _weekStart;
    if (weekChanged) _weekStart = ws;
    if (weekChanged || _rev != _store.revision) {
      _rev = _store.revision;
      _load();
    }
    if (mounted) setState(() {});
  }

  Future<void> _load() async {
    final id = ++_req;
    final from = _weekStart;
    setState(() => _loading = true);
    try {
      final r = await Future.wait([
        _store.api.getEntries(from, addDays(from, 6)),
        _store.api.getStats(StatsPeriod.week, from, _today),
      ]);
      if (!mounted || id != _req) return;
      setState(() {
        _entries = r[0] as List<DailyEntry>;
        _stats = r[1] as Stats;
        _loading = false;
      });
      // Anneaux fermés depuis la dernière visite : place à l'animation.
      _store.rings.check(_entries, _store.goals);
    } on ApiException {
      if (mounted && id == _req) setState(() => _loading = false);
    }
  }

  DailyEntry? get _entry => _entries.where((e) => e.date == _store.selectedDate).firstOrNull;
  Goals? get _goals => _store.goals;

  void _edit() {
    if (_store.canWrite) openEntryEditor(context, _store.selectedDate);
  }

  void _shiftWeek(int days) {
    final next = addDays(_store.selectedDate, days);
    _store.selectDate(next.compareTo(_today) > 0 ? _today : next);
  }

  double get _burnRatio {
    final e = _entry;
    final g = _goals?.activeCaloriesGoal;
    return e != null && g != null && g > 0 ? e.caloriesBurned / g : 0;
  }

  _Motivation? _motivation() {
    if (_store.isOther) return null;
    final e = _entry;
    final g = _goals;
    final a = _store.achievements.data;
    final isToday = _store.selectedDate == _today;
    if (e == null) {
      return isToday ? _Motivation('info', tr('Nouvelle journée'), tr('Saisissez vos repas pour remplir les anneaux et garder votre série.')) : null;
    }
    final perfect = g != null && e.caloriesEaten > 0 && e.caloriesEaten <= g.dailyCaloriesMax && e.proteinG >= g.proteinMinG && e.fiberG >= g.fiberMinG;
    final r = _burnRatio;
    if (perfect && r >= 1) return _Motivation('ok', tr('Journée parfaite'), tr("Les trois anneaux sont fermés et l'objectif actif est atteint."));
    if (r >= 2) return _Motivation('fire', tr(burnLevel(r).label), tr('{n} % de votre objectif actif. Vous êtes en feu !', {'n': n0(r * 100)}));
    if (perfect) return _Motivation('ok', tr('Anneaux fermés'), tr('Calories, protéines et fibres : les trois objectifs sont tenus.'));
    final near = (a?.badges ?? []).where((b) => !b.earned && progressOf(b) >= 0.6).toList()..sort((x, y) => progressOf(y).compareTo(progressOf(x)));
    if (near.isNotEmpty) return _Motivation('info', tr('Bientôt « {title} »', {'title': near.first.title}), tr('{rest} pour décrocher ce trophée.', {'rest': remainingText(near.first)}));
    if (a != null && a.currentStreak >= 3 && isToday) return _Motivation('fire', tr('Série de {n} jours', {'n': a.currentStreak}), tr('Revenez demain pour la prolonger.'));
    if (g != null) {
      final burnLeft = g.activeCaloriesGoal - e.caloriesBurned;
      if (burnLeft > 0) return _Motivation('info', tr('Allumez la flamme'), tr('Encore {n} kcal actives pour atteindre votre objectif.', {'n': n0(burnLeft)}));
      final stepsLeft = g.stepsGoal - (e.steps ?? 0);
      if (stepsLeft > 0 && isToday) return _Motivation('info', tr('En marche'), tr('Encore {n} pas pour atteindre vos {goal} pas.', {'n': n0(stepsLeft), 'goal': n0(g.stepsGoal)}));
      final protLeft = g.proteinMinG - e.proteinG;
      if (protLeft > 0) return _Motivation('info', tr('Presque'), tr("Encore {n} g de protéines pour fermer l'anneau Protéines.", {'n': n1(protLeft)}));
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final goals = _goals;
    final entry = _entry;
    final selected = _store.selectedDate;
    final isCurrentWeek = _weekStart == startOfWeek(_today);
    final initial = (auth.user?.displayName ?? '?').characters.firstOrNull?.toUpperCase() ?? '?';

    return PageScroll(
      onRefresh: () async {
        _store.bump();
        await Future<void>.delayed(const Duration(milliseconds: 600));
      },
      topExtra: _store.isOther ? 56 : 0,
      children: [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(formatLongDay(selected).toUpperCase(), style: T.eyebrow),
              LargeTitle(tr('Résumé')),
            ]),
          ),
          Pressable(
            onTap: () => _store.goToTab(4),
            child: Container(
              width: 36,
              height: 36,
              margin: const EdgeInsets.only(bottom: 10),
              alignment: Alignment.center,
              decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5E5CE6), Color(0xFFBF5AF2)])),
              child: Text(initial, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
            ),
          ),
        ]),

        // Bande de la semaine avec mini-anneaux
        Padding(
          padding: const EdgeInsets.only(top: 12, bottom: 16),
          child: Row(children: [
            IconBtn('‹', onTap: () => _shiftWeek(-7), label: tr('Semaine précédente')),
            const SizedBox(width: 6),
            Expanded(child: Row(children: [for (var i = 0; i < 7; i++) Expanded(child: _dayCell(addDays(_weekStart, i), selected, goals))])),
            const SizedBox(width: 6),
            IconBtn('›', onTap: isCurrentWeek ? null : () => _shiftWeek(7), label: tr('Semaine suivante')),
          ]),
        ),

        if (_loading && entry == null)
          const Skeleton(height: 210)
        else
          Stagger(children: [
            _ringsCard(entry, goals),
            if (_motivation() case final m?) _gap(_coach(m)),
            if (entry != null) ..._detail(entry, goals),
          ]),
      ],
    );
  }

  Widget _dayCell(String date, String selected, Goals? goals) {
    final future = date.compareTo(_today) > 0;
    final isSel = date == selected;
    final isToday = date == _today;
    final entry = _entries.where((e) => e.date == date).firstOrNull;
    return Opacity(
      opacity: future ? 0.3 : 1,
      child: Pressable(
        onTap: future ? null : () => _store.selectDate(date),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 250),
          padding: const EdgeInsets.symmetric(vertical: 6),
          decoration: BoxDecoration(color: isSel ? C.surface : Colors.transparent, borderRadius: BorderRadius.circular(12)),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(
              width: 22,
              height: 22,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: isToday ? C.calories : Colors.transparent, shape: BoxShape.circle),
              child: Text(formatWeekdayLetter(date), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: isToday ? Colors.white : C.text2, height: 1)),
            ),
            const SizedBox(height: 6),
            ActivityRings(data: dayRings(entry, goals), size: 34, thickness: 0.15),
          ]),
        ),
      ),
    );
  }

  Widget _ringsCard(DailyEntry? entry, Goals? goals) {
    final closed = closedGoals(entry, goals).length;
    final canWrite = _store.canWrite;
    final rings = dayRings(entry, goals);

    Widget content;
    if (entry == null) {
      content = LayoutBuilder(builder: (context, box) {
        final narrow = box.maxWidth < 330;
        final text = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(tr('Aucune saisie'), style: T.valueLg),
          const SizedBox(height: 6),
          Text(canWrite ? tr('Collez le résumé de Claude ou saisissez vos totaux.') : tr("Rien n'a été saisi ce jour-là."), style: T.muted),
          if (canWrite) ...[SizedBox(height: 10), AppButton(tr('Saisir la journée'), full: false, onPressed: _edit)],
        ]);
        final r = ActivityRings(data: rings, size: 150);
        return narrow
            ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [r, const SizedBox(height: 14), text])
            : Row(children: [r, const SizedBox(width: 20), Expanded(child: text)]);
      });
    } else {
      final g = goals;
      final rows = <Widget>[];
      if (g != null) {
        final kcalLeft = g.dailyCaloriesMax - entry.caloriesEaten;
        final protLeft = g.proteinMinG - entry.proteinG;
        final fibLeft = g.fiberMinG - entry.fiberG;
        rows.addAll([
          _legend(tr('Calories'), C.calories, entry.caloriesEaten, n0(g.dailyCaloriesMax), 'kcal', kcalLeft >= 0 ? tr('Reste {n} kcal', {'n': n0(kcalLeft)}) : tr('Dépassement de {n} kcal', {'n': n0(-kcalLeft)}), bad: kcalLeft < 0, ok: kcalLeft >= 0),
          _legend(tr('Protéines'), C.protein, entry.proteinG, n0(g.proteinMinG), 'g', protLeft > 0 ? tr('Manque {n} g', {'n': n1(protLeft)}) : tr('Objectif atteint'), ok: protLeft <= 0),
          _legend(tr('Fibres'), C.fiber, entry.fiberG, n0(g.fiberMinG), 'g', fibLeft > 0 ? tr('Manque {n} g', {'n': n1(fibLeft)}) : tr('Objectif atteint'), ok: fibLeft <= 0),
        ]);
      }
      content = LayoutBuilder(builder: (context, box) {
        final size = math.min(168.0, box.maxWidth * 0.46);
        return Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
          ActivityRings(data: rings, size: size),
          const SizedBox(width: 18),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (var i = 0; i < rows.length; i++) ...[if (i > 0) const SizedBox(height: 10), rows[i]],
            ]),
          ),
        ]);
      });
    }

    return Pressable(
      onTap: canWrite ? _edit : null,
      child: AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          content,
          if (closed > 0)
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Semantics(
                  button: true,
                  label: tr('Revoir l’animation des objectifs atteints'),
                  child: Pressable(
                    onTap: () {
                      if (entry != null && goals != null) {
                        HapticFeedback.lightImpact();
                        _store.rings.replay(entry, goals);
                      }
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                      decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(999)),
                      child: const Text('✦ Revoir l’animation', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      ),
    );
  }

  Widget _legend(String label, Color color, double value, String goalText, String unit, String status, {bool bad = false, bool ok = false}) {
    final style = T.valueLg.copyWith(fontSize: 22);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Eyebrow(label, swatch: color),
      FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: CountUnit(value: value, suffix: '/$goalText', unit: unit, style: style),
      ),
      Text.rich(
        TextSpan(children: [
          if (bad) const TextSpan(text: '! ', style: TextStyle(color: C.bad, fontWeight: FontWeight.w700)),
          if (ok) const TextSpan(text: '✓ ', style: TextStyle(color: C.ok, fontWeight: FontWeight.w700)),
          TextSpan(text: status),
        ]),
        style: const TextStyle(fontSize: 13, color: C.text2),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
      ),
    ]);
  }

  Widget _coach(_Motivation m) {
    final (bg, fg) = switch (m.tone) {
      'ok' => (C.ok.withValues(alpha: 0.16), C.ok),
      'info' => (C.warn.withValues(alpha: 0.14), C.warn),
      _ => (const Color(0xFFFF6A00).withValues(alpha: 0.16), C.text),
    };
    final icon = switch (m.tone) {
      'fire' => const Flame(intensity: 2, size: 26),
      'ok' => Svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', size: 22, color: fg, stroke: 2.2),
      _ => Svg('<path d="M12 3.5 14.3 9l5.7.5-4.3 3.8 1.3 5.7L12 16l-5 3 1.3-5.7L4 9.5 9.7 9z"/>', size: 22, color: fg, stroke: 2.2),
    };
    return Semantics(
      liveRegion: true,
      child: AppCard(
        child: Row(children: [
          Container(width: 40, height: 40, alignment: Alignment.center, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)), child: icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(m.title, style: const TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 4),
              Text(m.text, style: T.small),
            ]),
          ),
        ]),
      ),
    );
  }

  List<Widget> _detail(DailyEntry e, Goals? g) {
    final canWrite = _store.canWrite;
    final stepsGoal = g?.stepsGoal ?? 10000.0;
    final burnRatio = _burnRatio;
    final heat = math.min(1.0, burnRatio / 2);
    final deficit = (g?.maintenanceCalories != null && g!.maintenanceCalories! > 0) ? g.maintenanceCalories! + e.caloriesBurned - e.caloriesEaten : null;
    final weight = _stats?.weight;
    final w = _stats?.summary;
    final a = _store.achievements.data;

    final burn = AppCard(
      clip: true,
      padding: EdgeInsets.zero,
      decoration: BoxDecoration(
        color: C.surface,
        borderRadius: BorderRadius.circular(radius),
        gradient: RadialGradient(center: const Alignment(0.76, -0.56), radius: 0.9, colors: [const Color(0xFFFF6A00).withValues(alpha: heat * 0.32), Colors.transparent]),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 104, 16),
        child: Stack(clipBehavior: Clip.none, children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Eyebrow(tr('Actives brûlées'), swatch: C.burned),
            CountUnit(value: e.caloriesBurned, unit: 'kcal'),
            const SizedBox(height: 8),
            Meter(value: g == null || g.activeCaloriesGoal <= 0 ? 0 : e.caloriesBurned / g.activeCaloriesGoal, color: C.burned),
            const SizedBox(height: 4),
            Text.rich(
              TextSpan(children: [
                TextSpan(text: tr(burnLevel(burnRatio).label), style: const TextStyle(color: C.burned, fontWeight: FontWeight.w600)),
                TextSpan(text: ' · ${tr('{pct} % de {goal} kcal', {'pct': n0(burnRatio * 100), 'goal': n0(g?.activeCaloriesGoal)})}'),
              ]),
              style: T.small,
            ),
          ]),
          Positioned(right: -82, top: 0, bottom: 0, child: Center(child: Flame(intensity: burnRatio, size: 68))),
        ]),
      ),
    );

    final stepsCard = Pressable(
      onTap: canWrite ? _edit : null,
      child: AppCard(
        padding: const EdgeInsets.fromLTRB(16, 16, 112, 16),
        child: Stack(clipBehavior: Clip.none, children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Eyebrow(tr('Pas'), swatch: C.steps),
            if (e.steps != null) ...[
              Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
                CountUp(value: e.steps!.toDouble(), style: T.valueLg),
                Text(' / ${n0(stepsGoal)}', style: T.unit.copyWith(fontSize: 14)),
              ]),
              const SizedBox(height: 4),
              Text.rich(
                TextSpan(children: [
                  if (e.steps! >= stepsGoal) const TextSpan(text: '✓ ', style: TextStyle(color: C.ok, fontWeight: FontWeight.w700)),
                  TextSpan(text: e.steps! >= stepsGoal ? tr('Objectif atteint') : tr('Encore {n} pas', {'n': n0(stepsGoal - e.steps!)})),
                ]),
                style: T.small,
              ),
            ] else ...[
              const Text('–', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w700, color: C.text3)),
              Text(canWrite ? tr('Touchez pour saisir vos pas') : tr('Pas non saisis'), style: T.small),
            ],
            // Moyenne des jours de la semaine affichée où les pas ont été saisis.
            if (w != null && w.daysWithSteps > 0)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text.rich(
                  TextSpan(children: [
                    TextSpan(text: '${tr('Moyenne semaine :')} '),
                    TextSpan(text: '${n0(w.avgSteps)} ${tr('pas/j')}', style: TextStyle(fontWeight: FontWeight.w600, color: w.avgSteps >= stepsGoal ? C.steps : C.text)),
                  ]),
                  style: const TextStyle(fontSize: 12, color: C.text2),
                ),
              ),
          ]),
          // Anneau du jour, comme l'anneau Bouger : il se ferme à l'objectif et fait un second tour au-delà.
          Positioned(
            right: -98,
            top: 0,
            bottom: 0,
            child: Center(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: [if ((e.steps ?? 0) >= stepsGoal) BoxShadow(color: StepsSky.end.withValues(alpha: 0.3), blurRadius: 14)],
                ),
                child: Stack(alignment: Alignment.center, children: [
                  ActivityRings(
                    data: [RingData(key: 'steps', label: 'Pas', value: (e.steps ?? 0).toDouble(), goal: stepsGoal, color: StepsSky.color, colorEnd: StepsSky.end)],
                    size: 76,
                    thickness: 0.16,
                  ),
                  const Svg(stepsSvg, size: 26, color: StepsSky.end, fill: StepsSky.end, stroke: 0),
                ]),
              ),
            ),
          ),
        ]),
      ),
    );

    final net = AppCard(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Eyebrow(tr('Bilan net')),
      CountUnit(value: e.caloriesEaten - e.caloriesBurned, unit: 'kcal'),
      const SizedBox(height: 4),
      Text(tr('Mangées − actives'), style: T.small),
    ]));
    final def = deficit == null
        ? null
        : AppCard(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Eyebrow(tr('Déficit estimé')),
            CountUnit(value: deficit, signed: true, unit: 'kcal'),
            const SizedBox(height: 4),
            Text(tr('≈ {n} g de graisse', {'n': n1(deficit / 7.7)}), style: T.small),
          ]));
    final streak = AppCard(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Eyebrow(tr('Série')),
      CountUnit(value: (_stats?.currentStreakDays ?? 0).toDouble(), unit: tr('jours')),
      const SizedBox(height: 4),
      Text(tr("Jours saisis d'affilée"), style: T.small),
    ]));
    final weightCard = weight == null
        ? null
        : Pressable(
            onTap: () => _store.goToTab(1),
            child: AppCard(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Eyebrow(tr('Poids')),
              CountUnit(value: weight.currentKg, decimals: 1, unit: 'kg'),
              const SizedBox(height: 4),
              Text(tr('{n} kg depuis le début', {'n': signed1(weight.changeSinceStartKg)}), style: T.small, maxLines: 1, overflow: TextOverflow.ellipsis),
            ])),
          );

    final halves = [net, ?def, streak, ?weightCard];

    final recent = (a?.badges ?? []).where((b) => b.earned && b.earnedOn != null).toList()..sort((x, y) => y.earnedOn!.compareTo(x.earnedOn!));
    final next = (a?.badges ?? []).where((b) => !b.earned).toList()..sort((x, y) => progressOf(y).compareTo(progressOf(x)));

    final macros = [
      _Macro(tr('Protéines'), C.protein, e.proteinG, g?.proteinMinG, true),
      _Macro(tr('Glucides'), C.carbs, e.carbsG, g?.carbsMaxG, false),
      _Macro(tr('Lipides'), C.fat, e.fatG, g?.fatMaxG, false),
      _Macro(tr('Fibres'), C.fiber, e.fiberG, g?.fiberMinG, true),
    ];
    final maxMacro = math.max(1.0, macros.map((m) => m.value).reduce(math.max));

    return [
      _gap(burn),
      _gap(stepsCard),
      _gap(_grid2(halves)),

      if (a != null) ...[
        SectionTitle(tr('Trophées'), trailing: AppButton(tr('Tout afficher'), style: BtnStyle.ghost, onPressed: () => _store.goToTab(3))),
        Pressable(
          onTap: () => _store.goToTab(3),
          child: Semantics(
            label: tr('Trophées : {n} sur {total}', {'n': a.earnedCount, 'total': a.totalCount}),
            child: AppCard(
              child: Row(children: [
                SizedBox(
                  width: recent.isEmpty ? 58 : 58.0 + (math.min(3, recent.length) - 1) * 50,
                  height: 58,
                  child: Stack(children: [
                    if (recent.isEmpty)
                      Medal(art: badgeArt('first-day', AchievementCategory.consistency), earned: false, size: 58)
                    else
                      for (var i = 0; i < math.min(3, recent.length); i++) Positioned(left: i * 50.0, child: Medal(art: artOf(recent[i]), size: 58)),
                  ]),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text.rich(TextSpan(children: [
                      TextSpan(text: '${a.earnedCount}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
                      TextSpan(text: ' ${tr('sur {n}', {'n': a.totalCount})}', style: const TextStyle(color: C.text2)),
                    ])),
                    if (next.isNotEmpty) ...[
                      Padding(padding: const EdgeInsets.only(top: 4), child: Text(tr('Prochain : {title}', {'title': next.first.title}), style: T.small, maxLines: 1, overflow: TextOverflow.ellipsis)),
                      Padding(padding: const EdgeInsets.only(top: 4), child: Meter(value: progressOf(next.first), color: artOf(next.first).to)),
                    ],
                  ]),
                ),
              ]),
            ),
          ),
        ),
      ],

      SectionTitle(tr('Nutriments')),
      AppCard(
        child: Column(children: [
          for (var i = 0; i < macros.length; i++) ...[
            if (i > 0) const SizedBox(height: 14),
            _macroRow(macros[i], maxMacro),
          ],
        ]),
      ),

      SectionTitle(tr('Repas'), trailing: canWrite ? AppButton(tr('Modifier'), style: BtnStyle.ghost, onPressed: _edit) : null),
      AppCard(
        child: (e.description != null && e.description!.isNotEmpty) ? MealTable(text: e.description) : Text(tr('Pas de détail pour cette journée.'), style: T.muted),
      ),
    ];
  }

  /// 12 px au-dessus d'une carte qui suit une autre carte (les titres de section ont leur propre marge).
  Widget _gap(Widget w) => Padding(padding: const EdgeInsets.only(top: 12), child: w);

  Widget _grid2(List<Widget> items) {
    final rows = <Widget>[];
    for (var i = 0; i < items.length; i += 2) {
      rows.add(IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(child: items[i]),
          const SizedBox(width: 12),
          Expanded(child: i + 1 < items.length ? items[i + 1] : const SizedBox.shrink()),
        ]),
      ));
      if (i + 2 < items.length) rows.add(const SizedBox(height: 12));
    }
    return Column(children: rows);
  }

  Widget _macroRow(_Macro m, double maxMacro) {
    return Column(children: [
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Row(children: [Swatch(m.color), Text(m.label, style: const TextStyle(fontSize: 15))]),
        Text.rich(TextSpan(children: [
          TextSpan(text: n1(m.value), style: const TextStyle(fontWeight: FontWeight.w700)),
          TextSpan(text: m.goal != null && m.goal! > 0 ? ' / ${n0(m.goal)} g ${m.min ? 'min' : 'max'}' : ' g', style: const TextStyle(color: C.text2)),
        ]), style: const TextStyle(fontSize: 15)),
      ]),
      const SizedBox(height: 8),
      Meter(value: m.value / (m.goal != null && m.goal! > 0 ? m.goal! : maxMacro), color: m.color),
    ]);
  }
}
