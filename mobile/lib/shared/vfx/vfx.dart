import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import 'bubbles.dart';
import 'core.dart';
import 'eclipse.dart';
import 'fireworks.dart';
import 'plasma.dart';
import 'scene.dart';
import 'silk.dart';
import 'smoke.dart';
import 'sparkler.dart';
import 'star.dart';

export 'core.dart' show FxColors;

/// Les effets de célébration, d'après les animations « anneaux fermés » et récompenses de l'Apple Watch
/// (même jeu que le web, shared/vfx/index.ts) :
/// silk      fils de soie torsadés tracés par une comète (objectifs du jour) ;
/// ribbon    grosse comète et large ruban qui se défait en fils (records de pas) ;
/// smoke     anneau de fumée qui se dissipe (semaines) ;
/// plasma    anneau de plasma et éclairs ;
/// bubbles   grappe de bulles de glace qui éclate en anneaux de couleur (Prisme) ;
/// eclipse   couronne d'étincelles autour d'un disque sombre, qui explose (Supernova, Constellation) ;
/// fire      la même en feu, avec des braises qui montent ;
/// star      étoile d'or dessinée au cierge magique, qui s'effrite (Journée complète) ;
/// sparkler  anneau tracé au cierge magique, étincelles qui retombent (objectif de pas) ;
/// fireworks feu d'artifice dont la gerbe centrale écrit un chiffre, ciel étoilé et pluie d'or (trophées de poids) ;
/// love      le même avec un grand cœur de feu et des cœurs qui montent (17K de Wijden).
enum VfxStyle { silk, ribbon, smoke, plasma, bubbles, eclipse, fire, star, sparkler, fireworks, love }

class VfxSpec {
  const VfxSpec(this.style, this.colors, {this.power = 2, this.text});
  final VfxStyle style;

  /// silk : une couleur par anneau ; autres effets : palette répartie sur la forme.
  final List<FxColors> colors;

  /// Intensité, de 1 (rare) à 4 (mythique).
  final int power;

  /// fireworks : texte écrit par la gerbe centrale (« −5 », « 69 kg »).
  final String? text;
}

Scene createScene(Kit kit, VfxSpec spec) => switch (spec.style) {
      VfxStyle.silk => SilkScene(kit, spec.colors),
      VfxStyle.ribbon => SilkScene(kit, spec.colors, ribbon: true),
      VfxStyle.smoke => SmokeScene(kit, spec.colors),
      VfxStyle.plasma => PlasmaScene(kit, spec.colors, spec.power),
      VfxStyle.bubbles => BubblesScene(kit, spec.colors),
      VfxStyle.eclipse => EclipseScene(kit, spec.colors, power: spec.power),
      VfxStyle.fire => EclipseScene(kit, spec.colors, power: spec.power, embers: true),
      VfxStyle.star => StarScene(kit, spec.colors),
      VfxStyle.sparkler => SparklerScene(kit, spec.colors.first),
      VfxStyle.fireworks => FireworksScene(kit, spec.colors, power: spec.power, text: spec.text),
      VfxStyle.love => FireworksScene(kit, spec.colors, power: spec.power, love: true),
    };

/// Instants clés d'un effet (choc, arrivée des textes), sans le jouer.
({double hitAt, double textAt}) vfxTiming(VfxSpec spec) {
  final scene = createScene(const Kit(w: 400, h: 400, cx: 200, cy: 200, s: 400), spec);
  return (hitAt: scene.hitAt, textAt: scene.textAt);
}

/// Joue un effet sur toute la surface du widget ; la scène est centrée sur le widget [anchor] et déborde
/// librement (étincelles, explosions). Pour rejouer, changer la clé du widget.
class VfxLayer extends StatefulWidget {
  const VfxLayer({
    super.key,
    required this.spec,
    required this.anchor,
    required this.size,
    this.delay = Duration.zero,
    this.still = false,
    this.onHit,
    this.overlay,
  });

  final VfxSpec spec;
  final GlobalKey anchor;

