import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/theme.dart';

bool reduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

String _hexOf(Color c) => '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';

/// Pictogramme SVG tracé (24×24 par défaut), recoloré à la volée.
class Svg extends StatelessWidget {
  const Svg(this.body, {super.key, this.size = 22, this.color = C.text, this.stroke = 2, this.fill, this.viewBox = 24});

  /// Contenu interne du <svg>.
  final String body;
  final double size;
  final Color color;
  final double stroke;

  /// Couleur de remplissage (pour les formes pleines) ; null = tracé seul.
  final Color? fill;
  final double viewBox;

  @override
  Widget build(BuildContext context) {
    final f = fill == null ? 'none' : _hexOf(fill!);
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 $viewBox $viewBox" fill="$f" stroke="${_hexOf(color)}" '
      'stroke-width="$stroke" stroke-linecap="round" stroke-linejoin="round">$body</svg>',
      width: size,
      height: size,
    );
  }
}

/// Pictogramme des pas (deux empreintes), partagé par plusieurs écrans.
const stepsSvg =
    '<ellipse cx="8" cy="7.5" rx="2.8" ry="4"/><ellipse cx="8" cy="14.6" rx="2.2" ry="1.8"/>'
    '<ellipse cx="16" cy="10.5" rx="2.8" ry="4"/><ellipse cx="16" cy="17.6" rx="2.2" ry="1.8"/>';

/// Entrée « rise » du web : monte de 14 px en s'agrandissant, avec le ressort.
class Rise extends StatefulWidget {
  const Rise({super.key, required this.child, this.delay = Duration.zero, this.duration = const Duration(milliseconds: 600), this.dy = 14});

  final Widget child;
  final Duration delay;
  final Duration duration;
  final double dy;

  @override
  State<Rise> createState() => _RiseState();
}

class _RiseState extends State<Rise> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration);
  Timer? _t;

  @override
  void initState() {
    super.initState();
    if (widget.delay == Duration.zero) {
      _c.forward();
    } else {
      _t = Timer(widget.delay, () {
        if (mounted) _c.forward();
      });
    }
  }

  @override
  void dispose() {
    _t?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return widget.child;
    final curved = CurvedAnimation(parent: _c, curve: Ease.spring);
    return AnimatedBuilder(
      animation: curved,
      child: widget.child,
      builder: (context, child) {
        final v = curved.value;
        return Opacity(
          opacity: v.clamp(0.0, 1.0),
          child: Transform.translate(
            offset: Offset(0, (1 - v) * widget.dy),
            child: Transform.scale(scale: 0.985 + 0.015 * v, child: child),
          ),
        );
      },
    );
  }
}

/// Enfants qui entrent en cascade (45 ms d'écart), comme `.stagger`.
class Stagger extends StatelessWidget {
  const Stagger({super.key, required this.children, this.gap = 0, this.step = 45});

  final List<Widget> children;
  final double gap;
  final int step;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0 && gap > 0) SizedBox(height: gap),
          Rise(delay: Duration(milliseconds: math.min(i, 11) * step), child: children[i]),
        ],
      ],
    );
  }
}

/// Réaction au toucher : se tasse à 97 % avec le ressort.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.onTap, this.scale = 0.97, this.onLongPress, this.haptic = false});

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double scale;
  final bool haptic;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onTap != null || widget.onLongPress != null;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: enabled ? (_) => setState(() => _down = true) : null,
      onTapUp: enabled ? (_) => setState(() => _down = false) : null,
      onTapCancel: enabled ? () => setState(() => _down = false) : null,
      onTap: widget.onTap == null
          ? null
          : () {
              if (widget.haptic) HapticFeedback.selectionClick();
              widget.onTap!();
            },
      onLongPress: widget.onLongPress,
      child: AnimatedScale(
        scale: _down ? widget.scale : 1,
        duration: Duration(milliseconds: _down ? 120 : 380),
        curve: _down ? Curves.easeOut : Ease.spring,
        child: widget.child,
      ),
    );
  }
}

/// `.card` : surface opaque, rayon 14.
class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.color = C.surface, this.clip = false, this.decoration});

  final Widget child;
  final EdgeInsets padding;
  final Color color;
  final bool clip;
  final BoxDecoration? decoration;

  @override
  Widget build(BuildContext context) {
    final box = Container(
      padding: padding,
      decoration: decoration ?? BoxDecoration(color: color, borderRadius: BorderRadius.circular(radius)),
      child: child,
    );
    return clip ? ClipRRect(borderRadius: BorderRadius.circular(radius), child: box) : box;
  }
}

