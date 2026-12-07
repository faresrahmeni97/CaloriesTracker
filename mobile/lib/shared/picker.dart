import 'package:flutter/cupertino.dart' show CupertinoActionSheet, CupertinoActionSheetAction, showCupertinoModalPopup;
import 'package:flutter/material.dart';

import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import 'ui.dart';

/// Choix dans une feuille d'actions iOS (sur iPhone comme sur Samsung).
Future<T?> pickOne<T>(BuildContext context, {required String title, required List<(T, String)> options}) {
  return showCupertinoModalPopup<T>(
    context: context,
    builder: (ctx) => CupertinoActionSheet(
      title: Text(title),
      actions: [for (final o in options) CupertinoActionSheetAction(onPressed: () => Navigator.of(ctx).pop(o.$1), child: Text(o.$2))],
      cancelButton: CupertinoActionSheetAction(onPressed: () => Navigator.of(ctx).pop(), child: Text(tr('Annuler'))),
    ),
  );
}

/// Champ de sélection : même aspect qu'un champ de saisie, avec un chevron.
class PickerField<T> extends StatelessWidget {
  const PickerField({super.key, required this.label, required this.value, required this.options, required this.onChanged, this.compact = false, this.enabled = true});

  final String label;
  final T value;
  final List<(T, String)> options;
  final ValueChanged<T> onChanged;
  final bool compact;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final current = options.firstWhere((o) => o.$1 == value, orElse: () => options.first).$2;
    final box = Pressable(
      onTap: enabled
          ? () async {
              final v = await pickOne<T>(context, title: label, options: options);
              if (v != null) onChanged(v);
            }
          : null,
      scale: 0.98,
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: compact ? 10 : 14, vertical: compact ? 8 : 13),
        decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          Expanded(child: Text(current, style: TextStyle(fontSize: compact ? 15 : 17), maxLines: 1, overflow: TextOverflow.ellipsis)),
          const Text('⌄', style: TextStyle(fontSize: 18, color: C.text2, height: 0.9)),
        ]),
      ),
    );
    if (compact) return Padding(padding: const EdgeInsets.only(top: 8), child: box);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 6), child: Text(label.toUpperCase(), style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3))),
        box,
      ]),
    );
  }
}
