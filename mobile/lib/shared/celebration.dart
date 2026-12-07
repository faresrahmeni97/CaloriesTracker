import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../core/api/models.dart';
import '../core/i18n/i18n.dart';
import '../core/stores.dart';
import '../core/theme.dart';
import 'badge_art.dart';
import 'celebration_fx.dart';
import 'medal.dart';
import 'ui.dart';

/// Surtout des paillettes d'or, quelques éclats de couleur.
final _confettiColors = [hex('#ffe9a3'), hex('#ffd23f'), hex('#e0a526'), hex('#fff6d6'), hex('#f5c242'), hex('#fa114f'), hex('#c99a2e'), hex('#3fd0ff')];

/// Moment où le texte apparaît, une fois la médaille arrivée (s).
const _textAt = {
  AchievementCategory.steps: 2.5,
  AchievementCategory.activity: 1.5,
  AchievementCategory.nutrition: 1.7,
  AchievementCategory.weight: 1.5,
  AchievementCategory.consistency: 1.95,
};

/// Le moment fort : un trophée tout juste gagné, avec une mise en scène propre à sa famille
/// (empreintes pour les pas, brasier pour l'activité, anneaux pour la nutrition, bulles pour le poids,
/// calendrier pour la régularité). Un trophée à la fois ; « Continuer » passe au suivant.
class Celebration extends StatefulWidget {
  const Celebration({super.key, required this.item, required this.remaining, required this.onNext});

  final Celebrated item;
  final int remaining;
  final VoidCallback onNext;

  @override
  State<Celebration> createState() => _CelebrationState();
}

class _Entry {
  const _Entry({this.opacity = 1, this.dy = 0, this.scale = 1, this.rotZ = 0, this.rotY = 0, this.bright = 1});
  final double opacity, dy, scale, rotZ, rotY, bright;
}