/// Liquid Glass : flou, voile translucide, liseré lumineux en haut.
class Glass extends StatelessWidget {
  const Glass({super.key, required this.child, this.radius = 32, this.strong = false, this.padding, this.shadow = true});

  final Widget child;
  final double radius;
  final bool strong;
  final EdgeInsets? padding;
  final bool shadow;

  @override
  Widget build(BuildContext context) {
    final r = BorderRadius.circular(radius);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: r,
        boxShadow: shadow
            ? [BoxShadow(color: Colors.black.withValues(alpha: strong ? 0.55 : 0.45), blurRadius: 32, offset: const Offset(0, 12))]
            : null,
      ),
      child: ClipRRect(
        borderRadius: r,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: strong ? 24 : 18, sigmaY: strong ? 24 : 18),
          child: CustomPaint(
            foregroundPainter: _GlassEdge(radius),
            child: Container(
              padding: padding,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: strong
                      ? [Colors.white.withValues(alpha: 0.07), Colors.white.withValues(alpha: 0)]
                      : [Colors.white.withValues(alpha: 0.09), Colors.white.withValues(alpha: 0.015)],
                  stops: [0, strong ? 0.4 : 0.55],
                ),
                color: strong ? C.glassFillStrong : const Color(0x8028282E),
              ),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}

class _GlassEdge extends CustomPainter {
  _GlassEdge(this.radius);
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = (Offset.zero & size).deflate(0.5);
    final rr = RRect.fromRectAndRadius(rect, Radius.circular(radius));
    // Liseré : plus lumineux en haut, presque éteint en bas, comme la lumière sur le bord d'un verre.
    final edge = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Colors.white.withValues(alpha: 0.38), Colors.white.withValues(alpha: 0.10), Colors.white.withValues(alpha: 0.07)],
        stops: const [0, 0.35, 1],
      ).createShader(rect);
    canvas.drawRRect(rr, edge);
  }

  @override
  bool shouldRepaint(_GlassEdge old) => old.radius != radius;
}

enum BtnStyle { primary, secondary, danger, ghost }

class AppButton extends StatelessWidget {
  const AppButton(this.label, {super.key, this.onPressed, this.style = BtnStyle.primary, this.full = true, this.loading = false});

  final String label;
  final VoidCallback? onPressed;
  final BtnStyle style;
  final bool full;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    final (bg, fg) = switch (style) {
      BtnStyle.primary => (C.accent, Colors.white),
      BtnStyle.secondary => (C.surface2, C.text),
      BtnStyle.danger => (Colors.transparent, C.bad),
      BtnStyle.ghost => (Colors.transparent, C.accent),
    };
    final ghost = style == BtnStyle.ghost;
    final child = Container(
      width: full && !ghost ? double.infinity : null,
      padding: ghost ? const EdgeInsets.symmetric(horizontal: 4, vertical: 8) : const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      alignment: ghost ? null : Alignment.center,
      child: Text(
        loading ? '…' : label,
        textAlign: TextAlign.center,
        style: TextStyle(fontSize: 17, fontWeight: ghost ? FontWeight.w400 : FontWeight.w600, color: fg),
      ),
    );
    return AnimatedOpacity(
      opacity: enabled ? 1 : 0.45,
      duration: const Duration(milliseconds: 200),
      child: Pressable(onTap: enabled ? onPressed : null, scale: 0.97, child: child),
    );
  }
}

/// Pastille ronde de navigation (‹ ›).
class IconBtn extends StatelessWidget {
  const IconBtn(this.glyph, {super.key, this.onTap, this.label});

  final String glyph;
  final VoidCallback? onTap;
  final String? label;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: AnimatedOpacity(
        opacity: onTap == null ? 0.35 : 1,
        duration: const Duration(milliseconds: 200),
        child: Pressable(
          onTap: onTap == null
              ? null
              : () {
                  HapticFeedback.selectionClick();
                  onTap!();
                },
          scale: 0.9,
          child: Container(
            width: 34,
            height: 34,
            decoration: const BoxDecoration(color: C.surface2, shape: BoxShape.circle),
            alignment: Alignment.center,
            child: Text(glyph, style: const TextStyle(fontSize: 22, height: 1.1, color: C.text)),
          ),
        ),
      ),
    );
  }
}

