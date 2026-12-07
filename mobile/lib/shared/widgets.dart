import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import '../core/util/meal_parser.dart';
import 'ui.dart';

/// Contrôle segmenté iOS avec pastille qui glisse.
class Segmented<T> extends StatelessWidget {
  const Segmented({super.key, required this.options, required this.value, required this.onChanged});

  final List<(T, String)> options;
  final T value;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final index = math.max(0, options.indexWhere((o) => o.$1 == value));
    final n = options.length;
    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(color: const Color(0x3D767680), borderRadius: BorderRadius.circular(9)),
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth / n;
        return Stack(
          children: [
            AnimatedPositioned(
              duration: const Duration(milliseconds: 350),
              curve: Ease.spring,
              left: w * index,
              top: 0,
              bottom: 0,
              width: w,
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF636366),
                  borderRadius: BorderRadius.circular(7),
                  boxShadow: const [BoxShadow(color: Color(0x1F000000), blurRadius: 8, offset: Offset(0, 3))],
                ),
              ),
            ),
            Row(children: [
              for (final o in options)
                Expanded(
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () {
                      if (o.$1 != value) HapticFeedback.selectionClick();
                      onChanged(o.$1);
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 4),
                      child: AnimatedDefaultTextStyle(
                        duration: const Duration(milliseconds: 200),
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 13, fontWeight: o.$1 == value ? FontWeight.w600 : FontWeight.w500, color: C.text),
                        child: Text(o.$2, textAlign: TextAlign.center),
                      ),
                    ),
                  ),
                ),
            ]),
          ],
        );
      }),
    );
  }
}

/// Feuille modale iOS en Liquid Glass (variante dense, lisible pour du texte) : flotte au-dessus du bas
/// de l'écran, se pose avec un léger écrasement liquide, fond assombri, fermeture en touchant dehors.
Future<T?> showGlassSheet<T>(
  BuildContext context, {
  required String title,
  required Widget Function(BuildContext context) builder,
  Widget? action,
  String? cancelLabel,
}) {
  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: true,
    barrierLabel: title,
    barrierColor: Colors.black.withValues(alpha: 0.55),
    transitionDuration: const Duration(milliseconds: 620),
    pageBuilder: (context, _, __) => _SheetBody(title: title, cancelLabel: cancelLabel ?? tr('Annuler'), action: action, builder: builder),
    transitionBuilder: (context, anim, sec, child) {
      // Monte, dépasse un peu en s'élargissant, puis se pose : la surface semble liquide.
      final v = anim.status == AnimationStatus.reverse
          ? Curves.easeInCubic.transform(anim.value)
          : const Cubic(0.32, 1.12, 0.4, 1).transform(anim.value);
      final h = MediaQuery.sizeOf(context).height;
      return FadeTransition(
        opacity: CurvedAnimation(parent: anim, curve: const Interval(0, 0.5)),
        child: Transform(
          alignment: Alignment.bottomCenter,
          transform: Matrix4.identity()
            ..translateByDouble(0, (1 - v) * h * 0.9, 0, 1)
            ..scaleByDouble(0.92 + 0.08 * v, 1, 1, 1),
          child: child,
        ),
      );
    },
  );
}

class _SheetBody extends StatelessWidget {
  const _SheetBody({required this.title, required this.cancelLabel, required this.action, required this.builder});

  final String title, cancelLabel;
  final Widget? action;
  final Widget Function(BuildContext) builder;

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final kb = mq.viewInsets.bottom;
    return Align(
      alignment: Alignment.bottomCenter,
      child: AnimatedPadding(
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
        padding: EdgeInsets.only(left: 8, right: 8, bottom: math.max(kb, mq.padding.bottom) + 8),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: 720, maxHeight: (mq.size.height - kb) * 0.94 - mq.padding.top),
          child: Material(
            type: MaterialType.transparency,
            child: Glass(
              radius: 30,
              strong: true,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 36,
                    height: 5,
                    margin: const EdgeInsets.only(top: 6),
                    decoration: BoxDecoration(color: C.text3, borderRadius: BorderRadius.circular(3)),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child: AppButton(cancelLabel, style: BtnStyle.ghost, onPressed: () => Navigator.of(context).pop()),
                          ),
                        ),
                        Flexible(flex: 3, child: Text(title, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600))),
                        Expanded(child: Align(alignment: Alignment.centerRight, child: action ?? const SizedBox.shrink())),
                      ],
                    ),
                  ),
                  Flexible(
                    child: SingleChildScrollView(
                      physics: const BouncingScrollPhysics(),
                      padding: EdgeInsets.fromLTRB(16, 8, 16, 24),
                      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                      child: builder(context),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Rendu lisible de la description (tableau markdown de Claude ou texte libre).
class MealTable extends StatelessWidget {
  const MealTable({super.key, required this.text});

  final String? text;

  @override
  Widget build(BuildContext context) {
    final blocks = parseDescription(text);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final b in blocks)
          switch (b) {
            MealTableBlock() => _table(b),
            MealTextBlock() => Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(b.text, style: const TextStyle(fontSize: 14, color: C.text2, height: 1.45)),
              ),
          },
      ],
    );
  }

  Widget _table(MealTableBlock b) {
    final cols = b.columns.isNotEmpty ? b.columns.length : (b.rows.isEmpty ? 1 : b.rows.map((r) => r.cells.length).reduce(math.max));
    TableRow row(List<String> cells, TextStyle style, {double top = 6, bool border = false}) => TableRow(
          decoration: border ? const BoxDecoration(border: Border(top: BorderSide(color: C.separator, width: 0.5))) : null,
          children: [
            for (var i = 0; i < cols; i++)
              Padding(
                padding: EdgeInsets.fromLTRB(6, top, 6, 6),
                child: Text(
                  i < cells.length ? cells[i] : '',
                  textAlign: i == 0 ? TextAlign.left : TextAlign.right,
                  softWrap: i == 0,
                  style: style,
                ),
              ),
          ],
        );

    const base = TextStyle(fontSize: 14, color: C.text);
    final rows = <TableRow>[
      if (b.columns.isNotEmpty) row(b.columns, const TextStyle(fontSize: 12, color: C.text2, fontWeight: FontWeight.w500), top: 0),
      for (final r in b.rows)
        switch (r.kind) {
          MealRowKind.section => row([r.cells.first], const TextStyle(fontSize: 13, color: C.text2), top: 14),
          MealRowKind.subtotal => row(r.cells, base.copyWith(fontWeight: FontWeight.w700), border: true),
          MealRowKind.total => row(r.cells, base.copyWith(fontWeight: FontWeight.w700), top: 10, border: true),
          _ => row(r.cells, base),
        },
    ];
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minWidth: 300),
        child: Table(
          defaultColumnWidth: const IntrinsicColumnWidth(),
          children: rows,
        ),
      ),
    );
  }
}
