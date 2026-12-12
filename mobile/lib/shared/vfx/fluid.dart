import 'dart:math' as math;
import 'dart:typed_data';

/// Petit simulateur de fluide (méthode « stable fluids » de Jos Stam) pour la fumée : une grille de vitesses,
/// advection semi-lagrangienne, projection (le fluide ne se comprime pas, d'où les volutes), et un
/// renforcement de la vorticité qui entretient les petits tourbillons que la grille gommerait.
/// La densité vit sur une grille deux fois plus fine que les vitesses : les filaments restent nets.
/// Unités : cellules de la grille des vitesses, secondes. Même algorithme que le web (vfx/fluid.ts).
///
/// Fluidité : on ne calcule que dans une couronne ([region]) où la fumée peut aller ; ailleurs tout reste à
/// zéro. La pression repart de celle de l'image précédente : quelques itérations suffisent.
class Fluid {
  Fluid(this.n, this.m)
      : _u = Float32List(n * n),
        _v = Float32List(n * n),
        _u0 = Float32List(n * n),
        _v0 = Float32List(n * n),
        _p = Float32List(n * n),
        _div = Float32List(n * n),
        _w = Float32List(n * n),
        d = Float32List(m * m),
        _d0 = Float32List(m * m) {
    _cells = _ring(n, 0, n / 2 - 2);
    dense = _ring(m, 0, m / 2 - 2);
  }

  /// Côté de la grille des vitesses, puis de la grille de densité (multiple de n).
  final int n, m;

  /// Densité, sur la grille fine (m × m).
  Float32List d;
  Float32List _d0;
  final Float32List _u, _v, _u0, _v0, _p, _div, _w;
  late Int32List _cells;

  /// Pixels de densité calculés (aussi lus par le rendu).
  late Int32List dense;

  /// Limite les calculs à une couronne (rayons en cellules de la grille des vitesses, autour du centre).
  void region(double inner, double outer) {
    final s = m / n;
    outer = math.min(outer, n / 2 - 3);
    _cells = _ring(n, math.max(0, inner), outer);
    dense = _ring(m, math.max(0, inner * s), outer * s);
  }

  /// Pousse le fluide autour de (x, y) (cellules) : impulsion gaussienne de rayon r.
  void push(double x, double y, double r, double fx, double fy) {
    final r2 = r * r;
    final x0 = math.max(1, (x - 2 * r).floor()), x1 = math.min(n - 2, (x + 2 * r).ceil());
    final y0 = math.max(1, (y - 2 * r).floor()), y1 = math.min(n - 2, (y + 2 * r).ceil());
    for (var j = y0; j <= y1; j++) {
      for (var i = x0; i <= x1; i++) {
        final g = math.exp(-((i - x) * (i - x) + (j - y) * (j - y)) / r2);
        if (g < 0.01) continue;
        _u[j * n + i] += fx * g;
        _v[j * n + i] += fy * g;
      }
    }
  }

  /// Dépose de la fumée autour de (x, y) (en cellules de la grille des vitesses).
  void inject(double x, double y, double r, double amount) {
    final s = m / n;
    final cx = x * s, cy = y * s, rr = r * s, r2 = rr * rr;
    final x0 = math.max(1, (cx - 2 * rr).floor()), x1 = math.min(m - 2, (cx + 2 * rr).ceil());
    final y0 = math.max(1, (cy - 2 * rr).floor()), y1 = math.min(m - 2, (cy + 2 * rr).ceil());
    for (var j = y0; j <= y1; j++) {
      for (var i = x0; i <= x1; i++) {
        final g = math.exp(-((i - cx) * (i - cx) + (j - cy) * (j - cy)) / r2);
        if (g < 0.01) continue;
        final k = j * m + i;
        d[k] = math.min(3, d[k] + amount * g);
      }
    }
  }

