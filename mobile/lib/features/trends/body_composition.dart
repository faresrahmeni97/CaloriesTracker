import '../../core/i18n/i18n.dart';
import '../../core/util/dates.dart';

/// Mesure d'une balance impédancemètre : clé JSON, libellé français (clé de traduction), unité.
class CompositionField {
  const CompositionField(this.key, this.label, this.unit, this.decimals);

  final String key;
  final String label;
  final String unit;
  final int decimals;

  String get unitLabel => unit.isEmpty || unit == '%' ? unit : tr(unit);

  /// « 42,2 » en français, « 42.2 » en anglais.
  String format(double v) => numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(v);
}

/// Dans l'ordre du relevé Huawei Health.
const compositionFields = [
  CompositionField('bmi', 'IMC', '', 1),
  CompositionField('bodyFatPct', 'Masse grasse', '%', 1),
  CompositionField('skeletalMuscleKg', 'Muscle squelettique', 'kg', 1),
  CompositionField('visceralFat', 'Graisse viscérale', 'niv.', 1),
  CompositionField('basalMetabolismKcal', 'Métabolisme de base', 'kcal/j', 0),
  CompositionField('bodyWaterPct', 'Eau corporelle', '%', 1),
  CompositionField('boneMassKg', 'Masse osseuse', 'kg', 2),
  CompositionField('proteinPct', 'Protéines', '%', 1),
  CompositionField('fatFreeMassKg', 'Masse non grasse', 'kg', 1),
  CompositionField('heartRateBpm', 'Fréquence cardiaque', 'bpm', 0),
];
