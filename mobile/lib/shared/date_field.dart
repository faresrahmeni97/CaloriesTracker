import 'package:flutter/cupertino.dart' show CupertinoDatePicker, CupertinoDatePickerMode, CupertinoTheme, CupertinoThemeData, showCupertinoModalPopup;
import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../core/util/dates.dart';
import 'ui.dart';

/// Champ date : la molette iOS, dans une feuille en bas, sur iPhone comme sur Samsung.
class DateField extends StatelessWidget {
  const DateField({super.key, required this.label, required this.value, required this.onChanged});

  final String label;
  final String value;
  final ValueChanged<String> onChanged;

  Future<void> _pick(BuildContext context) async {
    var picked = fromIso(value);
    await showCupertinoModalPopup<void>(
      context: context,
      builder: (ctx) => Container(
        height: 300 + MediaQuery.paddingOf(ctx).bottom,
        padding: EdgeInsets.only(bottom: MediaQuery.paddingOf(ctx).bottom),
        decoration: const BoxDecoration(color: C.surface, borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Align(
                alignment: Alignment.centerRight,
                child: AppButton('OK', style: BtnStyle.ghost, onPressed: () => Navigator.of(ctx).pop()),
              ),
            ),
            Expanded(
              child: CupertinoTheme(
                data: const CupertinoThemeData(brightness: Brightness.dark),
                child: CupertinoDatePicker(
                  mode: CupertinoDatePickerMode.date,
                  initialDateTime: picked,
                  minimumYear: 2015,
                  maximumDate: DateTime.now().add(const Duration(days: 365)),
                  onDateTimeChanged: (d) => picked = d,
                ),
              ),
            ),
          ],
        ),
      ),
    );
    onChanged(toIso(picked));
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 0, 4, 6),
            child: Text(label.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3)),
          ),
          Pressable(
            onTap: () => _pick(context),
            scale: 0.98,
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
              decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(12)),
              child: Text(formatDayFull(value), style: const TextStyle(fontSize: 17)),
            ),
          ),
        ],
      ),
    );
  }
}