  /// Taille du carré où loge la forme.
  final double size;
  final Duration delay;

  /// Image fixe (Réduire les animations).
  final bool still;
  final VoidCallback? onHit;

  /// Dessin par-dessus la scène (compteur de pas…), centré sur l'ancre.
  final void Function(Canvas canvas, Offset center, double t)? overlay;

  @override
  State<VfxLayer> createState() => _VfxLayerState();
}

class _Frame {
  const _Frame(this.n, this.t, this.dt);
  final int n;
  final double t, dt;
}

class _VfxLayerState extends State<VfxLayer> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  final _frame = ValueNotifier(const _Frame(0, 0, 0));
  Scene? _scene;
  Offset _center = Offset.zero;
  Duration? _start;
  Duration _prev = Duration.zero;
  Timer? _delay;
  final _repaints = <Timer>[];
  bool _hit = false;

  static const _stillAt = 4.0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _setup());
  }

  /// Une fois la mise en page faite : place la scène sur l'ancre, puis lance l'effet.
  void _setup() {
    if (!mounted) return;
    final box = context.findRenderObject() as RenderBox?;
    final anchor = widget.anchor.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || anchor == null || !box.hasSize || !anchor.hasSize) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _setup());
      return;
    }
    _center = anchor.localToGlobal(anchor.size.center(Offset.zero), ancestor: box);
    final scene = createScene(Kit(w: box.size.width, h: box.size.height, cx: _center.dx, cy: _center.dy, s: widget.size), widget.spec);
    _scene = scene;
    if (widget.still) {
      // Image fixe : on fait vivre la scène jusqu'à l'instant voulu, hors écran, puis on montre la suivante.
      final rec = ui.PictureRecorder();
      final c = Canvas(rec);
      const dt = 1 / 20;
      for (var t = 0.0; t < _stillAt - dt; t += dt) {
        scene.render(c, t, dt);
      }
      rec.endRecording().dispose();
      _frame.value = const _Frame(1, _stillAt, 1 / 20);
      // Certaines scènes (la fumée) préparent leur image en tâche de fond : on repeint, sans avancer le temps.
      for (final ms in [120, 400]) {
        _repaints.add(Timer(Duration(milliseconds: ms), () {
          if (mounted) _frame.value = _Frame(_frame.value.n + 1, _stillAt, 0);
        }));
      }
    } else {
      _delay = Timer(widget.delay, () {
        if (mounted) _ticker.start();
      });
    }
  }

  void _tick(Duration elapsed) {
    _start ??= elapsed;
    final dt = math.min(0.05, (elapsed - _prev).inMicroseconds / 1e6);
    _prev = elapsed;
    final t = (elapsed - _start!).inMicroseconds / 1e6;
    _frame.value = _Frame(_frame.value.n + 1, t, _frame.value.n == 0 ? 0 : dt);
    final scene = _scene;
    if (!_hit && scene != null && t >= scene.hitAt) {
      _hit = true;
      widget.onHit?.call();
    }
  }

  @override
  void dispose() {
    _delay?.cancel();
    for (final t in _repaints) {
      t.cancel();
    }
    _ticker.dispose();
    _frame.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(child: CustomPaint(size: Size.infinite, painter: _Painter(this)));
}

class _Painter extends CustomPainter {
  _Painter(this.state) : super(repaint: state._frame);

  final _VfxLayerState state;
  int _painted = -1;

  @override
  void paint(Canvas canvas, Size size) {
    final scene = state._scene;
    final f = state._frame.value;
    if (scene == null || f.n == 0) return;
    // Une image déjà avancée (repeinte pour une autre raison) est redessinée sans avancer le temps.
    final dt = f.n == _painted ? 0.0 : f.dt;
    _painted = f.n;
    scene.render(canvas, f.t, dt);
    state.widget.overlay?.call(canvas, state._center, f.t);
  }

  @override
  bool shouldRepaint(_Painter old) => old.state != state;
}
