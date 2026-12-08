import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ViewContext } from '../view-context';
import {
  Achievements,
  ApiKey,
  CreateApiKey,
  CreatedApiKey,
  DailyEntry,
  Goals,
  ParsedWeighIn,
  Share,
  SharePermission,
  SharesOverview,
  Stats,
  StatsPeriod,
  UpsertEntry,
  UpsertGoals,
  UpsertWeight,
  WeightLog,
} from './models';

/**
 * Accès aux endpoints métier (objectifs, journées, poids, stats, partages, clés MCP).
 * Les appels de suivi visent le compte consulté (ViewContext) : le sien, ou celui d'un autre via ownerId.
 */
@Injectable({ providedIn: 'root' })
export class TrackingApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;
  private readonly view = inject(ViewContext);

  getGoals(): Observable<Goals | null> {
    return this.http.get<Goals>(`${this.base}/api/goals`, { params: this.owner() }).pipe(nullOn404());
  }

  /** Toujours ses propres objectifs : on ne modifie pas ceux d'un autre. */
  saveGoals(body: UpsertGoals): Observable<Goals> {
    return this.http.put<Goals>(`${this.base}/api/goals`, body);
  }

  getEntries(from: string, to: string): Observable<DailyEntry[]> {
    return this.http.get<DailyEntry[]>(`${this.base}/api/entries`, { params: this.owner({ from, to }) });
  }

  getEntry(date: string): Observable<DailyEntry | null> {
    return this.http.get<DailyEntry>(`${this.base}/api/entries/${date}`, { params: this.owner() }).pipe(nullOn404());
  }

  saveEntry(date: string, body: UpsertEntry): Observable<DailyEntry> {
    return this.http.put<DailyEntry>(`${this.base}/api/entries/${date}`, body, { params: this.owner() });
  }

  deleteEntry(date: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/entries/${date}`, { params: this.owner() });
  }

  getWeights(from: string, to: string): Observable<WeightLog[]> {
    return this.http.get<WeightLog[]>(`${this.base}/api/weights`, { params: this.owner({ from, to }) });
  }

  /** Poids seul : la composition corporelle déjà enregistrée ce jour-là est conservée. */
  saveWeight(date: string, weightKg: number): Observable<WeightLog> {
    return this.saveWeighIn(date, { weightKg });
  }

  saveWeighIn(date: string, body: UpsertWeight): Observable<WeightLog> {
    return this.http.put<WeightLog>(`${this.base}/api/weights/${date}`, body, { params: this.owner() });
  }

  /** Lit un relevé de balance collé en texte, sans rien enregistrer. */
  parseWeightText(text: string): Observable<ParsedWeighIn> {
    return this.http.post<ParsedWeighIn>(`${this.base}/api/weights/parse`, { text });
  }

  deleteWeight(date: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/weights/${date}`, { params: this.owner() });
  }

  getAchievements(today: string): Observable<Achievements> {
    return this.http.get<Achievements>(`${this.base}/api/achievements`, { params: this.owner({ today }) });
  }

  getShares(): Observable<SharesOverview> {
    return this.http.get<SharesOverview>(`${this.base}/api/shares`);
  }

  requestShare(email: string, permission: SharePermission): Observable<Share> {
    return this.http.post<Share>(`${this.base}/api/shares/requests`, { email, permission });
  }

  acceptShare(id: string, permission: SharePermission): Observable<Share> {
    return this.http.post<Share>(`${this.base}/api/shares/${id}/accept`, { permission });
  }

  setSharePermission(id: string, permission: SharePermission): Observable<Share> {
    return this.http.put<Share>(`${this.base}/api/shares/${id}`, { permission });
  }

  deleteShare(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/shares/${id}`);
  }

  getApiKeys(): Observable<ApiKey[]> {
    return this.http.get<ApiKey[]>(`${this.base}/api/api-keys`);
  }

  createApiKey(body: CreateApiKey): Observable<CreatedApiKey> {
    return this.http.post<CreatedApiKey>(`${this.base}/api/api-keys`, body);
  }

  revokeApiKey(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/api-keys/${id}`);
  }

  getStats(period: StatsPeriod, date: string, today: string): Observable<Stats> {
    return this.http.get<Stats>(`${this.base}/api/stats`, { params: this.owner({ period, date, today }) });
  }

  /** Ajoute ownerId quand on consulte le suivi d'un autre. */
  private owner(params: Record<string, string> = {}): HttpParams {
    const ownerId = this.view.viewed()?.ownerId;
    return new HttpParams({ fromObject: ownerId ? { ...params, ownerId } : params });
  }
}

function nullOn404<T>() {
  return catchError<T, Observable<T | null>>((err: unknown) =>
    err instanceof HttpErrorResponse && err.status === 404 ? of(null) : throwError(() => err),
  );
}
