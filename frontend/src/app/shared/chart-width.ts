import { DestroyRef, ElementRef, afterNextRender, inject, signal } from '@angular/core';

/** Largeur réactive de l'élément hôte (ResizeObserver), pour des SVG nets à toutes tailles. */
export function observeWidth(initial = 340) {
  const host = inject(ElementRef<HTMLElement>);
  const width = signal(initial);
  let observer: ResizeObserver | undefined;

  afterNextRender(() => {
    const el = host.nativeElement as HTMLElement;
    width.set(el.clientWidth || initial);
    observer = new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0 && w !== width()) width.set(w);
    });
    observer.observe(el);
  });
  inject(DestroyRef).onDestroy(() => observer?.disconnect());

  return width.asReadonly();
}

/** Graduation "ronde" pour l'axe Y (1, 2, 2.5, 5 × 10^n). */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (v <= m * exp) return m * exp;
  }
  return 10 * exp;
}
