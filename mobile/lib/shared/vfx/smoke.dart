import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'core.dart';
import 'fluid.dart';
import 'scene.dart';

const _start = top + 0.45;
const _from = 0.12;
const _draw = 0.9;

/// Grille des vitesses (la fumée vit sur une grille deux fois plus fine).
const _n = 128;
const _m = _n * 2;

/// Côté de la zone simulée, en part de la taille de la scène.
const _span = 1.15;

/// Fumée (défis de la semaine) : une tête incandescente fait le tour et entraîne derrière elle un vrai
/// fluide (voir fluid.dart) ; la fumée s'enroule en volutes, s'effiloche en filaments, puis se dissipe
/// lentement. Ensuite, quelques bouffées l'entretiennent, plus discrètes. Même scène que le web.
class SmokeScene implements Scene {
  SmokeScene(this.kit, this.stops) {
    _cell = kit.s * _span / _n;
    _ring = kit.s * 0.3 / _cell;
    // La fumée ne s'éloigne guère de l'anneau : inutile de calculer au centre ni dans les coins.
    _fluid.region(_ring - 16, _ring + 27);
    // Teinte de chaque pixel selon son angle (couleur, puis blanc chaud), calculée une fois.
    for (var j = 0; j < _m; j++) {
      for (var i = 0; i < _m; i++) {
        final a = math.atan2(j - _m / 2, i - _m / 2);
        final c = paletteAt(stops, _around(a));
        final o = (j * _m + i) * 6;
        _tone
          ..[o] = (c.color.r * 255).round()
          ..[o + 1] = (c.color.g * 255).round()
          ..[o + 2] = (c.color.b * 255).round()
          ..[o + 3] = (c.hot.r * 255).round()
          ..[o + 4] = (c.hot.g * 255).round()
          ..[o + 5] = (c.hot.b * 255).round();
      }
    }
    for (var q = 0; q <= 300; q++) {
      final d = q / 100;
      // Courbe contrastée (sans saturer) : les filaments se détachent des creux plus sombres.
      _alphaLut[q] = math.pow(clamp01(d / 0.9), 1.15).toDouble();
      // Couleur saturée ; le blanc chaud n'apparaît que là où la fumée est très épaisse.
      _hotLut[q] = smoothstep(1.2, 2.6, d) * 0.55;
    }
    for (final s in stops) {
      glowSprite(s.color);
      glowSprite(s.hot, 0.3);
    }
  }

  final Kit kit;
  final List<FxColors> stops;
  @override
  final double hitAt = _from + _draw;
  @override
  final double textAt = _from + _draw + 0.15;
  final _fluid = Fluid(_n, _m);
  late final double _cell, _ring;
  double _last = _start;
  double _debt = 0;
  final _tone = Uint8List(_m * _m * 6);
  final _alphaLut = Float32List(301);
  final _hotLut = Float32List(301);
  final _pixels = Uint8List(_m * _m * 4);
  ui.Image? _image;
  bool _decoding = false;

  /// Temps à simuler en attente, et simulation une image sur deux sur les appareils lents.
  double _pending = 0;
  bool _slow = false;
  int _frameNo = 0;

  /// Coût moyen d'un pas de simulation (ms), mesuré après les premiers pas.
  double _cost = 0;
  int _steps = 0;
  final _clock = Stopwatch();

  @override
  void render(Canvas canvas, double t, double dt) {
    final u = clamp01((t - _from) / _draw);
    final head = _start + tau * easeOutCubic(u * 0.85 + u * u * 0.15);
    if (t >= _from && u < 1) _trail(_last, head);
    _last = head;
    if (dt > 0) {
      _stir(t, dt);
      _pending += dt;
      // Sur un appareil lent, la fumée (qui bouge lentement) est simulée une image sur deux, à pas doublé ;
      // la tête et l'affichage restent à pleine cadence.
      if (!_slow || _frameNo++ % 2 == 0) {
        // Pleine densité pendant le tracé, puis la fumée se dissipe ; un peu reste, entretenu.
        final fade = t < hitAt + 1 ? 0.05 : 1.25;
        _clock
          ..reset()
          ..start();
        _fluid.step(math.min(_pending, 1 / 20), 14, 1.1, fade);
        _pending = 0;
        final spent = _clock.elapsedMicroseconds / 1000;
        if (++_steps > 6) {
          _cost = _cost == 0 ? spent : _cost * 0.8 + spent * 0.2;
          _slow = _slow ? _cost > 2.5 : _cost > 4;
        }
      }
    }
    _paint(canvas);

    // Tête incandescente pendant le tracé.
    final fade = u < 1 ? clamp01((t - _from) / 0.1) : 1 - clamp01((t - hitAt) / 0.3);
    if (fade > 0) {
      final r = _ring * _cell;
      final tone = paletteAt(stops, _around(head));
      for (var s = 7; s >= 0; s--) {
        final a = head - s * 0.05, g = 1 - s / 8;
        final x = kit.cx + r * math.cos(a), y = kit.cy + r * math.sin(a);
        blit(canvas, glowSprite(tone.color), x, y, kit.s * 0.2 * (0.5 + 0.5 * g), 0.4 * g * fade);
        blit(canvas, glowSprite(tone.hot, 0.3), x, y, kit.s * 0.11 * g, 0.85 * g * fade);
      }
    }
  }

