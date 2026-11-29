import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiKey, CreateApiKey, CreatedApiKey, DailyEntry, Goals, Stats, StatsPeriod, UpsertEntry, UpsertGoals, WeightLog } from './models';

/** Accès aux endpoints métier (objectifs, journées, poids, stats, clés MCP). */
@Injectable({ providedIn: 'root' })
export class TrackingApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  getGoals(): Observable<Goals | null> {
    return this.http.get<Goals>(`${this.base}/api/goals`).pipe(nullOn404());
  }

  saveGoals(body: UpsertGoals): Observable<Goals> {
    return this.http.put<Goals>(`${this.base}/api/goals`, body);
  }

  getEntries(from: string, to: string): Observable<DailyEntry[]> {
    return this.http.get<DailyEntry[]>(`${this.base}/api/entries`, { params: { from, to } });
  }

  getEntry(date: string): Observable<DailyEntry | null> {
    return this.http.get<DailyEntry>(`${this.base}/api/entries/${date}`).pipe(nullOn404());
  }

  saveEntry(date: string, body: UpsertEntry): Observable<DailyEntry> {
    return this.http.put<DailyEntry>(`${this.base}/api/entries/${date}`, body);
  }

  deleteEntry(date: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/entries/${date}`);
  }

  getWeights(from: string, to: string): Observable<WeightLog[]> {
    return this.http.get<WeightLog[]>(`${this.base}/api/weights`, { params: { from, to } });
  }

  saveWeight(date: string, weightKg: number): Observable<WeightLog> {
    return this.http.put<WeightLog>(`${this.base}/api/weights/${date}`, { weightKg });
  }

  deleteWeight(date: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/weights/${date}`);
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
    return this.http.get<Stats>(`${this.base}/api/stats`, { params: { period, date, today } });
  }
}

function nullOn404<T>() {
  return catchError<T, Observable<T | null>>((err: unknown) =>
    err instanceof HttpErrorResponse && err.status === 404 ? of(null) : throwError(() => err),
  );
}
