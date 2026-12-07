import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, UserDto } from '../api/models';
import { Lang, isLang, lang, setLang } from '../i18n/i18n';

const ACCESS_KEY = 'ct.access';
const REFRESH_KEY = 'ct.refresh';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly base = `${environment.apiUrl}/api/auth`;

  private readonly _user = signal<UserDto | null>(null);
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);

  private refreshInFlight: Observable<string> | null = null;

  get accessToken(): string | null {
    return localStorage.getItem(ACCESS_KEY);
  }

  private get refreshToken(): string | null {
    return localStorage.getItem(REFRESH_KEY);
  }

  /** Appelé au démarrage : restaure la session si un refresh token existe. */
  async restoreSession(): Promise<void> {
    if (!this.refreshToken) return;
    try {
      const me = await firstValueFrom(this.http.get<UserDto>(`${this.base}/me`));
      this.setUser(me);
    } catch {
      this.clear();
    }
  }

  login(email: string, password: string): Observable<UserDto> {
    return this.http.post<AuthResponse>(`${this.base}/login`, { email, password }).pipe(map(r => this.store(r)));
  }

  register(displayName: string, email: string, password: string): Observable<UserDto> {
    return this.http
      .post<AuthResponse>(`${this.base}/register`, { displayName, email, password, language: lang() })
      .pipe(map(r => this.store(r)));
  }

  /** Un seul refresh à la fois, partagé entre toutes les requêtes en 401. */
  refresh(): Observable<string> {
    const token = this.refreshToken;
    if (!token) return throwError(() => new Error('no refresh token'));

    this.refreshInFlight ??= this.http.post<AuthResponse>(`${this.base}/refresh`, { refreshToken: token }).pipe(
      map(r => {
        this.store(r);
        return r.accessToken;
      }),
      catchError(err => {
        this.clear();
        return throwError(() => err);
      }),
      finalize(() => (this.refreshInFlight = null)),
      shareReplay(1),
    );
    return this.refreshInFlight;
  }

  logout(): void {
    const token = this.refreshToken;
    const done = () => {
      this.clear();
      this.router.navigateByUrl('/login');
    };
    if (!token || !this.accessToken) return done();
    this.http
      .post(`${this.base}/logout`, { refreshToken: token })
      .pipe(catchError(() => of(null)))
      .subscribe(done);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/change-password`, { currentPassword, newPassword });
  }

  /** Modifie le nom affiché et/ou la langue (appliquée tout de suite, puis enregistrée sur le compte). */
  updateProfile(changes: { displayName?: string; language?: Lang }): Observable<UserDto> {
    if (changes.language) setLang(changes.language);
    return this.http.put<UserDto>(`${this.base}/me`, changes).pipe(map(u => this.setUser(u)));
  }

  markOnboarded(): void {
    const u = this._user();
    if (u && !u.onboardingCompleted) this._user.set({ ...u, onboardingCompleted: true });
  }

  /** Session expirée côté serveur : retour à l'écran de connexion. */
  sessionExpired(): void {
    this.clear();
    this.router.navigateByUrl('/login');
  }

  private store(r: AuthResponse): UserDto {
    localStorage.setItem(ACCESS_KEY, r.accessToken);
    localStorage.setItem(REFRESH_KEY, r.refreshToken);
    return this.setUser(r.user);
  }

  /** La langue enregistrée sur le compte suit l'utilisateur d'un appareil à l'autre. */
  private setUser(u: UserDto): UserDto {
    if (isLang(u.language) && u.language !== lang()) setLang(u.language);
    this._user.set(u);
    return u;
  }

  private clear(): void {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    this._user.set(null);
  }
}
