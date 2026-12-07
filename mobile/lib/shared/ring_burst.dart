import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../core/i18n/i18n.dart';
import '../core/stores.dart';
import '../core/theme.dart';
import 'ring_fx.dart';
import 'ui.dart';

/// Plein écran « anneaux fermés ». Objectifs du jour : animation classique, chaque anneau dans sa couleur.
/// Défis : animation rare, les anneaux se dissolvent en filaments d'énergie puis se reforment dans un flash.
/// Passe avant la célébration des trophées. « Revoir » rejoue tout.
class RingBurst extends StatefulWidget {
  const RingBurst({super.key, required this.show, required this.onClose});

  final RingShow show;
  final VoidCallback onClose;

  @override
  State<RingBurst> createState() => _RingBurstState();
}

class _Frame {
  const _Frame(this.t, this.dt);
  final double t, dt;
}

class _RingBurstState extends State<RingBurst> with TickerProviderStateMixin {
  late final Ticker _ticker;
  late RingFxEngine _engine;
  final _frame = ValueNotifier(const _Frame(0, 0));
  Duration _prev = Duration.zero;
  Duration _start = Duration.zero;
  bool _started = false;
  Timer? _delay;
  int _round = 0;
  double _size = 360;
  bool _still = false;

  late final AnimationController _fade = AnimationController(vsync: this, duration: const Duration(milliseconds: 400))..forward();

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_onTick);
    _engine = _build();
  }

  RingFxEngine _build() => RingFxEngine(widget.show.fx, _size, onFlash: () {
        HapticFeedback.heavyImpact();
        Future.delayed(const Duration(milliseconds: 90), HapticFeedback.mediumImpact);
      });

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _still = reduceMotion(context);
    final w = MediaQuery.sizeOf(context).width;
    _size = math.min(w, 440);
    _engine = _build();
    if (_still) {
      _frame.value = const _Frame(2, 0);
    } else {
      // À l'ouverture de l'app, la page se charge encore derrière : on laisse le fond apparaître
      // et la page se poser avant de lancer l'animation, pour qu'aucune image ne saute.
      _delay = Timer(Duration(milliseconds: widget.show.replay ? 0 : 550), _play);
    }
  }

  void _play() {
    if (!mounted) return;
    _engine.reset();
    _start = Duration.zero;
    _prev = Duration.zero;
    _first = true;
    if (!_ticker.isActive) _ticker.start();
  }

  bool _first = true;

  void _onTick(Duration elapsed) {
    if (_first) {
      _first = false;
      _start = elapsed;
      _prev = elapsed;
    }
    final dt = math.min(0.05, (elapsed - _prev).inMicroseconds / 1e6);
    _prev = elapsed;
    _frame.value = _Frame((elapsed - _start).inMicroseconds / 1e6, dt);
  }

  void _again() {
    if (_still) return;
    setState(() => _round++);
    _play();
  }

  @override
  void dispose() {
    _delay?.cancel();
    _ticker.dispose();
    _fade.dispose();
    _frame.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.show;
    final rare = s.tier > 0;
    final lead = _round == 0 && !s.replay ? 0.55 : 0.0;
    final at = lead + flashAt(rare) - 0.25;
    Duration d(double extra) => _still ? Duration.zero : Duration(milliseconds: ((at + extra) * 1000).round());
    final pad = MediaQuery.paddingOf(context);

    return FadeTransition(
      opacity: CurvedAnimation(parent: _fade, curve: Ease.out),
      child: Container(
        width: double.infinity,
        height: double.infinity,
        decoration: const BoxDecoration(
          gradient: RadialGradient(center: Alignment(0, -0.2), radius: 1.0, colors: [Color(0xFF101014), Colors.black], stops: [0, 0.72]),
        ),
        padding: EdgeInsets.fromLTRB(20, 24 + pad.top, 20, 24 + pad.bottom),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Transform.translate(
              offset: const Offset(0, -24),
              child: RepaintBoundary(
                child: SizedBox(
                  width: _size,
                  height: _size,
                  child: CustomPaint(painter: _FxPainter(_engine, _frame, _size, _still)),
                ),
              ),
            ),
            Transform.translate(
              offset: const Offset(0, -28),
              child: ConstrainedBox(
                key: ValueKey('$_round'),
                constraints: const BoxConstraints(maxWidth: 360),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (s.eyebrow != null) Rise(delay: d(0), child: Text(s.eyebrow!.toUpperCase(), style: T.eyebrow)),
                    if (s.chipLabel != null)
                      Padding(
                        padding: EdgeInsets.only(top: s.eyebrow != null ? 8 : 0),
                        child: Rise(delay: d(0), child: _Chip(label: s.chipLabel!, colors: s.chipColors!, dark: s.chipDark, shimmer: s.tier >= 2)),
                      ),
                    Rise(
                      delay: d(0.1),
                      child: Padding(
                        padding: const EdgeInsets.only(top: 12, bottom: 4),
                        child: Text(s.title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: C.text)),
                      ),
                    ),
                    Rise(
                      delay: d(0.2),
                      child: Padding(
                        padding: const EdgeInsets.only(top: 4, bottom: 22),
                        child: Text(s.subtitle, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, color: C.text2)),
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
    );
  }
}

class _FxPainter extends CustomPainter {
  _FxPainter(this.engine, this.frame, this.size, this.still) : super(repaint: frame);

  final RingFxEngine engine;
  final ValueNotifier<_Frame> frame;
  final double size;
  final bool still;

  @override
  void paint(Canvas canvas, Size s) {
    final f = frame.value;
    // Avant le démarrage (t = 0 sans tick), rien n'est tracé : le fond seul apparaît.
    if (!still && f.t == 0 && f.dt == 0) return;
    engine.render(canvas, f.t, f.dt, still: still);
  }

  @override
  bool shouldRepaint(_FxPainter old) => old.engine != engine || old.still != still;
}

/// Pastille de rareté ; le dégradé glisse en continu pour les défis épiques et au-delà.
class _Chip extends StatefulWidget {
  const _Chip({required this.label, required this.colors, required this.dark, required this.shimmer});

  final String label;
  final List<Color> colors;
  final bool dark, shimmer;

  @override
  State<_Chip> createState() => _ChipState();
}

class _ChipState extends State<_Chip> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));

  @override
  void initState() {
    super.initState();
    if (widget.shimmer) _c.repeat();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = widget.colors.length == 1 ? [widget.colors.first, widget.colors.first] : widget.colors;
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(999),
          gradient: LinearGradient(
            colors: colors,
            tileMode: TileMode.mirror,
            begin: Alignment(-1 + 4 * _c.value, 0),
            end: Alignment(1 + 4 * _c.value, 0),
          ),
        ),
        child: Text(
          widget.label.toUpperCase(),
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1, color: widget.dark ? const Color(0xFF1A1205) : Colors.white),
        ),
      ),
    );
  }
}
