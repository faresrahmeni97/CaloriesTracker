import 'dart:ui' as ui;

import 'package:calories_tracker/core/api/models.dart';
import 'package:calories_tracker/core/stores.dart';
import 'package:calories_tracker/core/theme.dart';
import 'package:calories_tracker/core/util/dates.dart';
import 'package:calories_tracker/features/trends/kpi_card.dart';
import 'package:calories_tracker/features/trends/macro_card.dart';
import 'package:calories_tracker/features/weight/body_scan.dart';
import 'package:calories_tracker/features/weight/weight_journey.dart';
import 'package:calories_tracker/shared/activity_rings.dart';
import 'package:calories_tracker/shared/badge_art.dart';
import 'package:calories_tracker/shared/celebration_fx.dart';
import 'package:calories_tracker/shared/charts.dart';
import 'package:calories_tracker/shared/count_up.dart';
import 'package:calories_tracker/shared/flame.dart';
import 'package:calories_tracker/shared/medal.dart';
import 'package:calories_tracker/shared/ring_burst.dart';
import 'package:calories_tracker/shared/ring_variants.dart';
import 'package:calories_tracker/shared/steps_award.dart';
import 'package:calories_tracker/shared/vfx/core.dart' show Kit;
import 'package:calories_tracker/shared/vfx/vfx.dart';
import 'package:calories_tracker/shared/ui.dart';
import 'package:calories_tracker/shared/widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

Widget host(Widget child, {double w = 390}) => MaterialApp(
      theme: buildTheme(),
      home: Scaffold(
        body: MediaQuery(
          data: MediaQueryData(size: Size(w, 844), padding: const EdgeInsets.only(top: 47, bottom: 34)),
          child: SingleChildScrollView(padding: const EdgeInsets.all(16), child: DefaultTextStyle(style: T.base, child: child)),
        ),
      ),
    );

void paintToPicture(void Function(Canvas) draw) {
  final rec = ui.PictureRecorder();
  draw(Canvas(rec));
  rec.endRecording();
}

