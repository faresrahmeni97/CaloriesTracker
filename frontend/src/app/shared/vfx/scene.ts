/** Une scène de célébration : elle dessine l'instant t (s) et sait quand les textes doivent arriver. */
export interface Scene {
  /** Instant du choc (fermeture, éclatement) : retour haptique. */
  readonly hitAt: number;
  /** Les textes arrivent à cet instant. */
  readonly textAt: number;
  /** Dessine l'image de l'instant t ; dt = temps écoulé depuis l'image précédente. */
  render(t: number, dt: number): void;
}
