import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { Goals, UpsertGoals } from './api/models';
import { TrackingApi } from './api/tracking-api';
import { todayIso } from './util/dates';

/**
 * État partagé entre les écrans : objectifs, éditeur de journée ouvert,
 * et un compteur de révision que les pages écoutent pour se recharger.
 */
@Injectable({ providedIn: 'root' })
export class TrackingStore {
  private readonly api = inject(TrackingApi);

  readonly goals = signal<Goals | null>(null);
  readonly selectedDate = signal(todayIso());
  readonly editorDate = signal<string | null>(null);
  readonly revision = signal(0);

  readonly hasGoals = computed(() => this.goals() !== null);

  async loadGoals(force = false): Promise<Goals | null> {
    if (this.goals() && !force) return this.goals();
    const g = await firstValueFrom(this.api.getGoals());
    this.goals.set(g);
    return g;
  }

  saveGoals(body: UpsertGoals): Observable<Goals> {
    return this.api.saveGoals(body).pipe(
      tap(g => {
        this.goals.set(g);
        this.bump();
      }),
    );
  }

  openEditor(date: string): void {
    this.editorDate.set(date);
  }

  closeEditor(): void {
    this.editorDate.set(null);
  }

  bump(): void {
    this.revision.update(v => v + 1);
  }

  reset(): void {
    this.goals.set(null);
    this.editorDate.set(null);
    this.selectedDate.set(todayIso());
  }
}
