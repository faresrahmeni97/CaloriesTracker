import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/i18n/i18n.dart';
import '../core/theme.dart';
import '../core/util/dates.dart';
import 'ui.dart';

/// Graduation « ronde » pour l'axe Y (1, 2, 2.5, 5 × 10^n).
double niceMax(double v) {
  if (v <= 0) return 1;
  final exp = math.pow(10, (math.log(v) / math.ln10).floor()).toDouble();
  for (final m in const [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (v <= m * exp) return m * exp;
  }
  return 10 * exp;
}

void _text(Canvas canvas, String s, Offset at, {double size = 11, Color color = C.text2, FontWeight weight = FontWeight.w400, TextAlign align = TextAlign.left, bool baselineY = true}) {
  final tp = TextPainter(
    text: TextSpan(text: s, style: TextStyle(fontSize: size, color: color, fontWeight: weight, fontFeatures: const [FontFeature.tabularFigures()])),
    textDirection: TextDirection.ltr,
  )..layout();
  final dx = switch (align) { TextAlign.center => -tp.width / 2, TextAlign.right => -tp.width, _ => 0.0 };
  // `at.dy` est la ligne de base du texte, comme en SVG.
  final dy = baselineY ? -tp.computeDistanceToActualBaseline(TextBaseline.alphabetic) : 0.0;
  tp.paint(canvas, at + Offset(dx, dy));
}

void _dashed(Canvas canvas, Offset a, Offset b, Paint paint, {double dash = 4, double gap = 4}) {
  final len = (b - a).distance;
  final dir = (b - a) / len;
  for (double d = 0; d < len; d += dash + gap) {
    canvas.drawLine(a + dir * d, a + dir * math.min(d + dash, len), paint);
  }
}

class BarPoint {
  const BarPoint({required this.key, required this.axisLabel, required this.title, required this.value, required this.hasData});

  final String key;

  /// Libellé d'axe (peut être vide pour alléger l'axe).
  final String axisLabel;

  /// Libellé complet (lecture au toucher, tableau).
  final String title;
  final double value;

  /// false = pas de saisie : aucune barre, « Aucune saisie » au toucher.
  final bool hasData;
}

const _barH = 210.0;
const _barPad = (top: 16.0, right: 44.0, bottom: 26.0, left: 4.0);

/// Histogramme façon Apple Santé : en-tête « MOYENNE » remplacé par la valeur de la barre touchée,
/// barres fines arrondies posées sur la ligne de base, ligne d'objectif pointillée,
/// graduations à droite, vue tableau accessible.
class BarChart extends StatefulWidget {
  const BarChart({
    super.key,
    required this.points,
    required this.color,
    this.unit = '',
    this.decimals = 0,
    this.goal,
    this.goalLabel = '',
    this.valueLabel = '',
    this.summaryLabel = '',
    this.summaryValue,
    this.rangeLabel = '',
  });

  final List<BarPoint> points;
  final Color color;
  final String unit;
  final int decimals;
  final double? goal;
  /// Libellés déjà traduits ; vides = « Objectif », « Valeur », « Moyenne » dans la langue courante.
  final String goalLabel, valueLabel, summaryLabel, rangeLabel;
  final double? summaryValue;

  @override
  State<BarChart> createState() => _BarChartState();
}

class _BarChartState extends State<BarChart> with SingleTickerProviderStateMixin {
  String get _goalLabel => widget.goalLabel.isEmpty ? tr('Objectif') : widget.goalLabel;
  String get _valueLabel => widget.valueLabel.isEmpty ? tr('Valeur') : widget.valueLabel;
  String get _summaryLabel => widget.summaryLabel.isEmpty ? tr('Moyenne') : widget.summaryLabel;

  late final AnimationController _grow = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));
  int? _hover;
  bool _table = false;
  double _width = 340;

  @override
  void initState() {
    super.initState();
    _grow.forward();
  }

  @override
  void didUpdateWidget(BarChart old) {
    super.didUpdateWidget(old);
    final a = old.points.map((p) => p.key).join('|');
    final b = widget.points.map((p) => p.key).join('|');
    if (a != b) _grow.forward(from: 0);
  }

  @override
  void dispose() {
    _grow.dispose();
    super.dispose();
  }

  String _fmt(double v) => widget.decimals > 0 ? n1(v) : n0(v);

  void _at(double dx) {
    final n = widget.points.length;
    if (n == 0) return;
    final plotW = math.max(40.0, _width - _barPad.left - _barPad.right);
    final i = ((dx - _barPad.left) / (plotW / n)).floor();
    final next = i >= 0 && i < n ? i : null;
    if (next != _hover) {
      if (next != null) HapticFeedback.selectionClick();
      setState(() => _hover = next);
    }
  }

  @override
  Widget build(BuildContext context) {
    final pts = widget.points;
    final active = _hover != null && _hover! < pts.length ? pts[_hover!] : null;

    Widget readout;
    if (active != null) {
      readout = _Readout(
        eyebrow: active.hasData ? _valueLabel : tr('Aucune saisie'),
        value: active.hasData ? _fmt(active.value) : null,
        unit: widget.unit,
        range: active.title,
      );
    } else {
      readout = _Readout(
        eyebrow: _summaryLabel,
        value: widget.summaryValue == null ? null : _fmt(widget.summaryValue!),
        unit: widget.unit,
        range: widget.rangeLabel,
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ConstrainedBox(constraints: const BoxConstraints(minHeight: 76), child: readout),
        const SizedBox(height: 6),
        LayoutBuilder(builder: (context, box) {
          _width = box.maxWidth;
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (d) => _at(d.localPosition.dx),
            onTapUp: (_) => setState(() => _hover = null),
            onTapCancel: () => setState(() => _hover = null),
            onHorizontalDragStart: (d) => _at(d.localPosition.dx),
            onHorizontalDragUpdate: (d) => _at(d.localPosition.dx),
            onHorizontalDragEnd: (_) => setState(() => _hover = null),
            onHorizontalDragCancel: () => setState(() => _hover = null),
            child: Semantics(
              label: '$_valueLabel, ${widget.rangeLabel}. $_summaryLabel ${_fmt(widget.summaryValue ?? 0)} ${widget.unit}.',
              child: RepaintBoundary(
                child: AnimatedBuilder(
                  animation: _grow,
                  builder: (_, __) => CustomPaint(
                    size: Size(box.maxWidth, _barH),
                    painter: _BarPainter(
                      points: pts,
                      color: widget.color,
                      goal: widget.goal,
                      goalText: widget.goal == null ? '' : n0(widget.goal),
                      hover: _hover,
                      grow: _grow.value,
                      reduce: reduceMotion(context),
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
        if (widget.goal != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(children: [
              SizedBox(
                width: 16,
                height: 2,
                child: CustomPaint(painter: _DashPainter(C.text.withValues(alpha: 0.7))),
              ),
              const SizedBox(width: 6),
              Text(tr('{label} : {value}', {'label': _goalLabel, 'value': '${_fmt(widget.goal!)} ${widget.unit}'}), style: T.small),
            ]),
          ),
        AppButton(_table ? tr('Masquer les données') : tr('Afficher les données'), style: BtnStyle.ghost, onPressed: () => setState(() => _table = !_table)),
        if (_table)
          DataTableView(
            headers: [tr('Période'), '$_valueLabel (${widget.unit})'],
            rows: [for (final p in pts) [p.title, p.hasData ? _fmt(p.value) : '–']],
          ),
      ],
    );
  }
}

class _DashPainter extends CustomPainter {
  _DashPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    _dashed(canvas, Offset(0, size.height / 2), Offset(size.width, size.height / 2), Paint()..color = color..strokeWidth = 1.5, dash: 3, gap: 2);
  }

  @override
  bool shouldRepaint(_DashPainter old) => old.color != color;
}

class _Readout extends StatelessWidget {
  const _Readout({required this.eyebrow, required this.value, required this.unit, required this.range});

  final String eyebrow, unit, range;
  final String? value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(eyebrow.toUpperCase(), style: T.eyebrow),
        const SizedBox(height: 2),
        if (value == null) const Text('–', style: T.valueXl) else ValueUnit(value!, unit, style: T.valueXl),
        const SizedBox(height: 2),
        Text(range, style: T.muted),
      ],
    );
  }
}

class _BarPainter extends CustomPainter {
  _BarPainter({required this.points, required this.color, required this.goal, required this.goalText, required this.hover, required this.grow, required this.reduce});

  final List<BarPoint> points;
  final Color color;
  final double? goal;
  final String goalText;
  final int? hover;
  final double grow;
  final bool reduce;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final baseline = _barH - _barPad.bottom;
    final plotW = math.max(40.0, w - _barPad.left - _barPad.right);
    final maxV = math.max(0.0, math.max(goal ?? 0, points.fold<double>(0, (m, p) => math.max(m, p.value))));
    final yMax = niceMax(maxV * 1.08);
    double y(double v) => baseline - (v / yMax) * (baseline - _barPad.top);

    final grid = Paint()..color = C.hairline..strokeWidth = 1;
    for (final v in [0.0, yMax / 2, yMax]) {
      canvas.drawLine(Offset(_barPad.left, y(v)), Offset(w - _barPad.right, y(v)), grid);
      _text(canvas, n0(v), Offset(w - _barPad.right + 6, y(v) + 4));
    }

    final n = points.length;
    final band = plotW / math.max(1, n);
    // Barres fines : au plus 60 % de la bande, au moins 2 px de fond entre deux barres.
    final bw = math.max(2.0, math.min(math.min(band * 0.6, band - 2), 26.0));
    final r = math.min(4.0, bw / 2);

    if (hover != null && hover! < n) {
      final cx = _barPad.left + band * hover! + band / 2;
      canvas.drawLine(Offset(cx, _barPad.top), Offset(cx, baseline), Paint()..color = C.text2..strokeWidth = 1);
    }

    for (var i = 0; i < n; i++) {
      final p = points[i];
      final cx = _barPad.left + band * i + band / 2;
      if (p.hasData) {
        // Chaque barre pousse à son tour (12 ms d'écart), avec le ressort.
        final start = (i * 12) / 1100.0;
        final prog = reduce ? 1.0 : Ease.spring.transform(((grow - start) / (700 / 1100)).clamp(0.0, 1.0));
        final full = baseline - y(p.value);
        final h = (baseline - y(p.value)).clamp(0.0, double.infinity) * prog;
        if (full > 0 && h > 0) {
          final top = baseline - h;
          final rr = math.min(r, h);
          final x = cx - bw / 2;
          // Coins arrondis uniquement en haut ; base carrée posée sur l'axe.
          final path = Path()
            ..moveTo(x, baseline)
            ..lineTo(x, top + rr)
            ..quadraticBezierTo(x, top, x + rr, top)
            ..lineTo(x + bw - rr, top)
            ..quadraticBezierTo(x + bw, top, x + bw, top + rr)
            ..lineTo(x + bw, baseline)
            ..close();
          final dim = hover != null && hover != i;
          canvas.drawPath(path, Paint()..color = color.withValues(alpha: dim ? 0.35 : 1));
        }
      }
      if (p.axisLabel.isNotEmpty) {
        _text(canvas, p.axisLabel, Offset(cx, _barH - 6), align: TextAlign.center);
      }
    }

    final g = goal;
    if (g != null && g > 0) {
      final gy = y(g);
      _dashed(canvas, Offset(_barPad.left, gy), Offset(w - _barPad.right, gy), Paint()..color = C.text.withValues(alpha: 0.7)..strokeWidth = 1.5);
      _text(canvas, goalText, Offset(w - _barPad.right + 6, gy + 4), color: C.text, weight: FontWeight.w600);
    }
    canvas.drawLine(Offset(_barPad.left, baseline), Offset(w - _barPad.right, baseline), Paint()..color = C.separator..strokeWidth = 1);
  }

  @override
  bool shouldRepaint(_BarPainter old) => true;
}

class LinePoint {
  const LinePoint({required this.key, required this.axisLabel, required this.title, this.value});
  final String key, axisLabel, title;
  final double? value;
}

const _lineH = 180.0;
const _linePad = (top: 14.0, right: 44.0, bottom: 26.0, left: 8.0);

/// Courbe de poids : trait 2 px qui se dessine, marqueurs avec anneau de fond, réticule + lecture au toucher.
class LineChart extends StatefulWidget {
  const LineChart({super.key, required this.points, this.color = C.weight, this.target, this.unit = 'kg', this.decimals = 1, this.label, this.selected, this.onPick});

  final List<LinePoint> points;

  /// Point entouré (clé) ; [onPick] : un toucher sur la courbe donne la clé du point le plus proche.
  final String? selected;
  final ValueChanged<String>? onPick;
  final Color color;
  final double? target;
  final String unit;
  final int decimals;
  final String? label;

  @override
  State<LineChart> createState() => _LineChartState();
}

class _LineChartState extends State<LineChart> with SingleTickerProviderStateMixin {
  late final AnimationController _draw = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))..forward();
  int? _hover;
  double _width = 340;

  @override
  void didUpdateWidget(LineChart old) {
    super.didUpdateWidget(old);
    if (old.points.map((p) => '${p.key}${p.value}').join() != widget.points.map((p) => '${p.key}${p.value}').join()) {
      _draw.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _draw.dispose();
    super.dispose();
  }

  /// Point saisi le plus proche de la colonne touchée.
  String? _nearestKey() {
    final h = _hover;
    if (h == null) return null;
    LinePoint? best;
    var bestI = 0;
    for (var i = 0; i < widget.points.length; i++) {
      if (widget.points[i].value == null) continue;
      if (best == null || (i - h).abs() < (bestI - h).abs()) {
        best = widget.points[i];
        bestI = i;
      }
    }
    return best?.key;
  }

  void _release({bool pick = false}) {
    final key = pick ? _nearestKey() : null;
    setState(() => _hover = null);
    if (key != null) {
      HapticFeedback.selectionClick();
      widget.onPick?.call(key);
    }
  }

  void _at(double dx) {
    final n = widget.points.length;
    if (n == 0) return;
    final w = _width - _linePad.left - _linePad.right;
    final i = (((dx - _linePad.left) / w) * n).floor();
    final next = i >= 0 && i < n ? i : null;
    if (next != _hover) {
      if (next != null) HapticFeedback.selectionClick();
      setState(() => _hover = next);
    }
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, box) {
      _width = box.maxWidth;
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (d) => _at(d.localPosition.dx),
        onTapUp: (_) => _release(pick: true),
        onTapCancel: _release,
        onHorizontalDragStart: (d) => _at(d.localPosition.dx),
        onHorizontalDragUpdate: (d) => _at(d.localPosition.dx),
        onHorizontalDragEnd: (_) => _release(pick: true),
        onHorizontalDragCancel: _release,
        child: Semantics(
          label: widget.label ?? tr('Évolution du poids'),
          child: RepaintBoundary(
            child: AnimatedBuilder(
              animation: _draw,
              builder: (_, __) => CustomPaint(
                size: Size(box.maxWidth, _lineH),
                painter: _LinePainter(widget.points, widget.color, widget.target, _hover, reduceMotion(context) ? 1 : Ease.spring.transform(_draw.value), widget.unit, widget.decimals, widget.selected),
              ),
            ),
          ),
        ),
      );
    });
  }
}

