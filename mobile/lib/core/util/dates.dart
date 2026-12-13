import 'package:intl/intl.dart';

import '../i18n/i18n.dart';

/// Dates « métier » en yyyy-MM-dd, toujours dans le fuseau local de l'utilisateur.

String toIso(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime fromIso(String iso) {
  final p = iso.split('-').map(int.parse).toList();
  return DateTime(p[0], p[1], p[2]);
}

String todayIso() => toIso(DateTime.now());

String addDays(String iso, int days) {
  final d = fromIso(iso);
  return toIso(DateTime(d.year, d.month, d.day + days));
}

String addMonths(String iso, int months) {
  final d = fromIso(iso);
  final target = DateTime(d.year, d.month + months, 1);
  final lastDay = DateTime(target.year, target.month + 1, 0).day;
  return toIso(DateTime(target.year, target.month, d.day < lastDay ? d.day : lastDay));
}

/// Lundi de la semaine contenant la date.
String startOfWeek(String iso) {
  final d = fromIso(iso);
  final shift = (d.weekday + 6) % 7; // lundi = 0
  return addDays(iso, -shift);
}

String _cap(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);

// Formateurs dans la langue courante, créés une fois par langue et par motif.
final _formats = <String, DateFormat>{};
final _numbers = <String, NumberFormat>{};

/// Date au format intl [pattern] (motif français ; l'anglais a son propre ordre jour/mois).
DateFormat dateFormat(String pattern) {
  final loc = I18n.instance.locale;
  final p = I18n.instance.isEnglish ? (_enPatterns[pattern] ?? pattern) : pattern;
  return _formats.putIfAbsent('$loc|$p', () => DateFormat(p, loc));
}

/// Nombre au format intl [pattern] dans la langue courante.
NumberFormat numberFormat(String pattern) {
  final loc = I18n.instance.locale;
  return _numbers.putIfAbsent('$loc|$pattern', () => NumberFormat(pattern, loc));
}

const _enPatterns = {
  'EEEE d MMMM': 'EEEE, MMMM d',
  'd MMM': 'MMM d',
  'd MMM y': 'MMM d, y',
  'd MMMM y': 'MMMM d, y',
  'd MMMM': 'MMMM d',
  'EEEE d MMMM y': 'EEEE, MMMM d, y',
};

DateFormat get _longDay => dateFormat('EEEE d MMMM');
DateFormat get _shortDay => dateFormat('d MMM');
DateFormat get _dayFull => dateFormat('d MMM y');
DateFormat get _month => dateFormat('MMMM y');
DateFormat get _monthShort => dateFormat('MMM');
DateFormat get _weekdayNarrow => dateFormat('EEEEE');
DateFormat get _longDate => dateFormat('d MMMM y');

String formatLongDay(String iso) => _cap(_longDay.format(fromIso(iso)));
String formatShortDay(String iso) => _shortDay.format(fromIso(iso));
String formatDayFull(String iso) => _dayFull.format(fromIso(iso));
String formatWeekdayLetter(String iso) => _weekdayNarrow.format(fromIso(iso)).toUpperCase();
String formatMonth(String iso) => _cap(_month.format(fromIso(iso)));
String formatMonthShort(String iso) => _cap(_monthShort.format(fromIso(iso)).replaceAll('.', ''));
String formatMonthLetter(String iso) => _monthShort.format(fromIso(iso)).substring(0, 1).toUpperCase();
String formatLongDate(DateTime d) => _longDate.format(d);

/// « Dimanche 13 décembre 2026 » (jour de la semaine compris).
String formatWeekdayDate(String iso) => _cap(dateFormat('EEEE d MMMM y').format(fromIso(iso)));

NumberFormat get _nf0 => numberFormat('#,##0');
NumberFormat get _nf1 => numberFormat('#,##0.#');

String n0(num? v) => v == null ? '–' : _nf0.format(v.round() == 0 ? 0 : v);
String n1(num? v) => v == null ? '–' : _nf1.format(v);
String signed1(num? v) => v == null ? '–' : '${v > 0 ? '+' : v < 0 ? '−' : ''}${_nf1.format(v.abs())}';

/// Formate pour l'animation de compteur (négatifs avec le vrai signe moins).
String formatCount(double v, {int decimals = 0, bool signed = false}) {
  final nf = numberFormat(decimals > 0 ? '#,##0.${'#' * decimals}' : '#,##0');
  final s = nf.format(v.abs());
  if (!signed) return v < 0 ? '−$s' : s;
  return v > 0 ? '+$s' : (v < 0 ? '−$s' : s);
}
