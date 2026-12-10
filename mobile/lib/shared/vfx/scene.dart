import 'dart:ui';

/// Une scène de célébration : elle dessine l'instant t (s) et sait quand les textes doivent arriver.
abstract class Scene {
  /// Instant du choc (fermeture, éclatement) : retour haptique.
  double get hitAt;

  /// Les textes arrivent à cet instant.
  double get textAt;

  /// Dessine l'image de l'instant t ; dt = temps écoulé depuis l'image précédente.
  void render(Canvas canvas, double t, double dt);
}
