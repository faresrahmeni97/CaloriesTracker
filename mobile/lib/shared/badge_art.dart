import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../core/api/models.dart';
import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import '../core/util/dates.dart';
import 'ring_variants.dart';

enum MedalShape { circle, hexagon, shield, octagon, burst }

enum MedalIcon { flame, rings, spark, target, steps }

/// Les quatre factures des récompenses Apple Fitness :
/// enamel  émail blanc et cercles d'émail colorés cloisonnés d'or, grand chiffre en fil d'or (Move Goals) ;
/// split   émail coloré en haut, bandeau de métal gravé en diagonale en bas (Perfect Month, défis mensuels) ;
/// dark    laque noire cerclée d'or, pictogramme en or massif (records d'entraînement) ;
/// half    moitié haute en or gravé, moitié basse noire striée de chevrons d'or (plus longue séance).
enum MedalStyle { enamel, split, dark, half }

enum MedalMetal { gold, silver, rose }

/// Apparence d'une médaille. from / to : teintes de l'émail (claire, profonde), reprises par les jauges.
class BadgeArt {
  const BadgeArt({
    required this.style,
    required this.shape,
    required this.metal,
    required this.from,
    required this.to,
    this.prism = false,
    this.text,
    this.icon,
    this.band,
    this.chevrons = 0,
    this.sparkle = false,
    this.stars = 4,
    this.image,
    this.stops,
    required this.seed,
  });

  final MedalStyle style;
  final MedalShape shape;
  final MedalMetal metal;
  final Color from, to;
  final bool prism;
  final String? text;
  final MedalIcon? icon;
  final String? band;
  final int chevrons;
  final bool sparkle;

  /// Nombre d'étincelles (4 par défaut, jusqu'à 8 pour les plus rares).
  final int stars;

  /// Illustration posée sur la médaille comme un autocollant, qui en déborde (trophées personnels).
  final String? image;

  /// Émail à plusieurs teintes, à la place de from → to (diamant de l'objectif de poids).
  final List<Color>? stops;
  final int seed;
}

const categoryLabel = {
  AchievementCategory.challenge: 'Défis',
  AchievementCategory.activity: 'Activité',
  AchievementCategory.steps: 'Pas',
  AchievementCategory.consistency: 'Régularité',
  AchievementCategory.nutrition: 'Nutrition',
  AchievementCategory.weight: 'Poids',
};

/// Émaux vifs, dans l'esprit des récompenses Apple.
const _enamel = <String, List<String>>{
  'red': ['#ff8a7a', '#ff3b4f'],
  'orange': ['#ffc15e', '#ff8a00'],
  'yellow': ['#fff27a', '#ffcc00'],
  'green': ['#b8f56e', '#34c759'],
  'mint': ['#7dffe6', '#00c7be'],
  'cyan': ['#7ff0ff', '#1fc8f2'],
  'blue': ['#7ec4ff', '#2f7bff'],
  'indigo': ['#a8a4ff', '#5e5ce6'],
  'purple': ['#d59cff', '#9b4dff'],
  'pink': ['#ff9fd0', '#ff3fa0'],
  'coral': ['#ffb199', '#ff5e3a'],
  'ruby': ['#ff8fa3', '#d0103a'],
  'gold': ['#ffe9a3', '#ffa600'],
};

class _Design {
  const _Design({
    this.style,
    this.shape,
    this.metal,
    this.icon,
    this.text,
    this.band,
    this.chevrons,
    this.sparkle,
    this.enamel,
    this.stars,
    this.image,
  });

  final MedalStyle? style;
  final MedalShape? shape;
  final MedalMetal? metal;
  final MedalIcon? icon;
  final String? text, band, enamel;
  final int? chevrons;
  final bool? sparkle;
  final int? stars;
  final String? image;
}

/// Une famille = un style et une forme ; chaque trophée y ajoute son chiffre ou son pictogramme.
const _family = <AchievementCategory, _Design>{
  AchievementCategory.challenge: _Design(style: MedalStyle.split, shape: MedalShape.hexagon, metal: MedalMetal.gold, sparkle: true),
  AchievementCategory.activity: _Design(style: MedalStyle.dark, shape: MedalShape.circle, metal: MedalMetal.gold, enamel: 'orange'),
  AchievementCategory.steps: _Design(style: MedalStyle.dark, shape: MedalShape.hexagon, metal: MedalMetal.gold, enamel: 'mint'),
  AchievementCategory.consistency: _Design(style: MedalStyle.enamel, shape: MedalShape.circle, metal: MedalMetal.gold, enamel: 'indigo'),
  AchievementCategory.nutrition: _Design(style: MedalStyle.split, shape: MedalShape.hexagon, metal: MedalMetal.silver, enamel: 'green'),
  AchievementCategory.weight: _Design(style: MedalStyle.enamel, shape: MedalShape.circle, metal: MedalMetal.gold, enamel: 'pink'),
};

