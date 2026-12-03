import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'ui.dart';

/// Entrée « goutte » : la surface se forme comme une goutte qui se pose
/// (écrasée et floue, elle gonfle un peu trop, puis retrouve sa taille).
class GlassDrop extends StatefulWidget {
  const GlassDrop({super.key, required this.child, this.duration = const Duration(milliseconds: 800), this.delay = Duration.zero, this.alignment = Alignment.bottomCenter});

  final Widget child;
  final Duration duration;
  final Duration delay;
  final Alignment alignment;

  @override
  State<GlassDrop> createState() => _GlassDropState();
}

class _GlassDropState extends State<GlassDrop> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration);

  static final _sx = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 0.82, end: 1.04).chain(CurveTween(curve: Curves.easeOut)), weight: 55),
    TweenSequenceItem(tween: Tween(begin: 1.04, end: 0.99).chain(CurveTween(curve: Curves.easeInOut)), weight: 25),
    TweenSequenceItem(tween: Tween(begin: 0.99, end: 1.0).chain(CurveTween(curve: Curves.easeOut)), weight: 20),
  ]);
  static final _sy = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 0.6, end: 1.08).chain(CurveTween(curve: Curves.easeOut)), weight: 55),
    TweenSequenceItem(tween: Tween(begin: 1.08, end: 0.97).chain(CurveTween(curve: Curves.easeInOut)), weight: 25),
    TweenSequenceItem(tween: Tween(begin: 0.97, end: 1.0).chain(CurveTween(curve: Curves.easeOut)), weight: 20),
  ]);

  @override
  void initState() {
    super.initState();
    if (widget.delay == Duration.zero) {
      _c.forward();
    } else {
      Future.delayed(widget.delay, () {
        if (mounted) _c.forward();
      });
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return widget.child;
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = _c.value;
        final blur = t < 0.55 ? 6 * (1 - t / 0.55) : 0.0;
        Widget w = Transform(
          alignment: widget.alignment,
          transform: Matrix4.diagonal3Values(_sx.transform(t), _sy.transform(t), 1),
          child: child,
        );
        if (blur > 0.1) w = ImageFiltered(imageFilter: ui.ImageFilter.blur(sigmaX: blur, sigmaY: blur), child: w);
        return Opacity(opacity: (t / 0.3).clamp(0.0, 1.0), child: w);
      },
    );
  }
}
