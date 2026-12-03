import 'package:intl/intl.dart';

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

final _longDay = DateFormat('EEEE d MMMM', 'fr_FR');
final _shortDay = DateFormat('d MMM', 'fr_FR');
final _dayFull = DateFormat('d MMM y', 'fr_FR');
final _month = DateFormat('MMMM y', 'fr_FR');
final _monthShort = DateFormat('MMM', 'fr_FR');
final _weekdayNarrow = DateFormat('EEEEE', 'fr_FR');
final _longDate = DateFormat('d MMMM y', 'fr_FR');

String formatLongDay(String iso) => _cap(_longDay.format(fromIso(iso)));
String formatShortDay(String iso) => _shortDay.format(fromIso(iso));
String formatDayFull(String iso) => _dayFull.format(fromIso(iso));
String formatWeekdayLetter(String iso) => _weekdayNarrow.format(fromIso(iso)).toUpperCase();
String formatMonth(String iso) => _cap(_month.format(fromIso(iso)));
String formatMonthShort(String iso) => _cap(_monthShort.format(fromIso(iso)).replaceAll('.', ''));
String formatMonthLetter(String iso) => _monthShort.format(fromIso(iso)).substring(0, 1).toUpperCase();
String formatLongDate(DateTime d) => _longDate.format(d);

final _nf0 = NumberFormat('#,##0', 'fr_FR');
final _nf1 = NumberFormat('#,##0.#', 'fr_FR');

String n0(num? v) => v == null ? '–' : _nf0.format(v.round() == 0 ? 0 : v);
String n1(num? v) => v == null ? '–' : _nf1.format(v);
String signed1(num? v) => v == null ? '–' : '${v > 0 ? '+' : v < 0 ? '−' : ''}${_nf1.format(v.abs())}';

/// Formate pour l'animation de compteur (négatifs avec le vrai signe moins).
String formatCount(double v, {int decimals = 0, bool signed = false}) {
  final nf = NumberFormat(decimals > 0 ? '#,##0.${'#' * decimals}' : '#,##0', 'fr_FR');
  final s = nf.format(v.abs());
  if (!signed) return v < 0 ? '−$s' : s;
  return v > 0 ? '+$s' : (v < 0 ? '−$s' : s);
}