  /// La tête dépose de la fumée et entraîne le fluide dans sa course, tout le long de l'arc parcouru.
  void _trail(double from, double to) {
    const c = _n / 2;
    final step = 0.8 / _ring;
    for (var a = from; a < to; a += step) {
      final x = c + _ring * math.cos(a), y = c + _ring * math.sin(a);
      // Sens de la course (horaire) et normale vers l'extérieur.
      final tx = -math.sin(a), ty = math.cos(a);
      // Beaucoup de petits dépôts d'intensité inégale sur toute la largeur de la bande : le courant les étire
      // ensuite en filaments, d'où l'aspect fibreux de la vraie fumée.
      for (var b = 0; b < 7; b++) {
        final o = rand(-6, 6);
        _fluid.inject(x + math.cos(a) * o + rand(-0.6, 0.6), y + math.sin(a) * o + rand(-0.6, 0.6), rand(1, 2.4), rand(0.06, 0.26) * (1 - o.abs() / 9));
      }
      // Entraînée par la tête, et bousculée en travers : de petits remous, pas de grandes boucles.
      final along = rand(8, 16);
      _fluid.push(x, y, 3, tx * along, ty * along);
      final o = rand(-3, 3), out = rand(-30, 30);
      _fluid.push(x + math.cos(a) * o, y + math.sin(a) * o, 1.6, math.cos(a) * out - tx * out * 0.3, math.sin(a) * out - ty * out * 0.3);
    }
  }

  /// Remous : beaucoup de petites poussées dans la bande et un léger gonflement ; après coup, de la fumée fraîche.
  void _stir(double t, double dt) {
    const c = _n / 2;
    for (var i = 0; i < 14; i++) {
      final a = rand(0, tau), r = _ring + rand(-8, 10), ang = rand(0, tau), f = rand(10, 32);
      const out = 5.0;
      _fluid.push(c + r * math.cos(a), c + r * math.sin(a), rand(1.4, 2.6), math.cos(ang) * f + math.cos(a) * out, math.sin(ang) * f + math.sin(a) * out);
    }
    if (t > hitAt + 1.2) {
      _debt += dt * 40;
      while (_debt >= 1) {
        _debt -= 1;
        final a = rand(0, tau), r = _ring + rand(-2, 2);
        _fluid.inject(c + r * math.cos(a), c + r * math.sin(a), rand(1, 2.2), rand(0.06, 0.16));
      }
    }
  }

  /// Densité → image (teinte de l'anneau, blanc chaud là où la fumée est épaisse), puis une lueur douce.
  /// L'image est préparée en tâche de fond ; on affiche la dernière prête.
  void _paint(Canvas canvas) {
    if (!_decoding) {
      final d = _fluid.d, px = _pixels, cells = _fluid.dense;
      for (var c = 0; c < cells.length; c++) {
        final k = cells[c];
        final q = math.min(300, (d[k] * 100).toInt());
        final o = k * 4;
        if (q <= 0) {
          px[o] = px[o + 1] = px[o + 2] = px[o + 3] = 0;
          continue;
        }
        final h = _hotLut[q], a = _alphaLut[q], t6 = k * 6;
        // Pixels prémultipliés : la couleur est déjà multipliée par son opacité.
        px[o] = ((_tone[t6] + (_tone[t6 + 3] - _tone[t6]) * h) * a).round();
        px[o + 1] = ((_tone[t6 + 1] + (_tone[t6 + 4] - _tone[t6 + 1]) * h) * a).round();
        px[o + 2] = ((_tone[t6 + 2] + (_tone[t6 + 5] - _tone[t6 + 2]) * h) * a).round();
        px[o + 3] = (a * 255).round();
      }
      _decoding = true;
      ui.decodeImageFromPixels(px, _m, _m, ui.PixelFormat.rgba8888, (img) {
        _image?.dispose();
        _image = img;
        _decoding = false;
      });
    }

    final img = _image;
    if (img == null) return;
    final l = kit.s * _span;
    final dst = Rect.fromCenter(center: Offset(kit.cx, kit.cy), width: l, height: l);
    final src = Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble());
    canvas.drawImageRect(img, src, dst, Paint()..filterQuality = FilterQuality.low);
    // Lueur : la même fumée, très floue, en fusion additive.
    canvas.drawImageRect(
      img,
      src,
      dst,
      Paint()
        ..blendMode = BlendMode.plus
        ..color = const Color.fromRGBO(255, 255, 255, 0.85)
        ..imageFilter = ui.ImageFilter.blur(sigmaX: l / 45, sigmaY: l / 45),
    );
  }
}

/// Position dans la palette selon l'angle : aller puis retour autour de l'anneau, sans couture au départ.
double _around(double a) => 1 - (2 * ((((a - _start) % tau) + tau) % tau / tau) - 1).abs();