class _LinePainter extends CustomPainter {
  _LinePainter(this.points, this.color, this.target, this.hover, this.draw, this.unit, this.decimals, [this.selected]);

  final String? selected;

  final List<LinePoint> points;
  final Color color;
  final double? target;
  final int? hover;
  final double draw;
  final String unit;
  final int decimals;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final vals = points.map((p) => p.value).whereType<double>().toList();
    if (target != null) vals.add(target!);
    var minV = 0.0, maxV = 1.0;
    if (vals.isNotEmpty) {
      // Marge d'une unité pour le poids (1 décimale) ; 0,1 pour 2 décimales (masse osseuse) ;
      // proportionnelle à l'écart pour les grandes valeurs entières (métabolisme en kcal).
      final lo = vals.reduce(math.min), hi = vals.reduce(math.max);
      final step = decimals >= 2 ? 0.1 : (decimals == 1 ? 1.0 : math.max(1.0, ((hi - lo) * 0.2).ceilToDouble()));
      double snap(double v) => (v / step).roundToDouble() * step;
      minV = snap(((lo - step) / step).floorToDouble() * step);
      maxV = snap(((hi + step) / step).ceilToDouble() * step);
      if (maxV <= minV) maxV = minV + step;
    }
    double x(int i) => _linePad.left + ((w - _linePad.left - _linePad.right) / math.max(1, points.length)) * (i + 0.5);
    double y(double v) => _linePad.top + (1 - (v - minV) / (maxV - minV)) * (_lineH - _linePad.top - _linePad.bottom);

