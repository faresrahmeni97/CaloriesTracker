import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/i18n/i18n.dart';
import '../core/stores.dart';
import '../core/theme.dart';
import 'badge_art.dart';
import 'steps_award.dart';
import 'vfx/vfx.dart';
import 'ui.dart';

/// Plein écran « anneaux fermés ». Objectifs du jour : fils de soie tracés par une comète, chaque anneau dans
/// sa couleur. Défis : leur effet rare (fumée, plasma, bulles, éclipse, étoile d'or…, voir vfx/vfx.dart).
/// Passe avant la célébration des trophées. « Revoir » rejoue tout.
class RingBurst extends StatefulWidget {
  const RingBurst({super.key, required this.show, required this.onClose});

  final RingShow show;
  final VoidCallback onClose;

  @override
  State<RingBurst> createState() => _RingBurstState();
}

class _RingBurstState extends State<RingBurst> with SingleTickerProviderStateMixin {
  final _stage = GlobalKey();
  late final _timing = vfxTiming(widget.show.fx);
  late final double _textAt = _timing.textAt;
  int _round = 0;
  bool _still = false;
  double _size = 360;
  bool _started = false;

  late final AnimationController _fade = AnimationController(vsync: this, duration: const Duration(milliseconds: 400))..forward();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _still = reduceMotion(context);
    _size = math.min(MediaQuery.sizeOf(context).width, 440);
  }

  void _again() {
    if (_still) return;
    setState(() => _round++);
  }

  void _haptic() {
    HapticFeedback.heavyImpact();
    Future.delayed(const Duration(milliseconds: 90), HapticFeedback.mediumImpact);
  }

  @override
  void dispose() {
    _fade.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.show;
    // À l'ouverture de l'app, la page se charge encore derrière : on laisse le fond apparaître
    // et la page se poser avant de lancer l'animation, pour qu'aucune image ne saute.
    final lead = _round == 0 && !s.replay ? 0.55 : 0.0;
    final at = lead + math.max(0, _textAt - 0.1);
    Duration d(double extra) => _still ? Duration.zero : Duration(milliseconds: ((at + extra) * 1000).round());
    final pad = MediaQuery.paddingOf(context);
    final popDelay = _still ? Duration.zero : Duration(milliseconds: ((lead + math.max(0, _timing.textAt - 0.4)) * 1000).round());

    return FadeTransition(
      opacity: CurvedAnimation(parent: _fade, curve: Ease.out),
      child: Container(
        width: double.infinity,
        height: double.infinity,
        decoration: const BoxDecoration(
          gradient: RadialGradient(center: Alignment(0, -0.2), radius: 1.0, colors: [Color(0xFF101014), Colors.black], stops: [0, 0.72]),
        ),
        child: Stack(
          children: [
            // L'effet occupe tout l'écran (étincelles, explosions) ; la scène reste centrée sur la zone réservée.
            Positioned.fill(
              child: VfxLayer(
                // Le texte peut arriver après coup (poids cible chargé à la volée) : la scène repart alors.
                key: ValueKey('$_round|${s.fx.text}'),
                spec: s.fx,
                anchor: _stage,
                size: _size,
                delay: Duration(milliseconds: (lead * 1000).round()),
                still: _still,
                onHit: _haptic,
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
                      // L'illustration ou la médaille arrive juste avant les textes, quand le motif central se défait.
                      child: s.image != null
                          ? _Portrait(key: ValueKey('p$_round'), image: s.image!, delay: popDelay, still: _still)
                          : s.medal != null
                              ? _MedalShow(key: ValueKey('m$_round'), art: s.medal!.art, halo: s.medal!.halo, size: _size, delay: popDelay, still: _still)
                              : null,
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
          ],
        ),
      ),
    );
  }
}

/// Médaille d'un trophée de poids : elle arrive en tournoyant comme une pièce (voir StepsAward), puis sa lueur
/// s'allume.
class _MedalShow extends StatefulWidget {
  const _MedalShow({super.key, required this.art, required this.halo, required this.size, required this.delay, required this.still});

  final BadgeArt art;
  final Color halo;
  final double size;
  final Duration delay;
  final bool still;

  @override
  State<_MedalShow> createState() => _MedalShowState();
}

class _MedalShowState extends State<_MedalShow> with TickerProviderStateMixin {
  late final AnimationController _medal = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  late final AnimationController _halo = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));
  final List<Timer> _timers = [];

  @override
  void initState() {
    super.initState();
    if (widget.still) {
      _medal.value = 1;
      _halo.value = 1;
      return;
    }
    _timers
      ..add(Timer(widget.delay, () => _medal.forward()))
      ..add(Timer(widget.delay + const Duration(milliseconds: 750), () => _halo.forward()));
  }

  @override
  void dispose() {
    for (final t in _timers) {
      t.cancel();
    }
    _medal.dispose();
    _halo.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(alignment: Alignment.center, children: [
      MedalHalo(animation: _halo, size: widget.size * 0.7, color: widget.halo),
      MedalCoin(animation: _medal, size: (widget.size * 0.47).roundToDouble(), art: widget.art),
    ]);
  }
}

