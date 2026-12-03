import 'package:flutter/material.dart';

import '../../core/api/models.dart';
import '../../core/util/dates.dart';

const defaultStepsGoal = 10000.0;

const goalKeys = [
  'dailyCaloriesMax',
  'activeCaloriesGoal',
  'stepsGoal',
  'maintenanceCalories',
  'proteinMinG',
  'fiberMinG',
  'carbsMaxG',
  'fatMaxG',
  'initialWeightKg',
  'targetWeightKg',
  'heightCm',
];

String _show(double? v) {
  if (v == null) return '';
  return v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(1).replaceAll('.', ',');
}

/// Brouillon d'objectifs éditable (onboarding et profil) : un contrôleur par champ.
class GoalsDraft {
  GoalsDraft(Goals? g) : startDate = g?.startDate.isNotEmpty == true ? g!.startDate.substring(0, 10) : todayIso() {
    final v = <String, double?>{
      'dailyCaloriesMax': g?.dailyCaloriesMax ?? 1500,
      'activeCaloriesGoal': g?.activeCaloriesGoal ?? 500,
      'stepsGoal': g?.stepsGoal ?? defaultStepsGoal,
      'maintenanceCalories': g?.maintenanceCalories,
      'proteinMinG': g?.proteinMinG,
      'fiberMinG': g?.fiberMinG ?? 30,
      'carbsMaxG': g?.carbsMaxG,
      'fatMaxG': g?.fatMaxG,
      'initialWeightKg': g?.initialWeightKg,
      'targetWeightKg': g?.targetWeightKg,
      'heightCm': g?.heightCm,
    };
    for (final k in goalKeys) {
      c[k] = TextEditingController(text: _show(v[k]));
    }
  }

  final c = <String, TextEditingController>{};
  String startDate;

  double? num(String key) {
    final s = c[key]!.text.trim().replaceAll(',', '.');
    if (s.isEmpty) return null;
    return double.tryParse(s);
  }

  void set(String key, double? v) => c[key]!.text = _show(v);

  Map<String, dynamic> toUpsert() => {
        'dailyCaloriesMax': num('dailyCaloriesMax') ?? 0,
        'activeCaloriesGoal': num('activeCaloriesGoal') ?? 0,
        'stepsGoal': num('stepsGoal') ?? defaultStepsGoal,
        'maintenanceCalories': num('maintenanceCalories'),
        'proteinMinG': num('proteinMinG') ?? 0,
        'fiberMinG': num('fiberMinG') ?? 0,
        'carbsMaxG': num('carbsMaxG'),
        'fatMaxG': num('fatMaxG'),
        'initialWeightKg': num('initialWeightKg') ?? 0,
        'targetWeightKg': num('targetWeightKg'),
        'heightCm': num('heightCm'),
        'startDate': startDate.isEmpty ? null : startDate,
      };

  /// ~1,8 g de protéines par kg (poids cible si connu) : repère courant en sèche.
  int? suggestProtein() {
    final w = num('targetWeightKg') ?? num('initialWeightKg');
    return w == null || w <= 0 ? null : ((w * 1.8) / 5).round() * 5;
  }

  /// Ordre de grandeur sédentaire (≈ 24 kcal/kg × 1,2 hors sport, arrondi à 50).
  int? suggestMaintenance() {
    final w = num('initialWeightKg');
    return w == null || w <= 0 ? null : ((w * 24 * 1.2 * 0.85) / 50).round() * 50;
  }

  void dispose() {
    for (final t in c.values) {
      t.dispose();
    }
  }
}