  /// Avance d'un pas : tourbillons, advection des vitesses, incompressibilité, advection de la fumée.
  void step(double dt, double vorticity, double damping, double fade) {
    _confine(dt, vorticity);
    _u0.setAll(0, _u);
    _v0.setAll(0, _v);
    _advectVelocity(dt);
    _project(8);
    final keep = math.exp(-damping * dt);
    for (var k = 0; k < _u.length; k++) {
      _u[k] *= keep;
      _v[k] *= keep;
    }
    _advectDensity(dt, math.exp(-fade * dt));
  }

  /// Renforce la vorticité : chaque tourbillon est relancé dans son propre sens.
  void _confine(double dt, double eps) {
    final cells = _cells;
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      _w[k] = (_v[k + 1] - _v[k - 1] - (_u[k + n] - _u[k - n])) * 0.5;
    }
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      final gx = (_w[k + 1].abs() - _w[k - 1].abs()) * 0.5;
      final gy = (_w[k + n].abs() - _w[k - n].abs()) * 0.5;
      final len = math.sqrt(gx * gx + gy * gy) + 1e-5;
      _u[k] += eps * dt * (gy / len) * _w[k];
      _v[k] -= eps * dt * (gx / len) * _w[k];
    }
  }

  void _advectVelocity(double dt) {
    final cells = _cells;
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      final x = (k % n) - dt * _u0[k];
      final y = (k ~/ n) - dt * _v0[k];
      _u[k] = _sample(_u0, n, x, y);
      _v[k] = _sample(_v0, n, x, y);
    }
  }

  /// Retire la part compressible des vitesses (Jacobi sur la pression, repartant de la précédente).
  void _project(int iterations) {
    final cells = _cells;
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      _div[k] = -0.5 * (_u[k + 1] - _u[k - 1] + _v[k + n] - _v[k - n]);
    }
    for (var it = 0; it < iterations; it++) {
      for (var c = 0; c < cells.length; c++) {
        final k = cells[c];
        _p[k] = (_div[k] + _p[k - 1] + _p[k + 1] + _p[k - n] + _p[k + n]) * 0.25;
      }
    }
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      _u[k] -= 0.5 * (_p[k + 1] - _p[k - 1]);
      _v[k] -= 0.5 * (_p[k + n] - _p[k - n]);
    }
  }

  void _advectDensity(double dt, double keep) {
    final s = n / m;
    final src = d, dst = _d0, cells = dense;
    for (var c = 0; c < cells.length; c++) {
      final k = cells[c];
      final i = k % m, j = k ~/ m;
      // Vitesse lue sur la grille grossière, au centre de la cellule fine.
      final gx = (i + 0.5) * s - 0.5, gy = (j + 0.5) * s - 0.5;
      final x = i - dt * _sample(_u, n, gx, gy) / s;
      final y = j - dt * _sample(_v, n, gx, gy) / s;
      dst[k] = _sample(src, m, x, y) * keep;
    }
    _d0 = src;
    d = dst;
  }

  /// Indices des cellules d'une grille g × g comprises dans la couronne [inner, outer] autour du centre.
  static Int32List _ring(int g, double inner, double outer) {
    final out = <int>[];
    final c = g / 2;
    for (var j = 2; j < g - 2; j++) {
      for (var i = 2; i < g - 2; i++) {
        final dx = i + 0.5 - c, dy = j + 0.5 - c;
        final r = math.sqrt(dx * dx + dy * dy);
        if (r >= inner && r <= outer) out.add(j * g + i);
      }
    }
    return Int32List.fromList(out);
  }
}

/// Lecture bilinéaire d'un champ n × n, bornée aux bords.
double _sample(Float32List f, int n, double x, double y) {
  x = x < 0 ? 0 : (x > n - 1.001 ? n - 1.001 : x);
  y = y < 0 ? 0 : (y > n - 1.001 ? n - 1.001 : y);
  final i = x.toInt(), j = y.toInt();
  final a = x - i, b = y - j;
  final k = j * n + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + n] * (1 - a) + f[k + n + 1] * a) * b;
}
