import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/i18n/i18n.dart';
import '../core/stores.dart';
import '../core/theme.dart';
import '../core/util/dates.dart';
import 'badge_art.dart';
import 'medal.dart';
import 'ring_variants.dart';
import 'vfx/core.dart' show clamp01;
import 'vfx/vfx.dart';
import 'ui.dart';

/// Plein écran « objectif de pas atteint », dans l'esprit des animations de l'Apple Watch : l'anneau bleu ciel
/// est tracé au cierge magique pendant que le compteur défile, les étincelles retombent en pluie, puis la
/// médaille arrive en tournoyant et se pose avec un reflet. Affiché à la place de RingBurst quand l'objectif de pas est atteint.
class StepsAward extends StatefulWidget {
  const StepsAward({super.key, required this.show, required this.onClose});

  final RingShow show;
  final VoidCallback onClose;

  @override
  State<StepsAward> createState() => _StepsAwardState();
}

/// La médaille commence son entrée (juste après la fermeture de l'anneau) ; les textes arrivent ensuite.
const _medalAt = 1.55;
const _textAt = 2.35;

/// Courbe des étapes de l'entrée de la médaille (la même que l'animation CSS du web).
const _seg = Cubic(0.2, 0.7, 0.2, 1);

class _StepsAwardState extends State<StepsAward> with TickerProviderStateMixin {
  final _stage = GlobalKey();
  bool _started = false;
  bool _still = false;
  int _round = 0;
  double _size = 360;
  final List<Timer> _timers = [];

