import 'package:flutter/material.dart';

import '../core/api/models.dart';
import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import '../core/util/dates.dart';
import 'flame.dart';
import 'ui.dart';

/// Apparence d'un record : couleur et pictogramme.
const _recordStyle = <String, (Color, String)>{
  'max-burn': (C.burned, 'flame'),
  'best-week-burn': (C.burned, 'flame'),
  'max-steps': (C.steps, 'steps'),
  'best-week-steps': (C.steps, 'steps'),
  'longest-steps-streak': (C.steps, 'calendar'),
  'longest-streak': (Color(0xFF64D2FF), 'calendar'),
  'longest-perfect': (C.proteinEnd, 'rings'),
  'lowest-weight': (Color(0xFFC58CFF), 'scale'),
  'best-deficit': (C.caloriesEnd, 'down'),
};

const _recordSvg = {
  'calendar': '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  'rings': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/>',
  'scale': '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z"/>',
  'down': '<path d="M12 4v15M6 13l6 6 6-6"/>',
};

/// Carte d'un record personnel (Trophées, Tendances). fresh : record établi sur la période affichée.
class RecordCard extends StatelessWidget {
  const RecordCard(this.r, {super.key, this.fresh = false});
  final PersonalRecord r;
  final bool fresh;

  @override
  Widget build(BuildContext context) {
    final style = _recordStyle[r.id] ?? (C.text2, 'rings');
    final color = style.$1;
    final empty = r.value == null;
    final icon = switch (style.$2) {
      'flame' => Flame(intensity: empty ? 0 : 2.2, size: 26),
      'steps' => Svg(stepsSvg, size: 26, color: color),
      final k => Svg(_recordSvg[k] ?? _recordSvg['rings']!, size: 26, color: color),
    };
    return Opacity(
      opacity: empty ? 0.85 : 1,
      child: AppCard(
        decoration: fresh
            ? BoxDecoration(
                color: C.surface,
                borderRadius: BorderRadius.circular(radius),
                border: Border.all(color: color.withValues(alpha: 0.55), width: 1.5),
              )
            : null,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.end, children: [
          SizedBox(
            height: 34,
            child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              icon,
              const Spacer(),
              if (fresh)
                Align(
                  alignment: Alignment.topRight,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: color.withValues(alpha: 0.18), borderRadius: BorderRadius.circular(999)),
                    child: Text(tr('Cette période'), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color)),
                  ),
                ),
            ]),
          ),
          const SizedBox(height: 4),
          Opacity(opacity: empty ? 0.6 : 1, child: Text(r.title.toUpperCase(), style: T.eyebrow, maxLines: 2, overflow: TextOverflow.ellipsis)),
          if (!empty) ...[
            ValueUnit(r.unit == 'kg' ? n1(r.value) : n0(r.value), r.unit, style: T.valueLg.copyWith(fontSize: 28)),
            Text(r.date == null ? '' : (r.id.startsWith('best-week') ? tr('Semaine du {date}', {'date': formatShortDay(r.date!)}) : formatShortDay(r.date!)), style: T.small),
          ] else ...[
            Text('–', style: T.valueLg.copyWith(fontSize: 28, color: C.text3)),
            Text(tr('Pas encore de record'), style: T.small),
          ],
        ]),
      ),
    );
  }
}
