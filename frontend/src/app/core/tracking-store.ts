import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { AchievementsStore } from './achievements-store';
import { RingsStore } from './rings-store';
import { Goals, Share, SharesOverview, UpsertGoals } from './api/models';
import { TrackingApi } from './api/tracking-api';
import { todayIso } from './util/dates';
import { ViewContext, ViewedProfile } from './view-context';

/**
 * État partagé entre les écrans : objectifs, éditeur de journée ouvert, suivi consulté,
 * et un compteur de révision que les pages écoutent pour se recharger.
 */
@Injectable({ providedIn: 'root' })
export class TrackingStore {
  private readonly api = inject(TrackingApi);
  private readonly view = inject(ViewContext);
  private readonly achievements = inject(AchievementsStore);
  private readonly rings = inject(RingsStore);

  readonly goals = signal<Goals | null>(null);
  readonly selectedDate = signal(todayIso());
  readonly editorDate = signal<string | null>(null);
  /** Feuille « Pesée » (poids et composition corporelle) ouverte à cette date. */
  readonly weighInDate = signal<string | null>(null);
  readonly revision = signal(0);
  /** Demandes d'accès à mon suivi en attente de réponse (badge de l'onglet Profil). */
  readonly pendingShareRequests = signal(0);
  /** Suivis des autres que j'ai le droit de consulter (partages acceptés) : comptes du sélecteur de l'avatar. */
  readonly sharedWithMe = signal<Share[]>([]);

  readonly hasGoals = computed(() => this.goals() !== null);

  async loadGoals(force = false): Promise<Goals | null> {
    if (this.goals() && !force) return this.goals();
    const ownerId = this.view.viewed()?.ownerId;
    const g = await firstValueFrom(this.api.getGoals());
    // Ignore une réponse arrivée après un changement de suivi.
    if (this.view.viewed()?.ownerId === ownerId) this.goals.set(g);
    return g;
  }

  saveGoals(body: UpsertGoals): Observable<Goals> {
    return this.api.saveGoals(body).pipe(
      tap(g => {
        if (!this.view.isOther()) this.goals.set(g);
        this.bump();
      }),
    );
  }

  /** Bascule sur le suivi d'un autre utilisateur, ou revient au sien (null). */
  viewProfile(profile: ViewedProfile | null): void {
    this.view.viewed.set(profile);
    this.goals.set(null);
    this.editorDate.set(null);
    this.weighInDate.set(null);
    this.selectedDate.set(todayIso());
    this.loadGoals(true).catch(() => undefined);
    this.bump();
  }

  openEditor(date: string): void {
    if (this.view.canWrite()) this.editorDate.set(date);
  }

  closeEditor(): void {
    this.editorDate.set(null);
  }

  openWeighIn(date: string): void {
    if (this.view.canWrite()) this.weighInDate.set(date);
  }

  closeWeighIn(): void {
    this.weighInDate.set(null);
  }

  /** Met à jour les compteurs et la liste des suivis consultables après une lecture des partages. */
  setShares(o: SharesOverview): void {
    this.pendingShareRequests.set(o.incoming.filter(s => s.status === 'pending').length);
    this.sharedWithMe.set(
      o.outgoing.filter(s => s.status === 'accepted').sort((a, b) => a.owner.displayName.localeCompare(b.owner.displayName)),
    );
  }

  bump(): void {
    this.revision.update(v => v + 1);
  }

  reset(): void {
    this.view.viewed.set(null);
    this.goals.set(null);
    this.editorDate.set(null);
    this.weighInDate.set(null);
    this.selectedDate.set(todayIso());
    this.pendingShareRequests.set(0);
    this.sharedWithMe.set([]);
    this.achievements.reset();
    this.rings.reset();
  }
}
