import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'ring_variants.dart';

/// Moteur de l'animation « anneaux fermés » (fusion additive). Deux rythmes :
///
/// classique (objectifs du jour, ~2 s) : les anneaux se tracent, une gerbe d'étincelles jaillit à la
///   fermeture, ils tournent en s'effilochant à peine, puis un petit éclat.
/// rare (défis, ~3,6 s) : les anneaux se dissolvent entièrement en filaments d'énergie qui tourbillonnent,
///   une brèche s'ouvre et les extrémités se recourbent ; tout se resserre dans un flash et une onde de choc.
/// Ensuite, les anneaux reformés scintillent doucement.
///
/// Chaque anneau devient un ruban de filaments : une « colonne vertébrale » commune (somme de sinus de
/// fréquences entières, donc périodique, sans couture), plus une variation fine par filament. Le ruban
/// se pince et s'élargit le long du cercle, comme de la soie qui vrille. En fusion additive, les
/// filaments qui se croisent tirent vers le blanc : c'est l'aspect incandescent.
class FxSpec {
  const FxSpec({
    required this.rings,
    this.prism = false,
    this.nova = false,
    this.fire = false,
    this.rare = false,
    this.glitter = 0,
    this.aurora = false,
    this.waves,
    this.comets = 0,
  });

  final List<FxColors> rings;
  final bool prism, nova;

  /// Les étincelles montent comme d'un feu.
  final bool fire;

  /// Animation complète des défis ; sinon le rythme court des objectifs du jour.
  final bool rare;

  /// Pluie de paillettes après le flash : 1 à 4.
  final int glitter;

  /// Couleurs qui ondulent comme une aurore boréale.
  final bool aurora;

  /// Ondes de choc au flash.
  final int? waves;

  /// Comètes par anneau.
  final int comets;
}

class _Timeline {
  const _Timeline({
    required this.morphFrom,
    required this.morphTo,
    required this.swirlTo,
    required this.convergeTo,
    required this.solidOut,
    required this.solidIn,
    required this.flash,
    required this.peak,
    required this.spin,
    required this.spinTo,
  });

  final double morphFrom, morphTo, swirlTo, convergeTo, solidOut, solidIn, flash;

  /// Dispersion maximale des filaments (1 = anneaux entièrement dissous).
  final double peak;

  /// Tours supplémentaires pendant le tourbillon, et fin de l'accélération.
  final double spin, spinTo;
}

const _rare = _Timeline(morphFrom: 0.55, morphTo: 1.35, swirlTo: 3, convergeTo: 3.55, solidOut: 0.6, solidIn: 3.3, flash: 3.42, peak: 1, spin: 2.4, spinTo: 2.6);
const _classicTl = _Timeline(morphFrom: 0.75, morphTo: 1.1, swirlTo: 1.45, convergeTo: 1.85, solidOut: 0.9, solidIn: 1.6, flash: 1.75, peak: 0.42, spin: 1.2, spinTo: 1.8);

/// Instant du flash, pour caler l'apparition des textes.
double flashAt(bool rare) => (rare ? _rare : _classicTl).flash;

const _tau = math.pi * 2;
const _seg = 128;
const _draw = 0.7;
const _stagger = 0.09;

/// Épaisseur d'anneau (part de la taille du canvas) selon le nombre d'anneaux.
const _width = [0.0, 0.085, 0.075, 0.068, 0.056, 0.047, 0.04, 0.034];