    final grid = Paint()..color = C.hairline..strokeWidth = 1;
    // Graduations entières, sauf pour les petites valeurs à 2 décimales.
    final tickDigits = decimals >= 2 ? 1 : 0;
    final mid = tickDigits == 0 ? ((minV + maxV) / 2).roundToDouble() : (((minV + maxV) / 2) * 10).roundToDouble() / 10;
    for (final v in [minV, mid, maxV]) {
      canvas.drawLine(Offset(_linePad.left, y(v)), Offset(w - _linePad.right, y(v)), grid);
      _text(canvas, tickDigits == 0 ? '${v.round()}' : v.toStringAsFixed(1), Offset(w - _linePad.right + 6, y(v) + 4));
    }
    if (target != null) {
      _dashed(canvas, Offset(_linePad.left, y(target!)), Offset(w - _linePad.right, y(target!)), Paint()..color = C.text.withValues(alpha: 0.6)..strokeWidth = 1.5);
    }

    final dots = <({int i, Offset p, double v, String title})>[];
    for (var i = 0; i < points.length; i++) {
      final v = points[i].value;
      if (v != null) dots.add((i: i, p: Offset(x(i), y(v)), v: v, title: points[i].title));
    }

    if (dots.isNotEmpty) {
      final path = Path()..moveTo(dots.first.p.dx, dots.first.p.dy);
      for (final d in dots.skip(1)) {
        path.lineTo(d.p.dx, d.p.dy);
      }
      final line = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round
        ..color = color;
      if (draw >= 1) {
        canvas.drawPath(path, line);
      } else {
        for (final m in path.computeMetrics()) {
          canvas.drawPath(m.extractPath(0, m.length * draw), line);
        }
      }
    }

