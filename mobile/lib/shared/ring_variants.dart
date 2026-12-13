import 'package:flutter/material.dart';

import '../core/api/models.dart';
import '../core/theme.dart';
import 'vfx/vfx.dart';

export 'vfx/vfx.dart' show FxColors, VfxSpec, VfxStyle;

/// Les cinq objectifs du jour, chacun avec son anneau.
enum GoalKey { kcal, prot, fib, burn, steps }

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

/// Anneau des pas du Résumé : la couleur des pas vers le bleu ciel.
class StepsSky {
  StepsSky._();
  static const color = Color(0xFF00C7BE);
  static const end = Color(0xFF64D2FF);
}

/// Couleurs de chaque anneau, plus vives que la palette des graphiques : c'est de la lumière.
final classic = <GoalKey, FxColors>{
  GoalKey.kcal: _fx('#ff2a68', '#ff0a4f', '#ffd6e3'),
  GoalKey.prot: _fx('#b8ff1f', '#7ddc00', '#f3ffd0'),
  GoalKey.fib: _fx('#2ee8ff', '#00b4e6', '#d6fbff'),
  GoalKey.burn: _fx('#ff9f0a', '#e87a00', '#ffe6bf'),
  // Pas : du turquoise au bleu ciel, comme l'anneau du Résumé.
  GoalKey.steps: _fx('#64d2ff', '#00c7be', '#e6f9ff'),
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

/// Animation rare d'un défi : son effet (voir vfx/vfx.dart), ses couleurs et sa rareté.
/// Chaque famille a son effet : les flammes brûlent, les semaines fument, la Journée complète est une
/// étoile à cinq branches, la Semaine parfaite éclate en bulles prismatiques, la Semaine complète en supernova.
class ChallengeFx {
  const ChallengeFx({
    required this.name,
    required this.rarity,
    required this.tier,
    required this.style,
    required this.chip,
    this.dark = false,
    required this.stops,
    this.prism = false,
    this.nova = false,
    this.image,
    this.medal = false,
  });

  final String name, rarity;

  /// 1 = rare … 4 = mythique ; sert aussi d'intensité à l'effet.
  final int tier;
  final VfxStyle style;

  /// Dégradé de la pastille de rareté ; dark = texte sombre sur fond clair.
  final List<Color> chip;
  final bool dark;

  /// Couleurs de l'effet, reprises par l'émail de la médaille.
  final List<FxColors> stops;

  /// Émail arc-en-ciel (Prisme) ; médaille nacrée (Supernova, Constellation).
  final bool prism, nova;

  /// Illustration qui saute à l'écran après le choc (trophées personnels), chemin d'asset.
  final String? image;

  /// La médaille arrive en tournoyant pendant que le chiffre écrit par le feu d'artifice s'effrite (poids).
  final bool medal;
}

final _fire = [_fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#ff7a1a', '#ff4d00', '#ffe0bf'), _fx('#ff3b30', '#d70015', '#ffd1cc')];
final _gold = [_fx('#ffc935', '#ff9d00', '#fff4d1'), _fx('#ffe27a', '#ffbf1f', '#fffbe8'), _fx('#f2a93b', '#e07b00', '#ffe9c4')];
final _fireChip = [hex('#ff3b30'), hex('#ffd23f')];

/// Défis (trophées de la famille « Défis », flammes et records de pas) qui ont droit à une animation rare.
final challengeFx = <String, ChallengeFx>{
  'burn-200': ChallengeFx(name: 'Feu', rarity: 'Rare', tier: 1, style: VfxStyle.fire, chip: _fireChip, dark: true, stops: _fire),
  'burn-300': ChallengeFx(name: 'Feu', rarity: 'Épique', tier: 2, style: VfxStyle.fire, chip: _fireChip, dark: true, stops: _fire),
  'burn-400': ChallengeFx(name: 'Feu', rarity: 'Légendaire', tier: 3, style: VfxStyle.fire, chip: _fireChip, dark: true, stops: _fire),
  'full-day': ChallengeFx(
    name: 'Or', rarity: 'Rare', tier: 1, style: VfxStyle.star, chip: [hex('#c98a00'), hex('#ffe9a3'), hex('#e0a000')], dark: true, stops: _gold,
  ),
  'week-under-max': ChallengeFx(
    name: 'Améthyste', rarity: 'Épique', tier: 2, style: VfxStyle.smoke, chip: [hex('#8a4dff'), hex('#d9a3ff')],
    stops: [_fx('#e59cff', '#c04dff', '#fde6ff'), _fx('#c86bff', '#9b3dff', '#f3dcff'), _fx('#8f6bff', '#5a3dff', '#e6dcff')],
  ),
  'week-protein': ChallengeFx(
    name: 'Émeraude', rarity: 'Épique', tier: 2, style: VfxStyle.smoke, chip: [hex('#00a86b'), hex('#b8ff6b')], dark: true,
    stops: [_fx('#d4ff4f', '#8ad400', '#f6ffd6'), _fx('#3dff9e', '#00c46a', '#d6ffe9'), _fx('#00d68f', '#008f5d', '#ccffeb')],
  ),
  'week-fiber': ChallengeFx(
    name: 'Saphir', rarity: 'Épique', tier: 2, style: VfxStyle.smoke, chip: [hex('#0a5cff'), hex('#6bd5ff')],
    stops: [_fx('#7fe3ff', '#1fb4ff', '#e0f8ff'), _fx('#3d8bff', '#0a5cff', '#d9e7ff'), _fx('#5c5cff', '#2e2ee6', '#e0e0ff')],
  ),
  'week-burn': ChallengeFx(
    name: 'Rubis', rarity: 'Épique', tier: 2, style: VfxStyle.smoke, chip: [hex('#b3002d'), hex('#ff5c8a')],
    stops: [_fx('#ff6b8a', '#ff1f4f', '#ffe0e8'), _fx('#ff2d55', '#d70032', '#ffd1dc'), _fx('#c4002b', '#8f001f', '#ffc2cf')],
  ),
  'week-steps': ChallengeFx(
    name: 'Jade', rarity: 'Épique', tier: 2, style: VfxStyle.smoke, chip: [hex('#00a094'), hex('#7dffe6')], dark: true,
    stops: [_fx('#7dffe6', '#1fd1c0', '#e0fffa'), _fx('#1ff2df', '#00b3a6', '#ccfff9'), _fx('#00a3b5', '#007a8a', '#c7f6ff')],
  ),
  // 10 000 pas chaque jour d'une semaine : l'étoile, dans le bleu ciel des pas.
  'week-steps-10k': ChallengeFx(
    name: 'Étoile', rarity: 'Légendaire', tier: 3, style: VfxStyle.star, chip: [hex('#00c7be'), hex('#64d2ff'), hex('#e6f9ff')], dark: true,
    stops: [_fx('#9fe8ff', '#1fa6ff', '#ffffff'), _fx('#64d2ff', '#00c7be', '#e6f9ff'), _fx('#e6f9ff', '#64d2ff', '#ffffff')],
  ),
  'perfect-week': ChallengeFx(
    name: 'Prisme', rarity: 'Légendaire', tier: 3, style: VfxStyle.bubbles,
    chip: [hex('#ff2a68'), hex('#ffcc00'), hex('#6bff3a'), hex('#2ee8ff'), hex('#8a4dff'), hex('#ff2a68')], dark: true, prism: true,
    stops: [_fx('#ff2a8a', '#ff2a68', '#ffd6ea'), _fx('#8aff2a', '#5fd400', '#eaffd6'), _fx('#2ee8ff', '#00b4e6', '#d6fbff')],
  ),
  'full-week': ChallengeFx(
    name: 'Supernova', rarity: 'Mythique', tier: 4, style: VfxStyle.eclipse,
    chip: [hex('#ffffff'), hex('#ffc2e6'), hex('#a8d8ff'), hex('#ffffff')], dark: true, nova: true,
    stops: [_fx('#e3f3ff', '#7fc8ff', '#ffffff'), _fx('#9fe8ff', '#4dc3ff', '#e6faff'), _fx('#ffe6f6', '#b48cff', '#ffffff')],
  ),
  // Records de pas en une journée : un ruban par palier, chacun tiré par sa comète.
  'steps-15k': ChallengeFx(
    name: 'Foulée', rarity: 'Rare', tier: 1, style: VfxStyle.ribbon, chip: [hex('#00b3a6'), hex('#ffe27a')], dark: true,
    stops: [_fx('#1ff2df', '#00b3a6', '#ccfff9')],
  ),
  'steps-20k': ChallengeFx(
    name: 'Sprint', rarity: 'Épique', tier: 2, style: VfxStyle.ribbon, chip: [hex('#ff9f0a'), hex('#ffe27a'), hex('#1ff2df')], dark: true,
    stops: [_fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#2ee8ff', '#00b4e6', '#d6fbff')],
  ),
  'steps-30k': ChallengeFx(
    name: 'Ultra', rarity: 'Légendaire', tier: 3, style: VfxStyle.ribbon,
    chip: [hex('#ff3b30'), hex('#ffd23f'), hex('#1ff2df'), hex('#7fe3ff')], dark: true,
    stops: [_fx('#ff7a1a', '#ff4d00', '#ffe0bf'), _fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#1ff2df', '#00b3a6', '#ccfff9')],
  ),
  // Semaines de pas en moyenne : chaque palier change de matière, du lagon à la constellation.
  'steps-avg-10k': ChallengeFx(
    name: 'Lagon', rarity: 'Rare', tier: 1, style: VfxStyle.smoke, chip: [hex('#00a094'), hex('#7dffe6')], dark: true,
    stops: [_fx('#7dffe6', '#1fd1c0', '#e0fffa'), _fx('#2ee8ff', '#00b4e6', '#d6fbff'), _fx('#1fb4ff', '#0a84ff', '#d9efff')],
  ),
  'steps-avg-12k': ChallengeFx(
    name: 'Aurore boréale', rarity: 'Épique', tier: 2, style: VfxStyle.plasma, chip: [hex('#00c46a'), hex('#2ee8ff'), hex('#b48cff')], dark: true,
    stops: [_fx('#6bffb8', '#00c46a', '#e0fff0'), _fx('#2ee8ff', '#00b4e6', '#d6fbff'), _fx('#b48cff', '#7a3dff', '#efe6ff')],
  ),
  'steps-avg-15k': ChallengeFx(
    name: 'Comète', rarity: 'Légendaire', tier: 3, style: VfxStyle.ribbon, chip: [hex('#3d8bff'), hex('#7fe3ff'), hex('#ffe27a')], dark: true,
    stops: [_fx('#7fe3ff', '#3d8bff', '#ffffff')],
  ),
  'steps-avg-20k': ChallengeFx(
    name: 'Constellation', rarity: 'Mythique', tier: 4, style: VfxStyle.eclipse,
    chip: [hex('#1ff2df'), hex('#8a4dff'), hex('#ffe27a'), hex('#1ff2df')], dark: true, nova: true,
    stops: [_fx('#e6dcff', '#8a4dff', '#ffffff'), _fx('#ffe9a3', '#ffbf1f', '#ffffff'), _fx('#7dffe6', '#1ff2df', '#ffffff')],
  ),
  // Trophée personnel de Wijden : feu d'artifice, cœurs et étoiles, et son portrait qui saute à l'écran.
  'wijden-17k': ChallengeFx(
    name: 'Coup de cœur', rarity: 'Unique', tier: 4, style: VfxStyle.love,
    chip: [hex('#ff3f8e'), hex('#ffb3d9'), hex('#ffd76a'), hex('#ff3f8e')], dark: true,
    image: 'assets/awards/wijden_17k.webp',
    stops: [_fx('#ff3f8e', '#e8174f', '#ffd6ea'), _fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#b48cff', '#7a3dff', '#efe6ff')],
  ),
  // Trophées de poids : les plus prestigieux. Chaque palier a son feu d'artifice dans la couleur de sa médaille,
  // de plus en plus fourni ; la gerbe centrale écrit les kilos perdus, puis la médaille arrive.
  'weight-1': _weight('Rose', 'Rare', 1, [_fx('#ff6fae', '#ff2d8a', '#ffe0ef'), _fx('#ff9fd0', '#ff3fa0', '#fff0f7'), _fx('#ffd6ea', '#ff6fae', '#ffffff')]),
  'weight-2': _weight('Corail', 'Rare', 1, [_fx('#ff8a65', '#ff5e3a', '#ffe3d9'), _fx('#ffb199', '#ff7a50', '#fff0ea'), _fx('#ffd23f', '#ff9f0a', '#fff6d6')]),
  'weight-3': _weight('Turquoise', 'Rare', 1, [_fx('#7ff0ff', '#1fc8f2', '#e0fbff'), _fx('#2ee8ff', '#00b4e6', '#d6fbff'), _fx('#7dffe6', '#1fd1c0', '#e0fffa')]),
  'weight-5': _weight('Orchidée', 'Épique', 2, [_fx('#d59cff', '#9b4dff', '#f3e6ff'), _fx('#b06bff', '#7a3dff', '#ecdcff'), _fx('#ff9fd0', '#e0128f', '#ffe0f6')]),
  'weight-10': _weight('Minuit', 'Légendaire', 3, [_fx('#a8a4ff', '#5e5ce6', '#ecebff'), _fx('#ffd76a', '#ffb01f', '#fff4c2'), _fx('#7ec4ff', '#2f7bff', '#e0efff')]),
  'weight-15': _weight('Grenat', 'Légendaire', 3, [_fx('#ff4d6d', '#d0103a', '#ffd6de'), _fx('#ffd76a', '#ffb01f', '#fff4c2'), _fx('#ff8fa3', '#ff2d55', '#ffe6eb')]),
  'weight-20': _weight('Soleil', 'Légendaire', 3, [_fx('#ffd23f', '#ff9f0a', '#fff6d6'), _fx('#ffe9a3', '#ffbf1f', '#fffbe8'), _fx('#ff7a1a', '#ff4d00', '#ffe0bf')]),
  // L'objectif de poids : le diamant, blanc, violet et bleu ciel.
  'weight-target': _weight('Diamant', 'Mythique', 4, [_fx('#ffffff', '#b48cff', '#ffffff'), _fx('#c9b6ff', '#8a4dff', '#f3eeff'), _fx('#9fe8ff', '#4dc3ff', '#e6faff')]),
};

ChallengeFx _weight(String name, String rarity, int tier, List<FxColors> stops) => ChallengeFx(
      name: name,
      rarity: rarity,
      tier: tier,
      style: VfxStyle.fireworks,
      chip: [...stops.map((s) => s.color), stops.first.color],
      dark: true,
      medal: true,
      stops: stops,
    );

/// Paliers de poids, du plus petit au plus grand : quand plusieurs tombent d'un coup, seul le plus haut est fêté.
const weightTiers = ['weight-1', 'weight-2', 'weight-3', 'weight-5', 'weight-10', 'weight-15', 'weight-20', 'weight-target'];

/// L'effet d'un défi, prêt à jouer ; text = ce qu'écrit le feu d'artifice.
VfxSpec challengeSpec(ChallengeFx fx, [String? text]) => VfxSpec(fx.style, fx.stops, power: fx.tier, text: text);