  late final AnimationController _fade = AnimationController(vsync: this, duration: const Duration(milliseconds: 400))..forward();
  late final AnimationController _medal = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  late final AnimationController _halo = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));

  double get _lead => _round == 0 && !widget.show.replay ? 0.55 : 0.0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _still = reduceMotion(context);
    _size = math.min(MediaQuery.sizeOf(context).width, 440);
    if (_still) {
      _medal.value = 1;
      _halo.value = 1;
    } else {
      _play();
    }
  }

  /// Lance (ou relance) la médaille et sa lueur à leurs repères ; l'anneau, lui, est rejoué par sa clé.
  void _play() {
    for (final t in _timers) {
      t.cancel();
    }
    _timers.clear();
    _medal.value = 0;
    _halo.value = 0;
    Timer at(double s, VoidCallback f) => Timer(Duration(milliseconds: (s * 1000).round()), () {
          if (mounted) f();
        });
    _timers
      ..add(at(_lead + _medalAt, () => _medal.forward(from: 0)))
      ..add(at(_lead + _medalAt + 0.75, () => _halo.forward(from: 0)));
  }

  void _again() {
    if (_still) return;
    setState(() => _round++);
    _play();
  }

  void _haptic() {
    HapticFeedback.heavyImpact();
    Future.delayed(const Duration(milliseconds: 90), HapticFeedback.lightImpact);
  }

  /// Compteur de pas au centre pendant le tracé ; il s'efface quand la médaille arrive.
  void _counter(Canvas canvas, Offset c, double t) {
    final out = clamp01((t - (_medalAt - 0.2)) / 0.25);
    if (out >= 1) return;
    final u = clamp01((t - 0.3) / 0.95);
    final value = (widget.show.steps?.value ?? 0) * (1 - math.pow(1 - u, 3));
    final alpha = math.min(1.0, t / 0.25) * (1 - out);
    canvas
      ..save()
      ..translate(c.dx, c.dy)
      ..scale(1 - 0.25 * out);
    void text(String s, double size, FontWeight w, Color color, double y) {
      final tp = TextPainter(
        text: TextSpan(text: s, style: TextStyle(fontSize: size, fontWeight: w, color: color.withValues(alpha: alpha), letterSpacing: size > 20 ? -0.5 : 0.5)),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(-tp.width / 2, y - tp.height / 2));
    }

    text(n0(value.round()), _size * 0.1, FontWeight.w800, Colors.white, -_size * 0.012);
    text(tr('pas').toUpperCase(), _size * 0.036, FontWeight.w700, classic[GoalKey.steps]!.color, _size * 0.07);
    canvas.restore();
  }

  @override
  void dispose() {
    for (final t in _timers) {
      t.cancel();
    }
    _fade.dispose();
    _medal.dispose();
    _halo.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final steps = widget.show.steps;
    final at = _lead + _textAt;
    Duration d(double extra) => _still ? Duration.zero : Duration(milliseconds: ((at + extra) * 1000).round());
    final pad = MediaQuery.paddingOf(context);
    final medalSize = (_size * 0.47).roundToDouble();

    return FadeTransition(
      opacity: CurvedAnimation(parent: _fade, curve: Ease.out),
      child: Container(
        width: double.infinity,
        height: double.infinity,
        decoration: const BoxDecoration(
          gradient: RadialGradient(center: Alignment(0, -0.2), radius: 1.0, colors: [Color(0xFF07141C), Colors.black], stops: [0, 0.72]),
        ),
        child: Stack(
          children: [
            // Anneau tracé au cierge magique, plein écran : les étincelles retombent jusqu'en bas.
            Positioned.fill(
              child: VfxLayer(
                key: ValueKey(_round),
                spec: VfxSpec(VfxStyle.sparkler, [classic[GoalKey.steps]!]),
                anchor: _stage,
                size: _size,
                delay: Duration(milliseconds: (_lead * 1000).round()),
                still: _still,
                onHit: _haptic,
                overlay: _counter,
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(20, 24 + pad.top, 20, 24 + pad.bottom),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Transform.translate(
                    offset: const Offset(0, -24),
                    child: SizedBox(
                      key: _stage,
                      width: _size,
                      height: _size,
                      child: Stack(alignment: Alignment.center, children: [
                        MedalHalo(animation: _halo, size: _size * 0.62),
                        MedalCoin(animation: _medal, size: medalSize, art: stepsGoalArt(steps?.goal ?? 10000)),
                      ]),
                    ),
                  ),
                  Transform.translate(
                    offset: const Offset(0, -20),
                    child: ConstrainedBox(
                      key: ValueKey('$_round'),
                      constraints: const BoxConstraints(maxWidth: 360),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Rise(
                            delay: d(0),
                            child: Text(tr(widget.show.replay ? 'Revoir' : 'Récompense').toUpperCase(), style: T.eyebrow.copyWith(color: StepsSky.end)),
                          ),
                          Rise(
                            delay: d(0.1),
                            child: Padding(
                              padding: const EdgeInsets.only(top: 10, bottom: 4),
                              child: Text(tr('Objectif de pas atteint'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: C.text)),
                            ),
                          ),
                          Rise(
                            delay: d(0.2),
                            child: Padding(
                              padding: const EdgeInsets.only(top: 4, bottom: 22),
                              child: Text(
                                tr('Vous avez marché {n} pas.', {'n': n0(steps?.value ?? 0)}),
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 17, color: C.text2),
                              ),
                            ),
                          ),
                          Rise(
                            delay: d(0.3),
                            child: Row(
                              children: [
                                Expanded(child: AppButton(tr('Revoir'), style: BtnStyle.secondary, onPressed: _again)),
                                const SizedBox(width: 10),
                                Expanded(child: AppButton(tr('Continuer'), onPressed: widget.onClose)),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// La médaille arrive de loin en tournoyant, ralentit, dépasse un peu et se pose. Côté revers, une face
/// de son métal : on ne la voit jamais à l'envers. Reprise par RingBurst pour les trophées de poids.
class MedalCoin extends StatelessWidget {
  const MedalCoin({super.key, required this.animation, required this.size, required this.art});

  final Animation<double> animation;
  final double size;
  final BadgeArt art;

  /// Étapes (fin, échelle, angle en degrés), chacune adoucie par la même courbe.
  static const _keys = [(0.0, 0.15, -1080.0), (0.62, 1.1, -25.0), (0.8, 0.97, 10.0), (1.0, 1.0, 0.0)];

  (double, double) _at(double t) {
    for (var i = 1; i < _keys.length; i++) {
      final (t1, s1, a1) = _keys[i];
      if (t <= t1) {
        final (t0, s0, a0) = _keys[i - 1];
        final k = _seg.transform(((t - t0) / (t1 - t0)).clamp(0.0, 1.0));
        return (s0 + (s1 - s0) * k, a0 + (a1 - a0) * k);
      }
    }
    return (1, 0);
  }

  @override
  Widget build(BuildContext context) {
    final medal = Medal(art: art, size: size, shine: true);
    return AnimatedBuilder(
      animation: animation,
      builder: (_, __) {
        final t = animation.value;
        if (t == 0 && animation.status == AnimationStatus.dismissed) return SizedBox(width: size, height: size);
        final (scale, deg) = _at(t);
        final rad = deg * math.pi / 180;
        final front = math.cos(rad) >= 0;
        final m = Matrix4.identity()
          ..setEntry(3, 2, 0.0014)
          ..rotateY(rad)
          ..scaleByDouble(scale, scale, scale, 1);
        return Opacity(
          opacity: (t / 0.13).clamp(0.0, 1.0),
          child: Transform(
            alignment: Alignment.center,
            transform: m,
            child: front
                ? medal
                : Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.rotationY(math.pi),
                    child: CustomPaint(size: Size.square(size), painter: _BackPainter(silver: art.metal == MedalMetal.silver)),
                  ),
          ),
        );
      },
    );
  }
}

/// Revers de la médaille : or (ou argent) poli, cerclage et un filet gravé.
class _BackPainter extends CustomPainter {
  _BackPainter({this.silver = false});

  final bool silver;

  @override
  void paint(Canvas canvas, Size s) {
    final c = s.center(Offset.zero);
    final r = s.width * 0.47;
    final rect = Rect.fromCircle(center: c, radius: r);
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.36, -0.48),
          colors: silver
              ? const [Color(0xFFFFFFFF), Color(0xFFDCDCE2), Color(0xFF8C8C95), Color(0xFFF6F6F9)]
              : const [Color(0xFFFFF6CF), Color(0xFFEAC65C), Color(0xFFA2711A), Color(0xFFF3D681)],
          stops: [0, 0.38, 0.78, 1],
        ).createShader(rect),
    );
    canvas.drawCircle(
      c,
      r - s.width * 0.0175,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = s.width * 0.035
        ..color = silver ? const Color(0xFF9B9BA4) : const Color(0xFFC9971C),
    );
    canvas.drawCircle(
      c,
      r * 0.6,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = s.width * 0.012
        ..color = silver ? const Color(0x66282834) : const Color(0x73503200),
    );
  }

  @override
  bool shouldRepaint(_BackPainter old) => old.silver != silver;
}

/// Lueur qui s'allume quand la médaille se pose (bleu ciel pour les pas).
class MedalHalo extends StatelessWidget {
  const MedalHalo({super.key, required this.animation, required this.size, this.color = StepsSky.end});

  final Animation<double> animation;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: animation,
        builder: (_, __) {
          final t = Ease.out.transform(animation.value);
          final opacity = t < 0.3 ? t / 0.3 : 1 - 0.55 * (t - 0.3) / 0.7;
          final scale = t < 0.3 ? 0.6 + 0.55 * t / 0.3 : 1.15 - 0.15 * (t - 0.3) / 0.7;
          return Opacity(
            opacity: animation.value == 0 ? 0 : opacity.clamp(0.0, 1.0),
            child: Transform.scale(
              scale: scale,
              child: Container(
                width: size,
                height: size,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(colors: [color.withValues(alpha: 0.5), color.withValues(alpha: 0)], stops: const [0, 0.68]),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