    // Marqueurs : apparaissent quand le trait les atteint.
    final total = dots.length;
    for (var k = 0; k < total; k++) {
      final d = dots[k];
      if (draw < (total <= 1 ? 0 : k / (total - 1))) continue;
      canvas.drawCircle(d.p, 4, Paint()..color = color);
      canvas.drawCircle(d.p, 5, Paint()..style = PaintingStyle.stroke..strokeWidth = 2..color = C.surface);
    }

    // Pesée choisie : anneau autour de son point.
    if (selected != null && draw >= 1) {
      for (final k in points.indexed) {
        final v = k.$2.value;
        if (k.$2.key == selected && v != null) {
          canvas.drawCircle(Offset(x(k.$1), y(v)), 9, Paint()..style = PaintingStyle.stroke..strokeWidth = 2..color = color);
        }
      }
    }

    if (hover != null && dots.isNotEmpty) {
      final dot = dots.reduce((best, d) => (d.i - hover!).abs() < (best.i - hover!).abs() ? d : best);
      canvas.drawLine(Offset(dot.p.dx, _linePad.top), Offset(dot.p.dx, _lineH - _linePad.bottom), Paint()..color = C.text2..strokeWidth = 1);
      canvas.drawCircle(dot.p, 6, Paint()..color = color);
      canvas.drawCircle(dot.p, 7, Paint()..style = PaintingStyle.stroke..strokeWidth = 2..color = C.surface);
      final tipX = math.min(math.max(_linePad.left, dot.p.dx - 56), w - _linePad.right - 112 + 40);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(tipX, -2, 112, 38), const Radius.circular(8)), Paint()..color = C.surface3);
      final shown = decimals == 1 ? n1(dot.v) : numberFormat(decimals == 0 ? '#,##0' : '#,##0.${'0' * decimals}').format(dot.v);
      _text(canvas, '$shown $unit', Offset(tipX + 10, 14), size: 13, color: C.text, weight: FontWeight.w700);
      _text(canvas, dot.title, Offset(tipX + 10, 29));
    }

    for (var i = 0; i < points.length; i++) {
      if (points[i].axisLabel.isNotEmpty) _text(canvas, points[i].axisLabel, Offset(x(i), _lineH - 6), align: TextAlign.center);
    }
  }

  @override
  bool shouldRepaint(_LinePainter old) => true;
}

/// Tableau de données (vue accessible des graphiques).
class DataTableView extends StatelessWidget {
  const DataTableView({super.key, required this.headers, required this.rows});

  final List<String> headers;
  final List<List<String>> rows;

  @override
  Widget build(BuildContext context) {
    Widget cell(String s, int col, {bool head = false}) => Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
            child: Text(s, textAlign: col == 0 ? TextAlign.left : TextAlign.right, style: TextStyle(fontSize: 14, color: head ? C.text2 : C.text, fontWeight: head ? FontWeight.w500 : FontWeight.w400)),
          ),
        );
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(children: [
        for (final r in [headers, ...rows])
          Container(
            decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: C.hairline, width: 0.5))),
            child: Row(children: [for (var c = 0; c < r.length; c++) cell(r[c], c, head: r == headers)]),
          ),
      ]),
    );
  }
}