void main() {
  setUpAll(() async => initializeDateFormatting('fr_FR'));

  testWidgets('anneaux, flamme, compteur', (tester) async {
    await tester.pumpWidget(host(Column(children: [
      ActivityRings(data: dayRings(null, null), size: 168),
      const ActivityRings(data: [RingData(key: 'a', label: 'a', value: 1.4, goal: 1, color: C.calories, colorEnd: C.caloriesEnd)], size: 100),
      for (final i in [0.0, 0.3, 0.8, 1.5, 2.5, 3.5]) Flame(intensity: i, size: 68),
      const CountUp(value: 1869),
      const CountUnit(value: -12.5, decimals: 1, unit: 'kg'),
    ])));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump(const Duration(seconds: 2));
    expect(tester.takeException(), isNull);
  });

  testWidgets('médailles : tous les styles, gagnées ou non', (tester) async {
    final ids = [
      ('full-day', AchievementCategory.challenge), ('burn-first', AchievementCategory.activity), ('burn-300', AchievementCategory.activity),
      ('steps-first', AchievementCategory.steps), ('steps-20k', AchievementCategory.steps), ('streak-100', AchievementCategory.consistency),
      ('perfect-day', AchievementCategory.nutrition), ('perfect-10', AchievementCategory.nutrition), ('weight-target', AchievementCategory.weight),
      ('perfect-week', AchievementCategory.challenge), ('full-week', AchievementCategory.challenge), ('inconnu', AchievementCategory.weight),
    ];
    await tester.pumpWidget(host(Wrap(children: [
      for (final (id, cat) in ids) ...[
        Medal(art: badgeArt(id, cat), size: 96, shine: true, tilt: true),
        Medal(art: badgeArt(id, cat), size: 60, earned: false),
      ],
    ])));
    await tester.pump(const Duration(seconds: 3));
    await tester.pump(const Duration(seconds: 6));
    expect(tester.takeException(), isNull);
  });

  test('effets : chaque scène et chaque défi se dessinent sans erreur', () {
    final specs = <VfxSpec>[
      VfxSpec(VfxStyle.silk, [classic[GoalKey.kcal]!]),
      VfxSpec(VfxStyle.silk, [classic[GoalKey.kcal]!, classic[GoalKey.prot]!, classic[GoalKey.fib]!]),
      VfxSpec(VfxStyle.sparkler, [classic[GoalKey.steps]!]),
      for (final fx in challengeFx.values) challengeSpec(fx),
    ];
    expect({for (final s in specs) s.style}, VfxStyle.values.toSet());
    for (final spec in specs) {
      final scene = createScene(const Kit(w: 390, h: 844, cx: 195, cy: 330, s: 390), spec);
      expect(scene.textAt, greaterThan(0));
      paintToPicture((c) {
        for (var t = 0.0; t < 4.5; t += 1 / 30) {
          scene.render(c, t, 1 / 30);
        }
      });
    }
    expect(stepsGoalArt(10000).text, '10k');
  });

  testWidgets('anneaux fermés : plein écran, effet et textes', (tester) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    for (final fx in [VfxSpec(VfxStyle.silk, [classic[GoalKey.kcal]!]), challengeSpec(challengeFx['full-week']!)]) {
      final show = RingShow(title: 'Titre', subtitle: 's', fx: fx, tier: 0, replay: true);
      await tester.pumpWidget(MaterialApp(theme: buildTheme(), home: Scaffold(body: RingBurst(show: show, onClose: () {}))));
      for (var i = 0; i < 80; i++) {
        await tester.pump(const Duration(milliseconds: 50));
      }
      expect(find.byType(VfxLayer), findsOneWidget);
      expect(find.text('Titre'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('objectif de pas : plein écran et médaille', (tester) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final show = RingShow(title: 't', subtitle: 's', fx: VfxSpec(VfxStyle.sparkler, [classic[GoalKey.steps]!]), tier: 0, replay: true, steps: (value: 10432, goal: 10000));
    await tester.pumpWidget(MaterialApp(theme: buildTheme(), home: Scaffold(body: StepsAward(show: show, onClose: () {}))));
    for (var i = 0; i < 80; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.byType(Medal), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  test('célébrations : chaque famille se dessine sans erreur', () {
    for (final kind in [AchievementCategory.steps, AchievementCategory.activity, AchievementCategory.nutrition, AchievementCategory.weight, AchievementCategory.consistency]) {
      final engine = CelebrationFxEngine(kind, () => const MedalGeom(195, 330, 98));
      paintToPicture((c) {
        for (var t = 0.0; t < 5; t += 1 / 30) {
          engine.render(c, const Size(390, 844), t, 1 / 30);
        }
      });
      final still = CelebrationFxEngine(kind, () => const MedalGeom(195, 330, 98));
      paintToPicture((c) => still.render(c, const Size(390, 844), 2.4, 0, still: true));
    }
  });

  testWidgets('graphiques', (tester) async {
    final pts = [for (var i = 0; i < 7; i++) BarPoint(key: '$i', axisLabel: 'LMMJVSD'[i], title: 'Jour $i', value: i * 300.0, hasData: i != 3)];
    await tester.pumpWidget(host(Column(children: [
      BarChart(points: pts, color: C.calories, unit: 'kcal', goal: 1500, goalLabel: 'Plafond', summaryValue: 1200, rangeLabel: '1 – 7 déc.'),
      LineChart(points: [for (var i = 0; i < 7; i++) LinePoint(key: '$i', axisLabel: 'L', title: 'Jour $i', value: i == 2 ? null : 80 - i * 0.4)], target: 70),
      Segmented<int>(options: const [(1, 'S'), (2, 'M')], value: 1, onChanged: (_) {}),
    ])));
    await tester.pump(const Duration(seconds: 2));
    expect(tester.takeException(), isNull);
  });

  testWidgets('cartes des tendances', (tester) async {
    tester.view.physicalSize = const Size(390 * 3, 844 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final summary = StatsSummary(
      daysInPeriod: 7, daysLogged: 6, avgCaloriesEaten: 1800, avgCaloriesBurned: 500, avgNetCalories: 1300, avgProteinG: 140, avgCarbsG: 150, avgFatG: 60,
      avgFiberG: 28, avgSteps: 9000, totalSteps: 54000, daysWithSteps: 6, totalCaloriesEaten: 10800, totalCaloriesBurned: 3000, daysUnderCalorieMax: 6,
      daysProteinGoalMet: 4, daysFiberGoalMet: 2, daysBurnGoalMet: 5, daysStepsGoalMet: 3,
    );
    final weighIns = [
      for (var i = 0; i < 7; i++)
        WeightLog(date: '2026-11-${(20 + i).toString()}', weightKg: 83 - i * 0.1, composition: i.isEven ? {'bodyFatPct': 30 - i * 0.1, 'bodyWaterPct': 50.0, 'skeletalMuscleKg': 30.0, 'visceralFat': 10, 'bmi': 26.1} : const {}),
    ];
    final goals = Goals(
      dailyCaloriesMax: 2000, activeCaloriesGoal: 500, stepsGoal: 10000, proteinMinG: 140, fiberMinG: 30, initialWeightKg: 90, targetWeightKg: 75, heightCm: 178, startDate: '2026-06-01',
    );
    await tester.pumpWidget(host(Column(children: [
      Row(children: [
        Expanded(child: KpiCard(index: 0, kpi: Kpi(key: 'a', icon: KpiIcon.cap, label: 'Sous le plafond', value: 6, unit: '/ 6 j', hint: '≤ 2 000 kcal', ratio: 1, color: C.calories))),
        const SizedBox(width: 12),
        Expanded(
          child: KpiCard(
            index: 1,
            kpi: Kpi(
              key: 'b', icon: KpiIcon.fork, label: 'Moyenne mangée', value: 1800, unit: 'kcal/j', hint: '10 800 kcal au total', color: C.calories,
              spark: const KpiSpark(values: [1500, null, 1900, 2100, 1700, 0, 1600], goal: 2000, better: 'low'),
              delta: const KpiDelta(pct: -4.2, good: true, label: 'vs sem. préc.'),
            ),
          ),
        ),
      ]),
      MacroCard(summary: summary, goals: goals),
      WeightJourney(logs: weighIns, target: 75, selected: weighIns.last.date, onPick: (_) {}),
      BodyScan(logs: weighIns, date: weighIns.last.date, losing: true),
    ])));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 5));
    expect(tester.takeException(), isNull);
  });

  testWidgets('feuille de verre et tableau de repas', (tester) async {
    await tester.pumpWidget(host(const MealTable(text: '| Aliment | kcal | Prot | Gluc | Lip |\n|---|---|---|---|---|\n| Riz | 200 | 4 | 40 | 1 |\n| **Total journée** | 200 | 4 | 40 | 1 |\n\nNote libre')));
    await tester.pump();
    expect(find.text('Riz'), findsOneWidget);
    expect(tester.takeException(), isNull);
    expect(todayIso().length, 10);
  });
}
