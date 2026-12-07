import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { numFmt } from '../core/util/dates';

/** Nombre qui s'anime jusqu'à sa valeur (easing type ressort), formaté dans la langue courante. */
@Component({
  selector: 'app-count-up',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ text() }}`,
})
export class CountUp {
  readonly value = input.required<number | null | undefined>();
  readonly decimals = input(0);
  readonly duration = input(900);
  readonly signed = input(false);

  protected readonly text = signal('–');
  private current = 0;
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));

    effect(() => {
      const target = this.value();
      const decimals = this.decimals();
      untracked(() => this.animateTo(target, decimals));
    });
  }

  private animateTo(target: number | null | undefined, decimals: number): void {
    cancelAnimationFrame(this.frame);
    if (target == null || Number.isNaN(target)) {
      this.text.set('–');
      return;
    }
    const nf = numFmt({ minimumFractionDigits: 0, maximumFractionDigits: decimals });
    const format = (v: number) => {
      const s = nf.format(Math.abs(v));
      if (!this.signed()) return v < 0 ? `−${s}` : s;
      return v > 0 ? `+${s}` : v < 0 ? `−${s}` : s;
    };

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = this.current;
    if (reduce || from === target) {
      this.current = target;
      this.text.set(format(target));
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / this.duration());
      const eased = 1 - Math.pow(1 - t, 4);
      this.current = from + (target - from) * eased;
      this.text.set(format(this.current));
      if (t < 1) this.frame = requestAnimationFrame(step);
      else this.current = target;
    };
    this.frame = requestAnimationFrame(step);
  }
}