const _design = <String, _Design>{
  // Défis : hexagone d'émail aux couleurs de leur animation, bandeau d'or gravé
  'full-day': _Design(text: '5', band: 'JOURNÉE'),
  'week-under-max': _Design(text: '7', band: 'PLAFOND'),
  'week-protein': _Design(text: '7', band: 'PROTÉINES'),
  'week-fiber': _Design(text: '7', band: 'FIBRES'),
  'week-burn': _Design(text: '7', band: 'ACTIF'),
  'week-steps': _Design(text: '7', band: 'PAS'),
  'week-steps-10k': _Design(shape: MedalShape.burst, text: '10k', band: 'SEMAINE'),
  'perfect-week': _Design(text: '7', band: 'PARFAITE'),
  'full-week': _Design(text: '7', band: 'COMPLÈTE'),

  // Activité : laque noire et or, comme les records d'entraînement
  'burn-first': _Design(icon: MedalIcon.flame),
  'burn-200': _Design(style: MedalStyle.half, icon: MedalIcon.flame, chevrons: 2),
  'burn-300': _Design(style: MedalStyle.half, icon: MedalIcon.flame, chevrons: 3),
  'burn-400': _Design(style: MedalStyle.half, icon: MedalIcon.flame, chevrons: 4),
  'burn-1000': _Design(text: '1000'),
  'burn-goal-100': _Design(text: '100'),
  'burn-total-10k': _Design(text: '10k'),
  'burn-total-100k': _Design(text: '100k'),

  // Pas : hexagone noir, et la montagne de chevrons pour les longues journées
  'steps-first': _Design(icon: MedalIcon.steps),
  'steps-streak-30': _Design(text: '30'),
  'steps-goal-30': _Design(text: '×30'),
  'steps-goal-100': _Design(text: '×100'),
  'steps-avg-8k': _Design(style: MedalStyle.split, text: '8k', band: 'MOYENNE', enamel: 'mint'),
  // Paliers suivants : les couleurs de leur animation rare, et de plus en plus d'étincelles.
  'steps-avg-10k': _Design(style: MedalStyle.split, text: '10k', band: 'MOYENNE', sparkle: true, stars: 4),
  'steps-avg-12k': _Design(style: MedalStyle.split, text: '12k', band: 'MOYENNE', sparkle: true, stars: 5),
  'steps-avg-15k': _Design(style: MedalStyle.split, text: '15k', band: 'MOYENNE', sparkle: true, stars: 6),
  'steps-avg-20k': _Design(style: MedalStyle.split, text: '20k', band: 'MOYENNE', sparkle: true, stars: 8),
  'steps-15k': _Design(style: MedalStyle.half, shape: MedalShape.circle, icon: MedalIcon.steps, chevrons: 1),
  'steps-20k': _Design(style: MedalStyle.half, shape: MedalShape.circle, icon: MedalIcon.steps, chevrons: 2),
  'steps-30k': _Design(style: MedalStyle.half, shape: MedalShape.circle, icon: MedalIcon.steps, chevrons: 3),
  // Trophée personnel de Wijden : or rose, fond laqué rose, et son portrait en autocollant.
  'wijden-17k': _Design(
      style: MedalStyle.dark, shape: MedalShape.circle, metal: MedalMetal.rose, image: 'assets/awards/wijden_17k.webp', sparkle: true, stars: 8),
  'steps-total-100k': _Design(text: '100k'),
  'steps-total-1m': _Design(text: '1M'),

  // Régularité : émail cloisonné et grands chiffres en fil d'or
  'first-day': _Design(icon: MedalIcon.spark, enamel: 'yellow'),
  'streak-7': _Design(text: '7', enamel: 'cyan'),
  'streak-30': _Design(text: '30', enamel: 'blue'),
  'streak-100': _Design(text: '100', enamel: 'indigo'),
  'days-50': _Design(text: '50', enamel: 'purple'),
  'days-365': _Design(text: '365', enamel: 'red'),

  // Nutrition : hexagones à bandeau d'argent, comme les défis mensuels
  'perfect-day': _Design(style: MedalStyle.enamel, shape: MedalShape.circle, metal: MedalMetal.gold, icon: MedalIcon.rings, enamel: 'red'),
  'perfect-10': _Design(text: '10', band: 'PARFAITES', enamel: 'red'),
  'perfect-100': _Design(text: '100', band: 'PARFAITES', enamel: 'orange'),
  'protein-30': _Design(text: '30', band: 'PROTÉINES', enamel: 'green'),
  'fiber-30': _Design(text: '30', band: 'FIBRES', enamel: 'cyan'),

  // Poids
  // Poids : les plus prestigieux. Émail de la couleur de leur feu d'artifice, bandeau d'or gravé « KILOS »,
  // et de plus en plus d'étincelles ; l'objectif est un sceau de diamant serti de platine.
  'weight-1': _Design(style: MedalStyle.split, text: '−1', band: 'KILO', enamel: 'pink', sparkle: true, stars: 4),
  'weight-2': _Design(style: MedalStyle.split, text: '−2', band: 'KILOS', enamel: 'coral', sparkle: true, stars: 4),
  'weight-3': _Design(style: MedalStyle.split, text: '−3', band: 'KILOS', enamel: 'cyan', sparkle: true, stars: 5),
  'weight-5': _Design(style: MedalStyle.split, text: '−5', band: 'KILOS', enamel: 'purple', sparkle: true, stars: 5),
  'weight-10': _Design(style: MedalStyle.split, text: '−10', band: 'KILOS', enamel: 'indigo', sparkle: true, stars: 6),
  'weight-15': _Design(style: MedalStyle.split, text: '−15', band: 'KILOS', enamel: 'ruby', sparkle: true, stars: 7),
  'weight-20': _Design(style: MedalStyle.split, text: '−20', band: 'KILOS', enamel: 'gold', sparkle: true, stars: 7),
  'weight-target': _Design(
      style: MedalStyle.split, shape: MedalShape.burst, metal: MedalMetal.silver, icon: MedalIcon.target, band: 'OBJECTIF', sparkle: true, stars: 8),
};

