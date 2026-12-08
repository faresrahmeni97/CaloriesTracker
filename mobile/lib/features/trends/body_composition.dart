import 'package:flutter/painting.dart';

import '../../core/i18n/i18n.dart';
import '../../core/util/dates.dart';

/// Mesure d'une balance impédancemètre : clé JSON, libellé français (clé de traduction), unité.
class CompositionField {
  const CompositionField(this.key, this.label, this.unit, this.decimals, this.better, this.color);

  final String key;
  final String label;
  final String unit;
  final int decimals;

  /// Sens d'une bonne évolution : 'up', 'down', ou 'goal' (comme le poids : baisse si on vise une perte).
  final String better;

  final Color color;

  String get unitLabel => unit.isEmpty || unit == '%' ? unit : tr(unit);

  /// « 42,2 » en français, « 42.2 » en anglais.
  String format(double v) => numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(v);
}

/// Dans l'ordre du relevé Huawei Health.
const compositionFields = [
  CompositionField('bmi', 'IMC', '', 1, 'goal', Color(0xFFBF5AF2)),
  CompositionField('bodyFatPct', 'Masse grasse', '%', 1, 'down', Color(0xFFFF6482)),
  CompositionField('skeletalMuscleKg', 'Muscle squelettique', 'kg', 1, 'up', Color(0xFF30D158)),
  CompositionField('visceralFat', 'Graisse viscérale', 'niv.', 1, 'down', Color(0xFFFF9F0A)),
  CompositionField('basalMetabolismKcal', 'Métabolisme de base', 'kcal/j', 0, 'up', Color(0xFFFF7A45)),
  CompositionField('bodyWaterPct', 'Eau corporelle', '%', 1, 'up', Color(0xFF64D2FF)),
  CompositionField('boneMassKg', 'Masse osseuse', 'kg', 2, 'up', Color(0xFFE5E5EA)),
  CompositionField('proteinPct', 'Protéines', '%', 1, 'up', Color(0xFFFFD60A)),
  CompositionField('fatFreeMassKg', 'Masse non grasse', 'kg', 1, 'up', Color(0xFF7D7AFF)),
  CompositionField('heartRateBpm', 'Fréquence cardiaque', 'bpm', 0, 'down', Color(0xFFFF375F)),
];
