import 'package:flutter/material.dart';

import '../core/api/models.dart';
import '../core/theme.dart';

/// Les cinq objectifs du jour, chacun avec son anneau.
enum GoalKey { kcal, prot, fib, burn, steps }

/// Couleurs d'un anneau pour l'animation : trait, halo, et blanc chaud de la tête.
class FxColors {
  const FxColors(this.color, this.glow, this.hot);
  final Color color, glow, hot;
}

FxColors _fx(String c, String g, String h) => FxColors(hex(c), hex(g), hex(h));

/// Ordre des anneaux, de l'extérieur vers l'intérieur.
const goalOrder = [GoalKey.kcal, GoalKey.prot, GoalKey.fib, GoalKey.burn, GoalKey.steps];

const goalLabel = {
  GoalKey.kcal: 'Calories',
  GoalKey.prot: 'Protéines',
  GoalKey.fib: 'Fibres',
  GoalKey.burn: 'Calories actives',
  GoalKey.steps: 'Pas',
};

/// Couleurs de chaque anneau, plus vives que la palette des graphiques : c'est de la lumière.
final classic = <GoalKey, FxColors>{
  GoalKey.kcal: _fx('#ff2a68', '#ff0a4f', '#ffd6e3'),
  GoalKey.prot: _fx('#b8ff1f', '#7ddc00', '#f3ffd0'),
  GoalKey.fib: _fx('#2ee8ff', '#00b4e6', '#d6fbff'),
  GoalKey.burn: _fx('#ff9f0a', '#e87a00', '#ffe6bf'),
  GoalKey.steps: _fx('#1ff2df', '#00b3a6', '#ccfff9'),
};

/// Objectifs du jour atteints, avec les mêmes règles que les trophées côté API.
List<GoalKey> closedGoals(DailyEntry? e, Goals? g) {
  if (e == null || g == null) return const [];
  final met = <GoalKey, bool>{
    GoalKey.kcal: e.caloriesEaten > 0 && e.caloriesEaten <= g.dailyCaloriesMax,
    GoalKey.prot: g.proteinMinG > 0 && e.proteinG >= g.proteinMinG,
    GoalKey.fib: g.fiberMinG > 0 && e.fiberG >= g.fiberMinG,
    GoalKey.burn: g.activeCaloriesGoal > 0 && e.caloriesBurned >= g.activeCaloriesGoal,
    GoalKey.steps: (e.steps ?? 0) >= g.stepsGoal,
  };
  return goalOrder.where((k) => met[k]!).toList();
}

/// Animation rare d'un défi : sa propre matière, et un anneau par jour (semaines) ou par objectif.
class ChallengeFx {
  const ChallengeFx({
    required this.name,
    required this.rarity,
    required this.tier,
    required this.chip,
    this.dark = false,
    required this.stops,
    required this.count,
    this.prism = false,
    this.nova = false,
    this.fire = false,
  });

  final String name, rarity;

  /// 1 = rare … 4 = mythique.
  final int tier;

  /// Dégradé de la pastille de rareté ; dark = texte sombre sur fond clair.
  final List<Color> chip;
  final bool dark;
  final List<FxColors> stops;
  final int count;
  final bool prism, nova, fire;
}