class Swatch extends StatelessWidget {
  const Swatch(this.color, {super.key});
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: 10,
        height: 10,
        margin: const EdgeInsets.only(right: 6),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3)),
      );
}

/// `.eyebrow` précédé d'une pastille de couleur.
class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.swatch, this.style, this.upper = true});

  final String text;
  final Color? swatch;
  final TextStyle? style;
  final bool upper;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (swatch != null)
          Container(
            width: 10,
            height: 10,
            margin: const EdgeInsets.only(right: 6, top: 1),
            decoration: BoxDecoration(color: swatch, borderRadius: BorderRadius.circular(3)),
          ),
        Flexible(
          child: Text(upper ? text.toUpperCase() : text, style: style ?? T.eyebrow, overflow: TextOverflow.ellipsis, maxLines: 1),
        ),
      ],
    );
  }
}

/// Valeur + unité : `1 850 KCAL`.
class ValueUnit extends StatelessWidget {
  const ValueUnit(this.value, this.unit, {super.key, this.style = T.valueLg});

  final String value;
  final String unit;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    return Text.rich(
      TextSpan(children: [
        TextSpan(text: value),
        if (unit.isNotEmpty)
          TextSpan(
            text: ' ${unit.toUpperCase()}',
            style: T.unit.copyWith(fontSize: (style.fontSize ?? 26) * 0.55),
          ),
      ]),
      style: style,
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.trailing, this.small});

  final String title;
  final Widget? trailing;
  final String? small;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 28, 4, 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Flexible(child: Text(title, style: T.sectionTitle)),
          if (small != null) Text(small!, style: const TextStyle(fontSize: 15, color: C.text2)),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

/// Barre de progression qui se remplit avec le ressort.
class Meter extends StatelessWidget {
  const Meter({super.key, required this.value, required this.color, this.height = 6, this.gradient, this.delay = Duration.zero});

  /// 0 à 1.
  final double value;
  final Color color;
  final double height;
  final Gradient? gradient;
  final Duration delay;

  @override
  Widget build(BuildContext context) {
    final v = value.clamp(0.0, 1.0);
    return Container(
      height: height,
      decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(height / 2)),
      child: LayoutBuilder(
        builder: (context, box) => Align(
          alignment: Alignment.centerLeft,
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: v),
            duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 1000),
            curve: Ease.spring,
            builder: (_, t, __) => Container(
              width: box.maxWidth * t,
              height: height,
              decoration: BoxDecoration(
                color: gradient == null ? color : null,
                gradient: gradient,
                borderRadius: BorderRadius.circular(height / 2),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner(this.message, {super.key, this.ok = false});

  final String message;
  final bool ok;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: ok ? C.ok.withValues(alpha: 0.15) : C.bad.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(message, style: TextStyle(fontSize: 15, color: ok ? C.okSoft : const Color(0xFFFF8A80))),
    );
  }
}

/// Champ iOS : étiquette en capitales, fond gris, anneau bleu au focus, unité à droite.
class Field extends StatelessWidget {
  const Field({
    super.key,
    required this.label,
    required this.controller,
    this.unit,
    this.swatch,
    this.number = false,
    this.decimal = false,
    this.obscure = false,
    this.hint,
    this.maxLines = 1,
    this.keyboard,
    this.autofill,
    this.onChanged,
    this.textInputAction,
    this.onSubmitted,
  });

