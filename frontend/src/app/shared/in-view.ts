import { DestroyRef, ElementRef, Signal, afterNextRender, inject, signal } from '@angular/core';

/**
 * Passe à true la première fois que l'élément hôte apparaît à l'écran, puis ne bouge plus.
 * Sert à lancer les animations d'entrée des cartes qu'on découvre en faisant défiler.
 * À appeler dans le constructeur (ou un initialiseur de champ) d'un composant.
 */
export function inViewOnce(threshold = 0.3): Signal<boolean> {
  const host = inject(ElementRef).nativeElement as HTMLElement;
  const visible = signal(false);
  let observer: IntersectionObserver | null = null;
  afterNextRender(() => {
    observer = new IntersectionObserver(
      entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        visible.set(true);
        observer?.disconnect();
      },
      { threshold },
    );
    observer.observe(host);
  });
  inject(DestroyRef).onDestroy(() => observer?.disconnect());
  return visible.asReadonly();
}
