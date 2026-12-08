import '../../core/i18n/i18n.dart';
import '../../core/util/dates.dart';

/// Mesure d'une balance impédancemètre : clé JSON, libellé français (clé de traduction), unité.
class CompositionField {
  const CompositionField(this.key, this.label, this.unit, this.decimals, this.better);

  final String key;
  final String label;
  final String unit;
  final int decimals;

  /// Sens d'une bonne évolution : 'up', 'down', ou 'goal' (comme le poids : baisse si on vise une perte).
  final String better;

  String get unitLabel => unit.isEmpty || unit == '%' ? unit : tr(unit);

  /// « 42,2 » en français, « 42.2 » en anglais.
  String format(double v) => numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(v);
}

/// Dans l'ordre du relevé Huawei Health.
const compositionFields = [
  CompositionField('bmi', 'IMC', '', 1, 'goal'),
  CompositionField('bodyFatPct', 'Masse grasse', '%', 1, 'down'),
  CompositionField('skeletalMuscleKg', 'Muscle squelettique', 'kg', 1, 'up'),
  CompositionField('visceralFat', 'Graisse viscérale', 'niv.', 1, 'down'),
  CompositionField('basalMetabolismKcal', 'Métabolisme de base', 'kcal/j', 0, 'up'),
  CompositionField('bodyWaterPct', 'Eau corporelle', '%', 1, 'up'),
  CompositionField('boneMassKg', 'Masse osseuse', 'kg', 2, 'up'),
  CompositionField('proteinPct', 'Protéines', '%', 1, 'up'),
  CompositionField('fatFreeMassKg', 'Masse non grasse', 'kg', 1, 'up'),
  CompositionField('heartRateBpm', 'Fréquence cardiaque', 'bpm', 0, 'down'),
];