final _rng = math.Random();
double _rand(double a, double b) => a + _rng.nextDouble() * (b - a);
double _clamp01(double v) => v.clamp(0.0, 1.0);
double _easeOutCubic(double x) => 1 - math.pow(1 - x, 3).toDouble();
double _easeInCubic(double x) => x * x * x;
double _easeInOutCubic(double x) => x < 0.5 ? 4 * x * x * x : 1 - math.pow(-2 * x + 2, 3) / 2;
double _smooth(double a, double b, double x) {
  final t = _clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

class _Term {
  _Term(this.k, this.a, this.w, this.p);
  final int k;
  double a;
  final double w, p;
}

class _Strand {
  _Strand({
    required this.terms,
    required this.spread,
    required this.phase,
    required this.gapJitter,
    required this.width,
    required this.alpha,
    required this.flare,
    required this.hueOff,
  });

  final List<_Term> terms;
  final double spread, phase, gapJitter, width, alpha, flare, hueOff;
}

class _Ring {
  _Ring({
    required this.r,
    required this.w,
    required this.dir,
    required this.fx,
    required this.hue,
    required this.spine,
    required this.twistK,
    required this.twistW,
    required this.gap,
    required this.strands,
  });

  final double r, w;
  final int dir;
  final FxColors fx;
  final double hue;
  final List<_Term> spine;
  final int twistK;
  final double twistW, gap;
  final List<_Strand> strands;
  bool popped = false;
}

class _Particle {
  _Particle(this.x, this.y, this.vx, this.vy, this.life, this.size, this.color, {this.star = false}) : max = life, tw = _rand(0, _tau);
  double x, y, vx, vy, life;
  final double max, size, tw;
  final Color color;

  /// Paillette en étoile à quatre branches.
  final bool star;
}

double _hueOf(Color c) {
  final r = c.r, g = c.g, b = c.b;
  final mx = math.max(r, math.max(g, b));
  final d = mx - math.min(r, math.min(g, b));
  if (d == 0) return 0;
  final h = mx == r ? ((g - b) / d) % 6 : (mx == g ? (b - r) / d + 2 : (r - g) / d + 4);
  return (h * 60 + 360) % 360;
}

List<_Term> _makeTerms(int count, int kMin, int kMax, double speed) {
  final raw = List.generate(
    count,
    (_) => _Term(
      (_rand(kMin.toDouble(), kMax + 1.0)).floor(),
      _rand(0.2, 0.6),
      _rand(0.5, 1) * speed * (_rng.nextBool() ? -1 : 1),
      _rand(0, _tau),
    ),
  );
  final total = raw.fold<double>(0, (s, x) => s + x.a);
  for (final x in raw) {
    x.a /= total;
  }
  return raw;
}

double _wave(List<_Term> terms, double a, double t) {
  var n = 0.0;
  for (final term in terms) {
    n += term.a * math.sin(term.k * a + term.w * t + term.p);
  }
  return n;
}

List<_Strand> _makeStrands(int count) {
  // Les extrémités d'un même ruban se recourbent du même côté, comme une volute de fumée.
  final curl = _rng.nextDouble() < 0.7 ? 1.0 : -1.0;
  return List.generate(
    count,
    (i) => _Strand(
      terms: _makeTerms(3, 3, 14, 2.4),
      // Réparti sur toute la largeur du ruban, du bord intérieur au bord extérieur.
      spread: ((i + _rand(0.2, 0.8)) / count) * 2 - 1,
      phase: _rand(-0.05, 0.05),
      gapJitter: _rand(-0.07, 0.07),
      width: _rand(0.45, 1.15),
      alpha: _rand(0.45, 1),
      flare: _rand(0.6, 1.3) * curl,
      hueOff: _rand(-40, 40),
    ),
  );
}

class RingFxEngine {
  RingFxEngine(this.spec, this.size, {this.onFlash}) : _tl = spec.rare ? _rare : _classicTl {
    final n = spec.rings.length;
    // De 1 à 7 anneaux : plus il y en a, plus ils sont fins, pour tenir dans le même cercle.
    final w = size * (n < _width.length ? _width[n] : _width.last);
    final r0 = size * (n == 1 ? 0.24 : (n <= 3 ? 0.29 : 0.31));
    _rings = List.generate(n, (i) {
      final fx = spec.rings[i];
      return _Ring(
        r: r0 - i * w * 1.22,
        w: w,
        dir: i.isOdd ? -1 : 1,
        fx: fx,
        hue: _hueOf(fx.color),
        spine: _makeTerms(4, 2, 5, 1.6),
        twistK: _rand(3, 6).floor(),
        twistW: _rand(1, 2) * (i.isOdd ? -1 : 1),
        gap: _rand(0.26, 0.38),
        // Le nombre total de filaments reste à peu près constant : même coût quel que soit le nombre d'anneaux.
        strands: _makeStrands(math.max(14, math.min(40, (90 / n).round()))),
      );
    });
    if (spec.nova) {
      for (var i = 0; i < 80; i++) {
        _stars.add([_rand(-0.5, 0.5) * size, _rand(-0.5, 0.5) * size, _rand(0.4, 1.4), _rand(0, _tau)]);
      }
    }
  }

  final FxSpec spec;
  final double size;
  final VoidCallback? onFlash;
  final _Timeline _tl;
  late final List<_Ring> _rings;
  final List<List<double>> _stars = [];
  List<_Particle> _particles = [];
  bool _flashed = false;

  /// Comètes déjà éclatées.
  final _burst = <String>{};
  final _pts = Float32List((_seg + 1) * 2);
  final _spineAt = Float32List(_seg + 1);
  final _pinchAt = Float32List(_seg + 1);

  void reset() {
    _particles = [];
    _flashed = false;
    _burst.clear();
    for (final r in _rings) {
      r.popped = false;
    }
  }

  /// Dessine une image à l'instant t (secondes). `still` : image fixe sans particules.
  void render(Canvas canvas, double t, double dt, {bool still = false}) {
    final half = size / 2;
    canvas.save();
    canvas.translate(half, half);
    // Tampon isolé : la fusion additive ne s'applique qu'entre les éléments de l'animation.
    canvas.saveLayer(Rect.fromLTWH(-half, -half, size, size), Paint());

    final amp = _amplitude(t);
    final solid = _solidity(t);

    if (spec.nova) _drawStars(canvas, t);
    for (final ring in _rings) {
      _drawBloom(canvas, ring, t, math.max(amp, solid * 0.55));
    }
    for (var i = 0; i < _rings.length; i++) {
      final ring = _rings[i];
      final rot = ring.dir * (0.45 * t + math.pi * _tl.spin * _smooth(0.45, _tl.spinTo, t));
      if (amp > 0.004) _drawStrands(canvas, ring, i, t, amp, rot, still ? 0 : dt);
      _drawSolid(canvas, ring, i, t, still ? 1 : solid, still);
    }
    if (!still) {
      _drawComets(canvas, t, dt);
      _drawFlash(canvas, t);
      _stepParticles(canvas, t, dt);
    }
    canvas.restore();
    canvas.restore();
  }

  /// Amplitude des filaments : 0 = anneau net, 1 = pleine dispersion.
  double _amplitude(double t) {
    final swirl = _tl.swirlTo - _tl.morphTo;
    if (t < _tl.morphFrom) return 0;
    if (t < _tl.morphTo) return _tl.peak * _easeInOutCubic((t - _tl.morphFrom) / (_tl.morphTo - _tl.morphFrom));
    if (t < _tl.swirlTo) return _tl.peak * (1 + 0.1 * math.sin((_tau * 1.5 * (t - _tl.morphTo)) / swirl));
    if (t < _tl.convergeTo) return _tl.peak * (1 - _easeInCubic((t - _tl.swirlTo) / (_tl.convergeTo - _tl.swirlTo)));
    return 0.045 + 0.02 * math.sin(t * 2.2);
  }

  /// Opacité de l'anneau plein : il s'efface quand les filaments prennent le relais, puis revient.
  double _solidity(double t) {
    // Animation classique : les filaments restent légers, l'anneau ne s'efface qu'à moitié.
    final floor = _tl.peak < 1 ? 0.45 : 0.0;
    if (t < _tl.solidOut) return 1;
    if (t < _tl.solidOut + 0.45) return 1 - (1 - floor) * _easeInOutCubic((t - _tl.solidOut) / 0.45);
    if (t < _tl.solidIn) return floor;
    if (t < _tl.solidIn + 0.4) return floor + (1 - floor) * _easeOutCubic((t - _tl.solidIn) / 0.4);
    return 1;
  }

  Color _color(_Ring ring, int i, double t, [double hueOff = 0, double light = 62]) {
    if (spec.prism) return HSLColor.fromAHSL(1, (ring.hue + i * 40 + hueOff + t * 90) % 360, 1, light / 100).toColor();
    // Aurore : la teinte ondule autour de celle de l'anneau, sans quitter sa famille de couleurs.
    if (spec.aurora) {
      final h = (ring.hue + 32 * math.sin(t * 1.4 + i * 0.7) + hueOff * 0.3 + 360) % 360;
      return HSLColor.fromAHSL(1, h, 1, (light + 4) / 100).toColor();
    }
    return ring.fx.color;
  }

  Paint _p(Color c, double alpha, {double? width, bool additive = true, bool fill = false}) {
    final p = Paint()
      ..color = c.withValues(alpha: alpha.clamp(0.0, 1.0))
      ..blendMode = additive ? BlendMode.plus : BlendMode.srcOver
      ..isAntiAlias = true;
    if (!fill) {
      p
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = width ?? 1;
    }
    return p;
  }

  void _drawStars(Canvas canvas, double t) {
    for (final s in _stars) {
      final a = 0.2 + 0.3 * (0.5 + 0.5 * math.sin(s[3] + t * 2.5));
      canvas.drawRect(Rect.fromLTWH(s[0], s[1], s[2], s[2]), _p(Colors.white, a, fill: true));
    }
  }

  void _drawBloom(Canvas canvas, _Ring ring, double t, double strength) {
    if (strength <= 0.01) return;
    final base = spec.prism ? HSLColor.fromAHSL(1, (ring.hue + t * 90) % 360, 1, 0.6).toColor() : ring.fx.glow;
    final rect = Rect.fromCircle(center: Offset.zero, radius: ring.r * 1.4);
    // Dégradé de r×0,7 à r×1,4 : transparent à l'intérieur, halo au milieu, transparent dehors.
    final shader = RadialGradient(
      colors: [base.withValues(alpha: 0), base.withValues(alpha: 0), base.withValues(alpha: 0.09 * strength), base.withValues(alpha: 0)],
      stops: const [0, 0.5, 0.71, 1],
    ).createShader(rect);
    canvas.drawRect(
      Rect.fromCenter(center: Offset.zero, width: ring.r * 3.2, height: ring.r * 3.2),
      Paint()
        ..shader = shader
        ..blendMode = BlendMode.plus,
    );
  }

  void _drawSolid(Canvas canvas, _Ring ring, int i, double t, double solid, bool still) {
    final p = still ? 1.0 : _easeOutCubic(_clamp01((t - i * _stagger) / _draw));
    if (p <= 0) return;

    // Piste sombre, visible pendant le tracé.
    if (p < 1) canvas.drawCircle(Offset.zero, ring.r, _p(ring.fx.glow, 0.16, width: ring.w));
    if (solid <= 0.01) return;

    const start = -math.pi / 2;
    final sweep = _tau * p;
    final rect = Rect.fromCircle(center: Offset.zero, radius: ring.r);
    final color = _color(ring, i, t);
    void arc(Paint paint) => canvas.drawArc(rect, start, sweep, false, paint);

    // Halo, corps net (sans fusion, pour garder la couleur pure), puis un liseré clair.
    arc(_p(color, 0.12 * solid, width: ring.w * 1.6));
    arc(_p(color, solid, width: ring.w, additive: false));
    arc(_p(ring.fx.hot, 0.22 * solid, width: ring.w * 0.22));

    // Tête incandescente pendant le tracé, gerbe d'étincelles à la fermeture.
    if (!still && p < 1) {
      final end = start + sweep;
      final hx = ring.r * math.cos(end), hy = ring.r * math.sin(end);
      final rr = ring.w * 1.5;
      canvas.drawCircle(
        Offset(hx, hy),
        rr,
        Paint()
          ..shader = RadialGradient(colors: [ring.fx.hot.withValues(alpha: 0.9), ring.fx.hot.withValues(alpha: 0)])
              .createShader(Rect.fromCircle(center: Offset(hx, hy), radius: rr))
          ..blendMode = BlendMode.plus,
      );
    }
    if (!still && p >= 0.999 && !ring.popped) {
      ring.popped = true;
      for (var k = 0; k < 28; k++) {
        final a = _rand(0, _tau);
        final v = _rand(50, 230);
        _spawn(0, -ring.r, math.cos(a) * v, math.sin(a) * v, _rand(0.5, 1.2), k % 3 != 0 ? ring.fx.hot : color);
      }
    }
  }

  void _drawStrands(Canvas canvas, _Ring ring, int i, double t, double amp, double rot, double dt) {
    final r = ring.r, w = ring.w;
    final pts = _pts;
    final tailTo = (_seg * 0.1).floor();
    final headFrom = (_seg * 0.86).floor();
    final radial = w * 0.6 * math.min(1.0, r / (w * 3.6));
    final baseSweep = _tau - amp * ring.gap;
    for (var j = 0; j <= _seg; j++) {
      final a = (baseSweep * j) / _seg;
      _spineAt[j] = _wave(ring.spine, a, t) * radial;
      // Le ruban se pince puis s'élargit : les filaments se resserrent en nœuds lumineux.
      _pinchAt[j] = 0.3 + 0.7 * math.cos(ring.twistK * a + ring.twistW * t).abs();
    }

    for (var k = 0; k < ring.strands.length; k++) {
      final s = ring.strands[k];
      final sweep = _tau - amp * (ring.gap + s.gapJitter);
      final body = Path();
      final ends = Path();
      for (var j = 0; j <= _seg; j++) {
        final x = j / _seg;
        final a = sweep * x;
        final fine = _wave(s.terms, a, t);
        final flare = x > 0.84 ? math.pow((x - 0.84) / 0.16, 2).toDouble() : 0.0;
        final rr = r + amp * (_spineAt[j] + s.spread * w * 0.55 * _pinchAt[j] + fine * w * 0.2 + flare * s.flare * w * 1.05);
        final th = -math.pi / 2 + rot + s.phase + a + amp * flare * s.flare * 0.1;
        final px = rr * math.cos(th), py = rr * math.sin(th);
        pts[j * 2] = px;
        pts[j * 2 + 1] = py;
        if (j == 0) {
          body.moveTo(px, py);
        } else {
          body.lineTo(px, py);
        }
        if (j == 0 || j == headFrom) {
          ends.moveTo(px, py);
        } else if (j <= tailTo || j > headFrom) {
          ends.lineTo(px, py);
        }
      }

      final color = _color(ring, i, t, s.hueOff);
      // Halo : un filament sur trois suffit, les traits larges sont les plus coûteux à peindre.
      if (k % 3 == 0) canvas.drawPath(body, _p(color, 0.11 * amp * s.alpha, width: s.width * 8));
      canvas.drawPath(body, _p(color, math.min(1, 0.36 * amp * s.alpha), width: s.width));
      // Extrémités chauffées à blanc, comme la tête d'un anneau.
      canvas.drawPath(ends, _p(ring.fx.hot, 0.32 * amp * s.alpha, width: s.width * 1.1));

      // Poussière d'étoiles arrachée aux filaments.
      if (dt > 0 && amp > 0.35 && _rng.nextDouble() < dt * 60 * (spec.fire ? 0.2 : 0.09)) {
        final j = _rng.nextInt(_seg);
        final px = pts[j * 2], py = pts[j * 2 + 1];
        final len = math.sqrt(px * px + py * py);
        final l = len == 0 ? 1.0 : len;
        final tx = (-py / l) * ring.dir, ty = (px / l) * ring.dir;
        final vt = _rand(30, 110), vr = _rand(5, 60);
        _spawn(px, py, tx * vt + (px / l) * vr, ty * vt + (py / l) * vr, _rand(0.7, 1.9), _rng.nextBool() ? ring.fx.hot : color);
      }
    }
  }

  void _drawFlash(Canvas canvas, double t) {
    final nova = spec.nova;
    final rare = spec.rare;
    final outer = _rings.first;
    final flash = _tl.flash;

    if (t >= flash && !_flashed) {
      _flashed = true;
      onFlash?.call();
      _glitterBurst();
      final count = nova ? 110 : (rare ? 55 : 22);
      for (final ring in _rings) {
        for (var k = 0; k < count; k++) {
          final a = _rand(0, _tau);
          final v = _rand(rare ? 140 : 80, nova ? 560 : (rare ? 440 : 260));
          _spawn(ring.r * math.cos(a), ring.r * math.sin(a), math.cos(a) * v, math.sin(a) * v, _rand(0.6, 1.6),
              k.isOdd ? ring.fx.hot : _color(ring, 0, t));
        }
      }
    }

    final f = math.exp(-math.pow((t - flash) / 0.09, 2)) * (rare ? 1 : 0.35);
    if (f > 0.01) {
      final radius = outer.r * (nova ? 2.2 : 1.4);
      canvas.drawCircle(
        Offset.zero,
        radius,
        Paint()
          ..shader = RadialGradient(
            colors: [
              Colors.white.withValues(alpha: ((nova ? 1 : 0.8) * f).clamp(0.0, 1.0)),
              outer.fx.hot.withValues(alpha: (0.35 * f).clamp(0.0, 1.0)),
              Colors.white.withValues(alpha: 0),
            ],
            stops: const [0, 0.5, 1],
          ).createShader(Rect.fromCircle(center: Offset.zero, radius: radius))
          ..blendMode = BlendMode.plus,
      );
    }

    final waves = spec.waves != null
        ? const [0.0, 0.15, 0.3, 0.45].take(spec.waves!).toList()
        : (nova ? const [0.0, 0.14, 0.3] : (rare ? const [0.0] : const <double>[]));
    _glitterRain(t);
    for (var k = 0; k < waves.length; k++) {
      final x = (t - flash - waves[k]) / 0.75;
      if (x <= 0 || x >= 1) continue;
      final c = k == 0 ? outer.fx.hot : _rings[math.min(k, _rings.length - 1)].fx.glow;
      canvas.drawCircle(Offset.zero, outer.r * (1 + 1.9 * _easeOutCubic(x)), _p(c, 0.6 * (1 - x), width: 4 * (1 - x) + 0.5));
    }
  }

  /// Comètes : des têtes incandescentes foncent autour de chaque anneau en accélérant, avec une traînée
  /// qui s'effile, lâchent des étincelles dans leur sillage, puis éclatent au flash.
  void _drawComets(Canvas canvas, double t, double dt) {
    final n = spec.comets;
    final flash = _tl.flash;
    if (n == 0 || t < 0.35 || t > flash + 0.05) return;
    final fade = math.min(1.0, (t - 0.35) / 0.3) * (t > flash - 0.15 ? math.max(0.0, (flash + 0.05 - t) / 0.2) : 1.0);
    const tail = 22;
    for (var i = 0; i < _rings.length; i++) {
      final ring = _rings[i];
      // L'angle accélère : un tour et quart par seconde au départ, beaucoup plus vite avant le flash.
      final base = ring.dir * _tau * (1.25 * t + 0.35 * t * t) + i * 0.6 - math.pi / 2;
      for (var c = 0; c < n; c++) {
        final head = base + (c * _tau) / n;
        for (var k = tail; k >= 0; k--) {
          final a = head - ring.dir * k * 0.055;
          final f = 1 - k / tail;
          canvas.drawCircle(
            Offset(ring.r * math.cos(a), ring.r * math.sin(a)),
            math.max(0.6, ring.w * 0.55 * f),
            _p(k < 3 ? ring.fx.hot : ring.fx.color, fade * f * f * 0.85, fill: true),
          );
        }
        final hx = ring.r * math.cos(head), hy = ring.r * math.sin(head);
        final rr = ring.w * 2.2;
        canvas.drawCircle(
          Offset(hx, hy),
          rr,
          Paint()
            ..shader = RadialGradient(colors: [ring.fx.hot.withValues(alpha: 0.95 * fade), ring.fx.hot.withValues(alpha: 0)])
                .createShader(Rect.fromCircle(center: Offset(hx, hy), radius: rr))
            ..blendMode = BlendMode.plus,
        );
        if (dt > 0 && _rng.nextDouble() < dt * 40) {
          final tx = -math.sin(head) * ring.dir, ty = math.cos(head) * ring.dir;
          final v = _rand(20, 90);
          _spawn(hx, hy, -tx * v + _rand(-20, 20), -ty * v + _rand(-20, 20), _rand(0.4, 1), _rng.nextBool() ? ring.fx.hot : ring.fx.color);
        }
        // Au flash, chaque comète éclate en gerbe.
        if (t >= flash - 0.02 && _burst.add('$i-$c')) {
          for (var k = 0; k < 26; k++) {
            final a = _rand(0, _tau);
            final v = _rand(80, 300);
            _spawn(hx, hy, math.cos(a) * v, math.sin(a) * v, _rand(0.5, 1.3), k.isOdd ? ring.fx.hot : ring.fx.color);
          }
        }
      }
    }
  }

  void _spawn(double x, double y, double vx, double vy, double life, Color color, {bool star = false}) {
    if (_particles.length > 1100) return;
    _particles.add(_Particle(x, y, vx, vy, life, star ? _rand(1.6, 3.6) : _rand(0.6, 2.1), color, star: star));
  }

  /// Au flash, une nuée de paillettes en étoile s'ouvre autour des anneaux.
  void _glitterBurst() {
    final g = spec.glitter;
    if (g == 0) return;
    final outer = _rings.first;
    for (var k = 0; k < g * 45; k++) {
      final a = _rand(0, _tau);
      final d = outer.r * _rand(0.3, 1.6);
      final v = _rand(10, 40 + g * 25.0);
      final ring = _rings[k % _rings.length];
      _spawn(math.cos(a) * d, math.sin(a) * d, math.cos(a) * v, math.sin(a) * v, _rand(1.2, 2.6), k % 3 != 0 ? Colors.white : ring.fx.hot, star: true);
    }
  }

  /// Après le flash, les paillettes continuent de tomber doucement, plus denses à chaque palier.
  void _glitterRain(double t) {
    final g = spec.glitter;
    final since = t - _tl.flash;
    if (g == 0 || since < 0 || since > 2.4 || _rng.nextDouble() > g * 0.18) return;
    final half = size / 2;
    final ring = _rings[_rng.nextInt(_rings.length)];
    _spawn(_rand(-half, half) * 0.9, _rand(-half, -half * 0.2), _rand(-8, 8), _rand(14, 40), _rand(1.4, 2.8),
        _rng.nextDouble() < 0.6 ? Colors.white : ring.fx.hot, star: true);
  }

  void _stepParticles(Canvas canvas, double t, double dt) {
    final drag = math.exp(-1.9 * dt);
    final alive = <_Particle>[];
    for (final p in _particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vx *= drag;
      p.vy *= drag;
      if (spec.fire) p.vy -= 70 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      alive.add(p);
      final a = math.pow(p.life / p.max, 0.7) * (0.55 + 0.45 * math.sin(p.tw + t * 14));
      final paint = _p(p.color, a.toDouble(), fill: true);
      if (p.star) {
        // Étoile à quatre branches qui scintille et tourne doucement.
        final s = p.size * (0.6 + 0.4 * math.sin(p.tw + t * 9));
        final r = p.tw + t * 1.5;
        final c = math.cos(r) * s * 2.2, d = math.sin(r) * s * 2.2;
        final line = _p(p.color, a.toDouble(), width: 0.7);
        canvas.drawLine(Offset(p.x + c, p.y + d), Offset(p.x - c, p.y - d), line);
        canvas.drawLine(Offset(p.x - d, p.y + c), Offset(p.x + d, p.y - c), line);
        canvas.drawCircle(Offset(p.x, p.y), s * 0.45, paint);
      } else if (p.size < 1.4) {
        canvas.drawRect(Rect.fromCenter(center: Offset(p.x, p.y), width: p.size, height: p.size), paint);
      } else {
        canvas.drawCircle(Offset(p.x, p.y), p.size / 2, paint);
      }
    }
    _particles = alive;
  }
}
