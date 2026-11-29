import { Injectable, computed, signal } from '@angular/core';
import { SharePermission } from './api/models';

export interface ViewedProfile {
  ownerId: string;
  displayName: string;
  permission: SharePermission;
}

/**
 * Suivi affiché par l'application : le sien (null) ou celui d'un autre utilisateur
 * qui a accepté le partage. TrackingApi y ajoute ownerId ; le serveur revérifie l'accès.
 */
@Injectable({ providedIn: 'root' })
export class ViewContext {
  readonly viewed = signal<ViewedProfile | null>(null);
  readonly isOther = computed(() => this.viewed() !== null);
  readonly canWrite = computed(() => {
    const v = this.viewed();
    return !v || v.permission === 'readWrite';
  });
}