class _CelebrationState extends State<Celebration> with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  final _clock = ValueNotifier<double>(0);
  final _frame = ValueNotifier<(double, double)>((0, 0));
  Duration _prev = Duration.zero;
  late final CelebrationFxEngine? _engine;
  final _stage = GlobalKey();
  final _overlay = GlobalKey();
  bool _reduce = false;
  bool _init = false;

  AchievementCategory? get _kind => widget.item.badge.category == AchievementCategory.challenge ? null : widget.item.badge.category;

  @override
  void initState() {
    super.initState();
    final k = _kind;
    _engine = k == null ? null : CelebrationFxEngine(k, _medalGeom);
    _ticker = createTicker((elapsed) {
      final t = elapsed.inMicroseconds / 1e6;
      final dt = math.min(0.05, (elapsed - _prev).inMicroseconds / 1e6);
      _prev = elapsed;
      _clock.value = t;
      _frame.value = (t, dt);
    });
    HapticFeedback.mediumImpact();
    Future.delayed(const Duration(milliseconds: 90), HapticFeedback.lightImpact);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _reduce = reduceMotion(context);
    if (_reduce) {
      _clock.value = 5;
      _frame.value = (2.4, 0);
    } else {
      _ticker.start();
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    _clock.dispose();
    _frame.dispose();
    super.dispose();
  }

  /// Position finale de la médaille : le conteneur ne bouge pas, seule la médaille entre en scène.
  MedalGeom _medalGeom() {
    final box = _stage.currentContext?.findRenderObject();
    final ov = _overlay.currentContext?.findRenderObject();
    if (box is RenderBox && box.hasSize && ov is RenderBox) {
      final c = ov.globalToLocal(box.localToGlobal(box.size.center(Offset.zero)));
      return MedalGeom(c.dx, c.dy, box.size.width / 2);
    }
    final s = MediaQuery.sizeOf(context);
    return MedalGeom(s.width / 2, s.height * 0.4, 98);
  }

  double _textDelay() {
    final k = _kind;
    return k == null ? 0.9 : _textAt[k]!;
  }

  // ── Entrées de la médaille, une par famille ─────────────────────────────

  _Entry _entry(double t) {
    final k = _kind;
    switch (k) {
      case AchievementCategory.steps:
        // Pas : elle arrive en marchant, à petits bonds, au bout des empreintes.
        final u = ((t - 1.25) / 1.3).clamp(0.0, 1.0);
        if (t < 1.25) return const _Entry(opacity: 0, dy: 90, scale: 0.55);
        const frames = [
          [0.0, 90.0, 0.55, -10.0, 0.0],
          [0.2, 52.0, 0.68, 8.0, 1.0],
          [0.4, 46.0, 0.78, -7.0, 1.0],
          [0.6, 14.0, 0.9, 6.0, 1.0],
          [0.8, 8.0, 0.97, -3.0, 1.0],
          [1.0, 0.0, 1.0, 0.0, 1.0],
        ];
        return _interp(frames, u, Curves.easeInOut);
      case AchievementCategory.activity:
        // Activité : elle surgit du brasier, chauffée à blanc, puis refroidit.
        if (t < 0.35) return const _Entry(opacity: 0, dy: 170, scale: 0.5, bright: 2.6);
        final raw = ((t - 0.35) / 1.3).clamp(0.0, 1.0);
        // 0 → 55 % : montée ; 55 → 100 % : pose.
        if (raw < 0.55) {
          final v = raw / 0.55;
          final e = Curves.easeOut.transform(v);
          return _Entry(dy: 170 + (-14 - 170) * e, scale: 0.5 + 0.56 * e, bright: 2.6 - 0.8 * v);
        }
        final v = (raw - 0.55) / 0.45;
        return _Entry(dy: -14 * (1 - Curves.easeInOut.transform(v)), scale: 1.06 - 0.06 * Curves.easeInOut.transform(v), bright: 1.8 - 0.8 * v);
      case AchievementCategory.nutrition:
        return _spin(t, 0.15, 1.6);
      case AchievementCategory.weight:
        // Poids : elle s'élève, légère, puis flotte.
        final raw = (t / 1.5).clamp(0.0, 1.0);
        double dy, op, sc;
        if (raw < 0.7) {
          final v = const Cubic(0.2, 0.8, 0.3, 1).transform(raw / 0.7);
          dy = 220 + (-16 - 220) * v;
          op = v.clamp(0.0, 1.0);
          sc = 0.85 + 0.15 * v;
        } else {
          final v = (raw - 0.7) / 0.3;
          dy = -16 + 8 * v;
          op = 1;
          sc = 1;
        }
        if (t < 1.5) return _Entry(opacity: op, dy: dy, scale: sc);
        // Flottement : alterne entre (-8 px, -1,5°) et (6 px, 1,5°).
        final b = ((t - 1.5) / 3.2);
        final ph = (b % 2);
        final x = Curves.easeInOut.transform(ph <= 1 ? ph : 2 - ph);
        return _Entry(dy: -8 + 14 * x, rotZ: -1.5 + 3 * x);
      case AchievementCategory.consistency:
        // Régularité : quand le dernier jour s'allume, elle tombe comme un tampon.
        if (t < 1.3) return const _Entry(opacity: 0, scale: 2.5);
        final raw = ((t - 1.3) / 0.6).clamp(0.0, 1.0);
        const c = Cubic(0.5, 0, 0.6, 1.4);
        if (raw < 0.6) {
          final v = c.transform(raw / 0.6);
          return _Entry(opacity: (raw / 0.6).clamp(0.0, 1.0), scale: 2.5 + (0.9 - 2.5) * v);
        }
        if (raw < 0.82) {
          final v = (raw - 0.6) / 0.22;
          return _Entry(scale: 0.9 + 0.15 * v);
        }
        final v = (raw - 0.82) / 0.18;
        return _Entry(scale: 1.05 - 0.05 * v);
      default:
        return _spin(t, 0, 1.5);
    }
  }

  _Entry _spin(double t, double delay, double dur) {
    final raw = ((t - delay) / dur).clamp(0.0, 1.0);
    final e = const Cubic(0.16, 0.9, 0.3, 1.04).transform(raw);
    return _Entry(
      opacity: (raw / 0.4).clamp(0.0, 1.0),
      rotY: -620 * (1 - e),
      scale: 0.25 + 0.75 * e,
    );
  }

  _Entry _interp(List<List<double>> frames, double u, Curve curve) {
    for (var i = 0; i < frames.length - 1; i++) {
      final a = frames[i], b = frames[i + 1];
      if (u <= b[0]) {
        final v = curve.transform(((u - a[0]) / (b[0] - a[0])).clamp(0.0, 1.0));
        double f(int k) => a[k] + (b[k] - a[k]) * v;
        return _Entry(opacity: f(4), dy: f(1), scale: f(2), rotZ: f(3));
      }
    }
    return const _Entry();
  }

  Offset _shake(double t) {
    if (_kind != AchievementCategory.consistency) return Offset.zero;
    final u = ((t - 1.75) / 0.4);
    if (u < 0 || u > 1) return Offset.zero;
    const pts = [Offset.zero, Offset(-6, 3), Offset(5, -3), Offset(-3, 2), Offset(2, -1), Offset.zero];
    final x = u * 5;
    final i = x.floor().clamp(0, 4);
    return Offset.lerp(pts[i], pts[i + 1], Curves.easeOut.transform(x - i))!;
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.item.badge;
    final art = artOf(b);
    final at = _textDelay();
    final kind = _kind;
    final size = MediaQuery.sizeOf(context);
    final haloAt = (kind == AchievementCategory.steps || kind == AchievementCategory.consistency) ? 1.6 : 0.4;

    Widget text(double delay, Widget child) => _TextIn(clock: _clock, at: at + delay, child: child);

    return ColoredBox(
      key: _overlay,
      color: Colors.black,
      child: Container(
        decoration: const BoxDecoration(
          gradient: RadialGradient(center: Alignment(0, -0.24), radius: 1.0, colors: [Color(0xFF1D1D21), Colors.black], stops: [0, 0.7]),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (_engine != null)
              RepaintBoundary(
                child: CustomPaint(painter: _CelebFxPainter(_engine, _frame, _reduce)),
              )
            else
              RepaintBoundary(child: CustomPaint(painter: _ConfettiPainter(_clock, size))),
            SafeArea(
              child: Center(
                child: ValueListenableBuilder<double>(
                  valueListenable: _clock,
                  builder: (context, t, child) => Transform.translate(offset: _shake(t), child: child),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 360),
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          text(
                            0,
                            Text(
                              (widget.item.replay ? tr('Trophée') : (b.count > 1 ? tr('Trophée regagné') : tr('Nouveau trophée'))).toUpperCase(),
                              style: T.eyebrow.copyWith(color: C.burned),
                            ),
                          ),
                          Padding(
                            padding: EdgeInsets.symmetric(vertical: (kind == AchievementCategory.nutrition || kind == AchievementCategory.consistency) ? 64 : 18),
                            child: SizedBox(
                              key: _stage,
                              width: 196,
                              height: 196,
                              child: Stack(
                                clipBehavior: Clip.none,
                                alignment: Alignment.center,
                                children: [
                                  Positioned(
                                    left: -40,
                                    right: -40,
                                    top: -40,
                                    bottom: -40,
                                    child: _Halo(clock: _clock, art: art, at: haloAt),
                                  ),
                                  ValueListenableBuilder<double>(
                                    valueListenable: _clock,
                                    builder: (context, t, child) {
                                      final e = _entry(t);
                                      Widget w = child!;
                                      if (e.bright != 1) {
                                        final br = e.bright;
                                        w = ColorFiltered(
                                          colorFilter: ColorFilter.matrix([br, 0, 0, 0, 0, 0, br, 0, 0, 0, 0, 0, br, 0, 0, 0, 0, 0, 1, 0]),
                                          child: w,
                                        );
                                      }
                                      final m = Matrix4.identity()
                                        ..setEntry(3, 2, 1 / 700)
                                        ..translateByDouble(0, e.dy, 0, 1)
                                        ..rotateY(e.rotY * math.pi / 180)
                                        ..rotateZ(e.rotZ * math.pi / 180)
                                        ..scaleByDouble(e.scale, e.scale, 1, 1);
                                      return Opacity(opacity: e.opacity.clamp(0.0, 1.0), child: Transform(alignment: Alignment.center, transform: m, child: w));
                                    },
                                    child: Medal(art: art, size: 196, shine: true, tilt: true),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          text(
                            0.1,
                            Text(b.title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700, color: C.text)),
                          ),
                          if (b.count > 1) text(0.15, Padding(padding: const EdgeInsets.only(top: 4), child: Text(tr('Obtenu {n} fois', {'n': b.count}), style: const TextStyle(fontWeight: FontWeight.w700, color: C.burned)))),
                          text(
                            0.2,
                            Padding(
                              padding: const EdgeInsets.only(top: 8, bottom: 22),
                              child: Text(b.description, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, color: C.text2)),
                            ),
                          ),
                          text(0.3, ConstrainedBox(constraints: BoxConstraints(maxWidth: 280), child: AppButton(widget.remaining > 0 ? tr('Suivant') : tr('Continuer'), onPressed: widget.onNext))),
                          if (widget.remaining > 0)
                            text(
                              0.3,
                              Padding(
                                padding: const EdgeInsets.only(top: 12),
                                child: Text(tr(widget.remaining > 1 ? 'Encore {n} trophées' : 'Encore {n} trophée', {'n': widget.remaining}), style: T.small),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Apparition d'un texte : monte de 10 px en fondu, après un délai (secondes sur l'horloge de l'écran).
class _TextIn extends StatelessWidget {
  const _TextIn({required this.clock, required this.at, required this.child});

  final ValueNotifier<double> clock;
  final double at;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<double>(
      valueListenable: clock,
      child: child,
      builder: (context, t, child) {
        final v = Ease.spring.transform(((t - at) / 0.5).clamp(0.0, 1.0));
        return Opacity(opacity: v, child: Transform.translate(offset: Offset(0, (1 - v) * 10), child: child));
      },
    );
  }
}

/// Halo flou de la couleur de la médaille, qui respire.
class _Halo extends StatelessWidget {
  const _Halo({required this.clock, required this.art, required this.at});

  final ValueNotifier<double> clock;
  final BadgeArt art;
  final double at;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<double>(
      valueListenable: clock,
      builder: (context, t, _) {
        final fadeIn = ((t - at) / 0.6).clamp(0.0, 1.0);
        final p = t < 1 ? 0.0 : ((t - 1) / 2.4);
        final x = Curves.easeInOut.transform((p % 2) <= 1 ? (p % 2) : 2 - (p % 2));
        final scale = 0.9 + 0.15 * x;
        return Opacity(
          opacity: ((0.4 + 0.25 * x) * fadeIn).clamp(0.0, 1.0),
          child: Transform.scale(
            scale: scale,
            child: ImageFiltered(
              imageFilter: ui.ImageFilter.blur(sigmaX: 15, sigmaY: 15),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(colors: [art.from, art.to, Colors.transparent], stops: const [0, 0.45, 0.7]),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _CelebFxPainter extends CustomPainter {
  _CelebFxPainter(this.engine, this.frame, this.still) : super(repaint: frame);

  final CelebrationFxEngine engine;
  final ValueNotifier<(double, double)> frame;
  final bool still;

  @override
  void paint(Canvas canvas, Size size) {
    final (t, dt) = frame.value;
    if (!still && t == 0) return;
    canvas.saveLayer(Offset.zero & size, Paint());
    engine.render(canvas, size, t, dt, still: still);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_CelebFxPainter old) => false;
}

/// Paillettes d'or qui tombent en pivotant : elles accrochent la lumière par éclats.
class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.clock, this.screen) : super(repaint: clock);

  final ValueNotifier<double> clock;
  final Size screen;

  @override
  void paint(Canvas canvas, Size size) {
    final t = clock.value;
    const curve = Cubic(0.3, 0.6, 0.6, 1);
    for (var i = 0; i < 42; i++) {
      final left = (i * 29) % 100;
      final w = 6.0 + (i % 3) * 2;
      final top = -20.0 - ((i * 61) % 260);
      final delay = ((i * 7) % 24) / 10;
      final dur = 2.6 + ((i * 13) % 12) / 10;
      final spin = 360.0 + ((i * 47) % 360);
      final u = ((t - delay) / dur);
      if (u < 0 || u > 1) continue;
      final e = curve.transform(u);
      final y = top + e * (size.height * 1.1 + 280);
      canvas.save();
      canvas.translate(size.width * left / 100 + w / 2, y + 6);
      canvas.rotate(spin * e * math.pi / 180);
      // rotateX(1080°) : la paillette bascule, on le rend par l'écrasement de sa hauteur.
      final flip = math.cos(1080 * e * math.pi / 180);
      canvas.scale(1, 0.15 + 0.85 * flip.abs());
      final bright = 1 + 0.6 * math.sin(e * math.pi * 4).abs();
      final c = _confettiColors[i % _confettiColors.length];
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: w, height: 12), const Radius.circular(2)),
        Paint()..color = Color.lerp(c, Colors.white, (bright - 1).clamp(0.0, 0.4))!.withValues(alpha: 0.95),
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => false;
}