/// Illustration d'un trophée personnel : elle jaillit en tournant, rebondit, puis flotte devant une aura
/// rose qui bat comme un cœur.
class _Portrait extends StatefulWidget {
  const _Portrait({super.key, required this.image, required this.delay, required this.still});

  final String image;
  final Duration delay;
  final bool still;

  @override
  State<_Portrait> createState() => _PortraitState();
}

class _PortraitState extends State<_Portrait> with TickerProviderStateMixin {
  late final AnimationController _in = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  late final AnimationController _loop = AnimationController(vsync: this, duration: const Duration(milliseconds: 3200));
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    if (widget.still) {
      _in.value = 1;
      return;
    }
    _timer = Timer(widget.delay, () {
      _in.forward();
      _loop.repeat();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _in.dispose();
    _loop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: Listenable.merge([_in, _loop]),
      builder: (_, child) {
        final u = _in.value;
        // Entrée : de 20 % en tournant, dépasse un peu (106 %), puis se pose.
        final scale = u < 0.7 ? 0.2 + 0.86 * Curves.easeOutCubic.transform(u / 0.7) : 1.06 - 0.06 * Curves.easeInOut.transform((u - 0.7) / 0.3);
        final turn = u < 0.7 ? -0.24 * (1 - Curves.easeOutCubic.transform(u / 0.7)) + 0.05 * Curves.easeOutCubic.transform(u / 0.7) : 0.05 * (1 - (u - 0.7) / 0.3);
        final l = _loop.value * math.pi * 2;
        final beat = 0.95 + 0.06 * math.pow(math.max(0, math.sin(l * 2)), 6) + 0.04 * math.pow(math.max(0, math.sin(l * 2 - 0.6)), 6);
        final portrait = Opacity(
          opacity: math.min(1, u / 0.45),
          child: Transform.scale(
            scale: scale,
            child: Transform.rotate(
              angle: turn,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Transform.scale(
                    scale: 1.12 * beat,
                    child: const DecoratedBox(
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: RadialGradient(colors: [Color(0x8cff3f8e), Color(0x2effd76a), Color(0x00ff3f8e)], stops: [0, 0.45, 0.7]),
                      ),
                    ),
                  ),
                  Transform.translate(
                    offset: Offset(0, -8 * (0.5 - 0.5 * math.cos(l))),
                    child: Transform.rotate(angle: 0.026 * math.sin(l), child: child),
                  ),
                ],
              ),
            ),
          ),
        );
        // Dans le haut de la scène, pour laisser la place aux textes en dessous.
        return Align(alignment: Alignment.topCenter, child: FractionallySizedBox(widthFactor: 0.82, heightFactor: 0.82, child: portrait));
      },
      child: Image.asset(widget.image, fit: BoxFit.contain),
    );
  }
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