  final String label;
  final TextEditingController controller;
  final String? unit;
  final Color? swatch;
  final bool number, decimal, obscure;
  final String? hint;
  final int maxLines;
  final TextInputType? keyboard;
  final Iterable<String>? autofill;
  final ValueChanged<String>? onChanged;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 0, 4, 6),
            child: Row(children: [
              if (swatch != null) Swatch(swatch!),
              Flexible(
                child: Text(
                  label.toUpperCase(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3),
                ),
              ),
            ]),
          ),
          Focus(
            child: Builder(builder: (context) {
              final focused = Focus.of(context).hasFocus;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                decoration: BoxDecoration(
                  color: focused ? C.surface3 : C.surface2,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: focused ? C.accent : Colors.transparent),
                ),
                child: TextField(
                  controller: controller,
                  obscureText: obscure,
                  maxLines: obscure ? 1 : maxLines,
                  minLines: maxLines > 1 ? maxLines : 1,
                  onChanged: onChanged,
                  textInputAction: textInputAction,
                  onSubmitted: onSubmitted,
                  autofillHints: autofill,
                  keyboardType: keyboard ??
                      (number
                          ? TextInputType.numberWithOptions(decimal: decimal, signed: false)
                          : (maxLines > 1 ? TextInputType.multiline : TextInputType.text)),
                  style: TextStyle(fontSize: maxLines > 1 ? 15 : 17, height: maxLines > 1 ? 1.45 : 1.25, color: C.text),
                  cursorColor: C.accent,
                  decoration: InputDecoration(
                    isDense: true,
                    border: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                    hintText: hint,
                    hintStyle: const TextStyle(color: C.text3),
                    suffixText: unit,
                    suffixStyle: const TextStyle(fontSize: 15, color: C.text2),
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }
}

/// Liste groupée iOS : lignes séparées par un filet, fond surface.
class ListGroup extends StatelessWidget {
  const ListGroup({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Container(
        color: C.surface,
        child: Column(
          children: [
            for (var i = 0; i < children.length; i++) ...[
              if (i > 0)
                Container(height: 0.5, margin: const EdgeInsets.only(left: 16), color: C.separator),
              children[i],
            ],
          ],
        ),
      ),
    );
  }
}

class ListRow extends StatefulWidget {
  const ListRow({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 12)});

  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;

  @override
  State<ListRow> createState() => _ListRowState();
}

class _ListRowState extends State<ListRow> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: widget.onTap == null ? null : (_) => setState(() => _down = true),
      onTapUp: widget.onTap == null ? null : (_) => setState(() => _down = false),
      onTapCancel: widget.onTap == null ? null : () => setState(() => _down = false),
      onTap: widget.onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        constraints: const BoxConstraints(minHeight: 48),
        padding: widget.padding,
        color: _down ? C.surface2 : C.surface,
        alignment: Alignment.centerLeft,
        child: widget.child,
      ),
    );
  }
}

/// Bloc grisé qui respire pendant le chargement.
class Skeleton extends StatefulWidget {
  const Skeleton({super.key, this.height = 160});
  final double height;

  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) => Opacity(
        opacity: 1 - 0.5 * Curves.easeInOut.transform(_c.value),
        child: Container(
          height: widget.height,
          decoration: BoxDecoration(color: C.surface, borderRadius: BorderRadius.circular(radius)),
        ),
      ),
    );
  }
}

/// Dit quand le contenu est à l'écran (fraction visible ≥ threshold). `once` : ne repasse jamais à faux.
class InView extends StatefulWidget {
  const InView({super.key, required this.builder, this.threshold = 0.15, this.once = true});

  final Widget Function(BuildContext context, bool inView) builder;
  final double threshold;
  final bool once;

  @override
  State<InView> createState() => _InViewState();
}

class _InViewState extends State<InView> {
  bool _visible = false;
  bool _scheduled = false;
  ScrollPosition? _pos;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final p = Scrollable.maybeOf(context)?.position;
    if (p != _pos) {
      _pos?.removeListener(_check);
      _pos = p?..addListener(_check);
    }
  }

  @override
  void dispose() {
    _pos?.removeListener(_check);
    super.dispose();
  }

  void _check() {
    if (!mounted) return;
    final box = context.findRenderObject();
    if (box is! RenderBox || !box.attached || !box.hasSize) return;
    final screenH = View.of(context).physicalSize.height / View.of(context).devicePixelRatio;
    final top = box.localToGlobal(Offset.zero).dy;
    final h = box.size.height;
    if (h <= 0) return;
    final shown = (math.min(top + h, screenH) - math.max(top, 0)) / h;
    final v = shown >= widget.threshold || (shown > 0 && h > screenH && shown * h > screenH * 0.3);
    if (v != _visible && (v || !widget.once)) setState(() => _visible = v);
  }

  @override
  Widget build(BuildContext context) {
    if (!_scheduled) {
      _scheduled = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _scheduled = false;
        _check();
      });
    }
    return widget.builder(context, _visible);
  }
}

/// Défilement iOS partout (rebond), même sur Samsung : c'est le ressenti du web sur iPhone.
class BouncyScroll extends ScrollBehavior {
  const BouncyScroll();

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) =>
      const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics());

  @override
  Widget buildOverscrollIndicator(BuildContext context, Widget child, ScrollableDetails details) => child;

  @override
  Set<PointerDeviceKind> get dragDevices => {PointerDeviceKind.touch, PointerDeviceKind.mouse, PointerDeviceKind.stylus};
}
