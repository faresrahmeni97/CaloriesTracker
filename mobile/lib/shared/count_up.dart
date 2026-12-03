import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../core/util/dates.dart';
import 'ui.dart';

/// Valeur animée suivie de son unité en petites capitales : `1 850 KCAL`.
class CountUnit extends StatelessWidget {
  const CountUnit({super.key, required this.value, this.unit = '', this.decimals = 0, this.signed = false, this.style = T.valueLg, this.suffix});

  final double? value;
  final String unit;
  final int decimals;
  final bool signed;
  final TextStyle style;

  /// Texte collé à la valeur, avant l'unité (« /2 000 »).
  final String? suffix;

  @override
  Widget build(BuildContext context) {
    final small = T.unit.copyWith(fontSize: (style.fontSize ?? 26) * 0.55);
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        CountUp(value: value, decimals: decimals, signed: signed, style: style),
        if (suffix != null) Text(suffix!, style: style),
        if (unit.isNotEmpty) Text(' ${unit.toUpperCase()}', style: small),
      ],
    );
  }
}

/// Nombre qui s'anime jusqu'à sa valeur (ease-out quartique), formaté en fr-FR.
class CountUp extends StatefulWidget {
  const CountUp({super.key, required this.value, this.decimals = 0, this.duration = const Duration(milliseconds: 900), this.signed = false, this.style});

  final double? value;
  final int decimals;
  final Duration duration;
  final bool signed;
  final TextStyle? style;

  @override
  State<CountUp> createState() => _CountUpState();
}

class _CountUpState extends State<CountUp> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration);
  double _from = 0;
  double _to = 0;
  double _current = 0;

  @override
  void initState() {
    super.initState();
    _to = widget.value ?? 0;
    _c.addListener(() => _current = _from + (_to - _from) * Curves.easeOutQuart.transform(_c.value));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && widget.value != null) _c.forward(from: 0);
    });
  }

  @override
  void didUpdateWidget(CountUp old) {
    super.didUpdateWidget(old);
    if (widget.value != old.value && widget.value != null) {
      _from = _current;
      _to = widget.value!;
      _c.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final style = widget.style ?? DefaultTextStyle.of(context).style;
    if (widget.value == null || widget.value!.isNaN) return Text('–', style: style);
    if (reduceMotion(context)) {
      return Text(formatCount(widget.value!, decimals: widget.decimals, signed: widget.signed), style: style);
    }
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) => Text(formatCount(_current, decimals: widget.decimals, signed: widget.signed), style: style),
    );
  }
}
