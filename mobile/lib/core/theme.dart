import 'dart:ui';

import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';

/// Design system : inspiré d'Apple Fitness (iOS, thème sombre). Reprend à l'identique
/// les variables CSS du web (styles.scss).
class C {
  C._();

  // Surfaces iOS
  static const bg = Color(0xFF000000);
  static const surface = Color(0xFF1C1C1E);
  static const surface2 = Color(0xFF2C2C2E);
  static const surface3 = Color(0xFF3A3A3C);
  static const separator = Color(0x99545458);
  static const hairline = Color(0x59545458);

  // Encres texte
  static const text = Color(0xFFFFFFFF);
  static const text2 = Color(0x99EBEBF5);
  static const text3 = Color(0x4DEBEBF5);

  // Séries
  static const calories = Color(0xFFFA114F);
  static const fiber = Color(0xFF0A9FD0);
  static const protein = Color(0xFF5FB000);
  static const carbs = Color(0xFFB455EE);
  static const burned = Color(0xFFE87A00);
  static const fat = Color(0xFF5E6BFF);
  static const weight = Color(0xFFE5E5EA);
  static const steps = Color(0xFF00C7BE);

  // Extrémités claires des anneaux
  static const caloriesEnd = Color(0xFFFF4F7E);
  static const fiberEnd = Color(0xFF3FD0FF);
  static const proteinEnd = Color(0xFFA6FF00);

  // Statuts
  static const ok = Color(0xFF30D158);
  static const warn = Color(0xFFFFD60A);
  static const bad = Color(0xFFFF453A);
  static const accent = Color(0xFF0A84FF);

  static const okSoft = Color(0xFF7EE2A0);
  static const badSoft = Color(0xFFFF8A80);

  // Liquid Glass
  static const glassFill = Color(0x80282830);
  static const glassFillStrong = Color(0xC21E1E21);
  static const glassBorder = Color(0x24FFFFFF);
  static const glassHighlight = Color(0x42FFFFFF);
}

/// Courbes : le ressort `cubic-bezier(0.32, 0.72, 0, 1)` du web, et l'ease-out.
class Ease {
  Ease._();
  static const spring = Cubic(0.32, 0.72, 0, 1);
  static const out = Cubic(0.2, 0.8, 0.2, 1);
}

const double radius = 14;
const double radiusLg = 20;

/// Typographie : la police système, comme le web (SF Pro sur iPhone, Roboto sur Android).
/// Chiffres tabulaires partout, comme `font-feature-settings: 'tnum'`.
const _tnum = [FontFeature.tabularFigures()];

class T {
  T._();

  static const base = TextStyle(
    fontSize: 17,
    height: 1.3,
    color: C.text,
    fontFeatures: _tnum,
    letterSpacing: -0.2,
  );

  static const largeTitle = TextStyle(
    fontSize: 34,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.37,
    height: 1.15,
    color: C.text,
  );

  static const eyebrow = TextStyle(
    fontSize: 13,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.4,
    color: C.text2,
  );

  static const subtitle = TextStyle(fontSize: 15, color: C.text2, height: 1.3);

  static const sectionTitle = TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: C.text);

  static const valueXl = TextStyle(
    fontSize: 34,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.5,
    height: 1.05,
    color: C.text,
    fontFeatures: _tnum,
  );

  static const valueLg = TextStyle(
    fontSize: 26,
    fontWeight: FontWeight.w700,
    height: 1.1,
    color: C.text,
    fontFeatures: _tnum,
  );

  static const unit = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w600,
    color: C.text2,
    fontFeatures: _tnum,
  );

  static const muted = TextStyle(fontSize: 15, color: C.text2);
  static const small = TextStyle(fontSize: 13, color: C.text2);
}

ThemeData buildTheme() {
  final base = ThemeData(
    brightness: Brightness.dark,
    useMaterial3: true,
    scaffoldBackgroundColor: C.bg,
    canvasColor: C.bg,
    splashFactory: NoSplash.splashFactory,
    highlightColor: Colors.transparent,
    colorScheme: const ColorScheme.dark(
      primary: C.accent,
      surface: C.surface,
      onSurface: C.text,
      error: C.bad,
    ),
    textSelectionTheme: const TextSelectionThemeData(cursorColor: C.accent),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: CupertinoPageTransitionsBuilder(),
      TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
    }),
  );
  return base.copyWith(
    textTheme: base.textTheme.apply(bodyColor: C.text, displayColor: C.text),
  );
}

/// Couleur depuis `#rrggbb`.
Color hex(String s, [double opacity = 1]) {
  final n = int.parse(s.substring(1), radix: 16);
  return Color(0xFF000000 | n).withValues(alpha: opacity);
}

Color withA(Color c, double a) => c.withValues(alpha: a.clamp(0.0, 1.0));

/// Mélange deux couleurs hex (comme `mix` du web).
String mixHex(String a, String b, double t) {
  final pa = int.parse(a.substring(1), radix: 16);
  final pb = int.parse(b.substring(1), radix: 16);
  int ch(int shift) => (((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t).round();
  final v = (ch(16) << 16) | (ch(8) << 8) | ch(0);
  return '#${v.toRadixString(16).padLeft(6, '0')}';
}

/// Voile de verre `.glass` : flou, saturation, dégradé de lumière, liseré.
BoxDecoration glassDecoration({double radius = 32, bool strong = false}) {
  return BoxDecoration(
    borderRadius: BorderRadius.circular(radius),
    gradient: LinearGradient(
      begin: Alignment.topCenter,
      end: Alignment.bottomCenter,
      colors: strong
          ? const [Color(0x12FFFFFF), Color(0x00FFFFFF)]
          : const [Color(0x17FFFFFF), Color(0x04FFFFFF)],
      stops: strong ? const [0, 0.4] : const [0, 0.55],
    ),
    border: Border.all(color: C.glassBorder, width: 0.5),
    boxShadow: const [BoxShadow(color: Color(0x73000000), blurRadius: 32, offset: Offset(0, 12))],
  );
}

ImageFilter glassBlur({bool strong = false}) {
  final s = strong ? 34.0 : 22.0;
  return ImageFilter.blur(sigmaX: s / 2, sigmaY: s / 2);
}