const _goldFace = ['#ffe9a3', '#c9971c'];

BadgeArt badgeArt(String id, AchievementCategory category) {
  final fam = _family[category]!;
  final spec = _design[id] ?? const _Design(icon: MedalIcon.spark);

  final style = spec.style ?? fam.style!;
  final shape = spec.shape ?? fam.shape!;
  final metal = spec.metal ?? fam.metal!;
  final enamelKey = spec.enamel ?? fam.enamel;
  var colors = enamelKey != null ? _enamel[enamelKey]! : _goldFace;
  if (style == MedalStyle.dark || style == MedalStyle.half) colors = _goldFace;
  var from = hex(colors[0]);
  var to = hex(colors[1]);
  if (id == 'weight-target') {
    from = hex('#e2d6ff');
    to = hex('#9fe8ff');
  }

  // Un défi prend les couleurs de son animation rare : on reconnaît l'Améthyste, l'Émeraude…
  final fx = category == AchievementCategory.challenge || id.startsWith('steps-avg-') ? challengeFx[id] : null;
  if (fx != null) {
    from = fx.stops.first.color;
    to = fx.nova ? hex('#b48cff') : fx.stops.last.glow;
  }

  return BadgeArt(
    style: style,
    shape: shape,
    metal: metal,
    from: from,
    to: to,
    prism: fx?.prism ?? false,
    text: spec.text ?? fam.text,
    icon: spec.icon ?? fam.icon,
    band: switch (spec.band ?? fam.band) { final b? => tr(b), null => null },
    chevrons: spec.chevrons ?? fam.chevrons ?? 0,
    sparkle: spec.sparkle ?? fam.sparkle ?? false,
    stars: spec.stars ?? 4,
    image: spec.image,
    // Émail diamant de l'objectif de poids : blanc, violet et bleu ciel.
    stops: id == 'weight-target' ? [hex('#ffffff'), hex('#e2d6ff'), hex('#b48cff'), hex('#9fe8ff'), hex('#ffffff')] : null,
    seed: _hash(id),
  );
}

BadgeArt artOf(Achievement a) => badgeArt(a.id, a.category);

/// Médaille de l'objectif de pas du jour, remise par l'animation de fin de journée : émail bleu ciel
/// cloisonné d'or et grand chiffre en fil d'or, comme les Move Goals d'Apple.
BadgeArt stepsGoalArt(double goal) => BadgeArt(
      style: MedalStyle.enamel,
      shape: MedalShape.circle,
      metal: MedalMetal.gold,
      from: hex(_enamel['cyan']![0]),
      to: hex(_enamel['cyan']![1]),
      text: '${_nf.format(goal / 1000)}k',
      seed: 1,
    );

int _hash(String text) {
  var h = 0;
  for (final c in text.codeUnits) {
    h = (h * 31 + c) & 0xFFFFFFFF;
  }
  return h;
}

/// Avancement de 0 à 1 d'un trophée non gagné.
double progressOf(Achievement a) => a.earned ? 1 : (a.target > 0 ? (a.current / a.target).clamp(0.0, 1.0) : 0.0);

NumberFormat get _nf => numberFormat('#,##0.#');

String progressText(Achievement a) => '${_nf.format(a.current)}/${_nf.format(a.target)} ${tr(a.unit)}';

/// « Plus que 3 jours », « Plus que 240 kcal »…
String remainingText(Achievement a) => tr('Plus que {n} {unit}', {'n': _nf.format((a.target - a.current).clamp(0, double.infinity)), 'unit': tr(a.unit)});