final _fire = [_fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#ff7a1a', '#ff4d00', '#ffe0bf'), _fx('#ff3b30', '#d70015', '#ffd1cc')];
final _gold = [_fx('#ffc935', '#ff9d00', '#fff4d1'), _fx('#ffe27a', '#ffbf1f', '#fffbe8'), _fx('#f2a93b', '#e07b00', '#ffe9c4')];
final _fireChip = [hex('#ff3b30'), hex('#ffd23f')];

final challengeFx = <String, ChallengeFx>{
  'burn-200': ChallengeFx(name: 'Feu', rarity: 'Rare', tier: 1, chip: _fireChip, dark: true, stops: _fire, count: 2, fire: true),
  'burn-300': ChallengeFx(name: 'Feu', rarity: 'Épique', tier: 2, chip: _fireChip, dark: true, stops: _fire, count: 3, fire: true),
  'burn-400': ChallengeFx(name: 'Feu', rarity: 'Légendaire', tier: 3, chip: _fireChip, dark: true, stops: _fire, count: 4, fire: true),
  'full-day': ChallengeFx(name: 'Or', rarity: 'Rare', tier: 1, chip: [hex('#c98a00'), hex('#ffe9a3'), hex('#e0a000')], dark: true, stops: _gold, count: 5),
  'week-under-max': ChallengeFx(
    name: 'Améthyste', rarity: 'Épique', tier: 2, chip: [hex('#8a4dff'), hex('#d9a3ff')], count: 7,
    stops: [_fx('#e59cff', '#c04dff', '#fde6ff'), _fx('#c86bff', '#9b3dff', '#f3dcff'), _fx('#8f6bff', '#5a3dff', '#e6dcff')],
  ),
  'week-protein': ChallengeFx(
    name: 'Émeraude', rarity: 'Épique', tier: 2, chip: [hex('#00a86b'), hex('#b8ff6b')], dark: true, count: 7,
    stops: [_fx('#d4ff4f', '#8ad400', '#f6ffd6'), _fx('#3dff9e', '#00c46a', '#d6ffe9'), _fx('#00d68f', '#008f5d', '#ccffeb')],
  ),
  'week-fiber': ChallengeFx(
    name: 'Saphir', rarity: 'Épique', tier: 2, chip: [hex('#0a5cff'), hex('#6bd5ff')], count: 7,
    stops: [_fx('#7fe3ff', '#1fb4ff', '#e0f8ff'), _fx('#3d8bff', '#0a5cff', '#d9e7ff'), _fx('#5c5cff', '#2e2ee6', '#e0e0ff')],
  ),
  'week-burn': ChallengeFx(
    name: 'Rubis', rarity: 'Épique', tier: 2, chip: [hex('#b3002d'), hex('#ff5c8a')], count: 7, fire: true,
    stops: [_fx('#ff6b8a', '#ff1f4f', '#ffe0e8'), _fx('#ff2d55', '#d70032', '#ffd1dc'), _fx('#c4002b', '#8f001f', '#ffc2cf')],
  ),
  'week-steps': ChallengeFx(
    name: 'Jade', rarity: 'Épique', tier: 2, chip: [hex('#00a094'), hex('#7dffe6')], dark: true, count: 7,
    stops: [_fx('#7dffe6', '#1fd1c0', '#e0fffa'), _fx('#1ff2df', '#00b3a6', '#ccfff9'), _fx('#00a3b5', '#007a8a', '#c7f6ff')],
  ),
  'perfect-week': ChallengeFx(
    name: 'Prisme', rarity: 'Légendaire', tier: 3,
    chip: [hex('#ff2a68'), hex('#ffcc00'), hex('#6bff3a'), hex('#2ee8ff'), hex('#8a4dff'), hex('#ff2a68')],
    dark: true, count: 7, prism: true,
    stops: [_fx('#ff2a68', '#ff2a68', '#ffffff'), _fx('#6bff3a', '#6bff3a', '#ffffff'), _fx('#2ee8ff', '#2ee8ff', '#ffffff')],
  ),
  'full-week': ChallengeFx(
    name: 'Supernova', rarity: 'Mythique', tier: 4, chip: [hex('#ffffff'), hex('#ffc2e6'), hex('#a8d8ff'), hex('#ffffff')],
    dark: true, count: 7, nova: true,
    stops: [_fx('#fff1e0', '#ff7ac8', '#ffffff'), _fx('#ffe6f6', '#b48cff', '#ffffff'), _fx('#e3f3ff', '#4dc3ff', '#ffffff')],
  ),
};

/// Les anneaux d'un défi : ses couleurs fondues de l'extérieur vers l'intérieur.
List<FxColors> challengeRings(ChallengeFx fx) {
  return List.generate(fx.count, (i) {
    final pos = fx.count == 1 ? 0.0 : (i / (fx.count - 1)) * (fx.stops.length - 1);
    final a = fx.stops[pos.floor()];
    final b = fx.stops[(pos.floor() + 1).clamp(0, fx.stops.length - 1)];
    final t = pos - pos.floor();
    return FxColors(
      Color.lerp(a.color, b.color, t)!,
      Color.lerp(a.glow, b.glow, t)!,
      Color.lerp(a.hot, b.hot, t)!,
    );
  });
}
