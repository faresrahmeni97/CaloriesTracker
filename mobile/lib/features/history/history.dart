import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/activity_rings.dart';
import '../../shared/count_up.dart';
import '../../shared/account_switcher.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import '../entry/entry_editor.dart';

/// Journal : tous les jours du mois (du plus récent au plus ancien), saisis ou non.
class HistoryPage extends StatefulWidget {
  const HistoryPage({super.key});

  @override
  State<HistoryPage> createState() => _HistoryPageState();
}

class _HistoryPageState extends State<HistoryPage> {
  late final TrackingStore _store;
  final String _today = todayIso();
  late String _monthStart = toIso(DateTime(DateTime.now().year, DateTime.now().month, 1));
  List<DailyEntry> _entries = [];
  int _rev = -1;
  int _req = 0;
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _store.addListener(_onStore);
    _store.loadGoals().catchError((_) => null);
    _onStore();
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    super.dispose();
  }

  void _onStore() {
    if (_rev != _store.revision) {
      _rev = _store.revision;
      _load();
    } else if (mounted) {
      setState(() {});
    }
  }

  String get _monthEnd {
    final d = fromIso(_monthStart);
    return toIso(DateTime(d.year, d.month + 1, 0));
  }

  Future<void> _load() async {
    final id = ++_req;
    try {
      final e = await _store.api.getEntries(_monthStart, _monthEnd);
      if (mounted && id == _req) setState(() {
        _entries = e;
        _loaded = true;
      });
    } on ApiException {
      if (mounted && id == _req) setState(() => _loaded = true);
    }
  }

  bool get _isCurrentMonth => _monthStart.compareTo('${_today.substring(0, 8)}01') >= 0;

  void _move(int dir) {
    setState(() {
      _monthStart = addMonths(_monthStart, dir);
      _loaded = false;
    });
    _load();
  }

  void _open(String date) {
    _store.selectDate(date);
    if (_store.canWrite) {
      openEntryEditor(context, date);
    } else {
      _store.goToTab(0);
    }
  }

  @override
  Widget build(BuildContext context) {
    final goals = _store.goals;
    final byDate = {for (final e in _entries) e.date: e};
    final last = _monthEnd.compareTo(_today) < 0 ? _monthEnd : _today;
    final days = <String>[];
    for (var d = last; d.compareTo(_monthStart) >= 0; d = addDays(d, -1)) {
      days.add(d);
    }
    final avg = _entries.isEmpty ? null : _entries.fold<double>(0, (s, e) => s + e.caloriesEaten) / _entries.length;

    return PageScroll(
      onRefresh: _load,
      topExtra: _store.isOther ? 56 : 0,
      children: [
        PageTitle(tr('Journal')),
        Padding(
          padding: const EdgeInsets.fromLTRB(0, 10, 0, 14),
          child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            IconBtn('‹', onTap: () => _move(-1), label: tr('Mois précédent')),
            Text(formatMonth(_monthStart), style: const TextStyle(fontWeight: FontWeight.w600)),
            IconBtn('›', onTap: _isCurrentMonth ? null : () => _move(1), label: tr('Mois suivant')),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Expanded(
                child: AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Eyebrow(tr('Jours saisis')),
                    Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
                      CountUp(value: _entries.length.toDouble(), style: T.valueLg),
                      Text(' / ${days.length}', style: T.unit.copyWith(fontSize: 14)),
                    ]),
                  ]),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Eyebrow(tr('Moyenne')),
                    avg == null ? Text('–', style: T.valueLg) : CountUnit(value: avg, unit: 'kcal'),
                  ]),
                ),
              ),
            ]),
          ),
        ),
        if (!_loaded && _entries.isEmpty)
          const Skeleton(height: 220)
        else
          Stagger(children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(radius),
              child: Container(
                color: C.surface,
                child: Column(children: [
                  for (var i = 0; i < days.length; i++) ...[
                    if (i > 0) Container(height: 0.5, margin: const EdgeInsets.only(left: 16), color: C.separator),
                    _row(days[i], byDate[days[i]], goals),
                  ],
                ]),
              ),
            ),
          ]),
      ],
    );
  }

  Widget _row(String date, DailyEntry? e, Goals? goals) {
    final over = e != null && goals != null && e.caloriesEaten > goals.dailyCaloriesMax;
    return ListRow(
      onTap: () => _open(date),
      child: Row(children: [
        ActivityRings(data: dayRings(e, goals), size: 40, thickness: 0.14),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(formatLongDay(date), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
            const SizedBox(height: 2),
            if (e == null)
              Text(tr('Aucune saisie'), style: T.small)
            else
              Text.rich(
                TextSpan(children: [
                  TextSpan(text: n0(e.caloriesEaten), style: const TextStyle(color: C.text)),
                  if (over) const TextSpan(text: ' !', style: TextStyle(color: C.bad)),
                  TextSpan(text: ' kcal · ${n0(e.caloriesBurned)} ${tr('actives')} · ${n0(e.proteinG)} ${tr('g prot.')}${e.steps != null ? ' · ${n0(e.steps)} ${tr('pas')}' : ''}'),
                ]),
                style: T.small,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
          ]),
        ),
        const Text('›', style: TextStyle(fontSize: 22, color: C.text3)),
      ]),
    );
  }
}
