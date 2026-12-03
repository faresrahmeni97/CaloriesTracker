import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Additif,
  AdminUserRequest,
  Allergene,
  Categorie,
  ConditionSante,
  Contribution,
  ContributionPage,
  ContributionPageQuery,
  ContributionSubmissionResult,
  CreateMcpTokenRequest,
  CreatedMcpTokenResponse,
  DraftPhotos,
  ExtractPhotos,
  ExtractionReserve,
  Favori,
  FoodAuthResponse,
  FoodCredentials,
  FoodUserDto,
  GeminiKeyCheckResult,
  HealthResponse,
  HistoriqueScan,
  IngredientProduit,
  Marque,
  McpTokenDto,
  NovaProduitResultat,
  NovaRefreshResultat,
  NutriScoreProduitResultat,
  NutriScoreRefreshResultat,
  NutriScoreStatistiques,
  OAuthConnexionDto,
  PagedResult,
  ProduitPageQuery,
  ProductExtractionResult,
  Produit,
  ProduitImage,
  ProduitResume,
  ProduitStats,
  ProfilSante,
  RecordScanRequest,
  ScoreNutri,
  StatutContribution,
  UploadedImageResponse,
  ValeurNutritionnelle,
} from './food-api.models';

const TOKEN_KEY = 'food_api_token';

/**
 * Client de l'API CleanArchitecture.Sample (`environment.foodApiUrl`).
 * Son JWT est distinct de celui de l'app : il est porté par foodApiInterceptor, jamais par authInterceptor.
 */
@Injectable({ providedIn: 'root' })
export class FoodApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.foodApiUrl}/api`;
  private readonly _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));

  readonly token = this._token.asReadonly();
  readonly isAuthenticated = computed(() => this._token() !== null);

  // --- Auth ---

  login(body: FoodCredentials): Observable<FoodAuthResponse> {
    return this.http.post<FoodAuthResponse>(`${this.base}/Auth/login`, body).pipe(tap(r => this.setToken(r.token)));
  }

  register(body: FoodCredentials): Observable<FoodAuthResponse> {
    return this.http.post<FoodAuthResponse>(`${this.base}/Auth/register`, body).pipe(tap(r => this.setToken(r.token)));
  }

  loginWithGoogle(credential: string): Observable<FoodAuthResponse> {
    return this.http.post<FoodAuthResponse>(`${this.base}/Auth/google`, { credential }).pipe(tap(r => this.setToken(r.token)));
  }

  me(): Observable<FoodUserDto> {
    return this.http.get<FoodUserDto>(`${this.base}/Auth/me`);
  }

  logout(): void {
    this.setToken(null);
  }

  // --- Santé ---

  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.base}/Health`);
  }

  // --- Référentiels : Additifs, Allergènes, Conditions de santé, Marques, Catégories ---

  getAdditifs(): Observable<Additif[]> { return this.http.get<Additif[]>(`${this.base}/Additifs`); }
  getAdditif(id: number): Observable<Additif> { return this.http.get<Additif>(`${this.base}/Additifs/${id}`); }
  getAdditifByCodeE(codeE: string): Observable<Additif> { return this.http.get<Additif>(`${this.base}/Additifs/by-code-e/${enc(codeE)}`); }
  searchAdditifs(nom: string): Observable<Additif[]> { return this.http.get<Additif[]>(`${this.base}/Additifs/search`, { params: { nom } }); }
  createAdditif(body: Omit<Additif, 'id'>): Observable<Additif> { return this.http.post<Additif>(`${this.base}/Additifs`, body); }
  updateAdditif(id: number, body: Additif): Observable<void> { return this.http.put<void>(`${this.base}/Additifs/${id}`, body); }
  deleteAdditif(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/Additifs/${id}`); }

  getAllergenes(): Observable<Allergene[]> { return this.http.get<Allergene[]>(`${this.base}/Allergenes`); }
  getAllergene(id: number): Observable<Allergene> { return this.http.get<Allergene>(`${this.base}/Allergenes/${id}`); }
  getAllergeneByCode(code: string): Observable<Allergene> { return this.http.get<Allergene>(`${this.base}/Allergenes/by-code/${enc(code)}`); }
  searchAllergenes(nom: string): Observable<Allergene[]> { return this.http.get<Allergene[]>(`${this.base}/Allergenes/search`, { params: { nom } }); }
  createAllergene(body: Omit<Allergene, 'id'>): Observable<Allergene> { return this.http.post<Allergene>(`${this.base}/Allergenes`, body); }
  updateAllergene(id: number, body: Allergene): Observable<void> { return this.http.put<void>(`${this.base}/Allergenes/${id}`, body); }
  deleteAllergene(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/Allergenes/${id}`); }

  getConditionsSante(): Observable<ConditionSante[]> { return this.http.get<ConditionSante[]>(`${this.base}/ConditionsSante`); }
  getConditionSante(id: number): Observable<ConditionSante> { return this.http.get<ConditionSante>(`${this.base}/ConditionsSante/${id}`); }
  getConditionSanteByCode(code: string): Observable<ConditionSante> { return this.http.get<ConditionSante>(`${this.base}/ConditionsSante/by-code/${enc(code)}`); }
  createConditionSante(body: Omit<ConditionSante, 'id'>): Observable<ConditionSante> { return this.http.post<ConditionSante>(`${this.base}/ConditionsSante`, body); }
  updateConditionSante(id: number, body: ConditionSante): Observable<void> { return this.http.put<void>(`${this.base}/ConditionsSante/${id}`, body); }
  deleteConditionSante(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/ConditionsSante/${id}`); }

  getMarques(): Observable<Marque[]> { return this.http.get<Marque[]>(`${this.base}/Marques`); }
  getMarque(id: number): Observable<Marque> { return this.http.get<Marque>(`${this.base}/Marques/${id}`); }
  getMarqueByNom(nom: string): Observable<Marque> { return this.http.get<Marque>(`${this.base}/Marques/by-nom/${enc(nom)}`); }
  getMarquesTunisiennes(): Observable<Marque[]> { return this.http.get<Marque[]>(`${this.base}/Marques/tunisiennes`); }
  createMarque(body: Omit<Marque, 'id'>): Observable<Marque> { return this.http.post<Marque>(`${this.base}/Marques`, body); }
  updateMarque(id: number, body: Marque): Observable<void> { return this.http.put<void>(`${this.base}/Marques/${id}`, body); }
  deleteMarque(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/Marques/${id}`); }

  getCategories(): Observable<Categorie[]> { return this.http.get<Categorie[]>(`${this.base}/Categories`); }
  getCategorie(id: number): Observable<Categorie> { return this.http.get<Categorie>(`${this.base}/Categories/${id}`); }
  getRootCategories(): Observable<Categorie[]> { return this.http.get<Categorie[]>(`${this.base}/Categories/root`); }
  getCategorieHierarchy(rootId: number): Observable<Categorie[]> { return this.http.get<Categorie[]>(`${this.base}/Categories/hierarchy/${rootId}`); }
  createCategorie(body: Omit<Categorie, 'id'>): Observable<Categorie> { return this.http.post<Categorie>(`${this.base}/Categories`, body); }
  updateCategorie(id: number, body: Categorie): Observable<void> { return this.http.put<void>(`${this.base}/Categories/${id}`, body); }
  deleteCategorie(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/Categories/${id}`); }

  // --- Produits ---

  getProduits(): Observable<Produit[]> { return this.http.get<Produit[]>(`${this.base}/Produits`); }
  getProduit(id: string): Observable<Produit> { return this.http.get<Produit>(`${this.base}/Produits/${id}`); }
  getProduitByCodeBarre(codeBarre: string): Observable<Produit> { return this.http.get<Produit>(`${this.base}/Produits/by-code-barre/${enc(codeBarre)}`); }
  getProduitsByMarque(marqueId: number): Observable<Produit[]> { return this.http.get<Produit[]>(`${this.base}/Produits/by-marque/${marqueId}`); }
  getProduitsByCategorie(categorieId: number): Observable<Produit[]> { return this.http.get<Produit[]>(`${this.base}/Produits/by-categorie/${categorieId}`); }
  searchProduits(nom: string): Observable<Produit[]> { return this.http.get<Produit[]>(`${this.base}/Produits/search`, { params: { nom } }); }
  getProduitStats(): Observable<ProduitStats> { return this.http.get<ProduitStats>(`${this.base}/Produits/stats`); }
  createProduit(body: Omit<Produit, 'id'>): Observable<Produit> { return this.http.post<Produit>(`${this.base}/Produits`, body); }
  updateProduit(id: string, body: Produit): Observable<void> { return this.http.put<void>(`${this.base}/Produits/${id}`, body); }
  deleteProduit(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/Produits/${id}`); }

  getProduitsPage(query: ProduitPageQuery = {}): Observable<PagedResult<ProduitResume>> {
    const { q, categorieId, marqueId, tunisien, grade, sansScore, statut, type, novaGroup, source, publie, ids, tri, desc, page, pageSize } = query;
    return this.http.get<PagedResult<ProduitResume>>(`${this.base}/Produits/page`, {
      params: toParams({ Q: q, CategorieId: categorieId, MarqueId: marqueId, Tunisien: tunisien, Grade: grade, SansScore: sansScore, Statut: statut, Type: type, NovaGroup: novaGroup, Source: source, Publie: publie, Ids: ids, Tri: tri, Desc: desc, Page: page, PageSize: pageSize }),
    });
  }

  // --- Sous-ressources d'un produit : ingrédients, images, valeurs nutritionnelles, scores ---

  getIngredients(produitId: string): Observable<IngredientProduit[]> { return this.http.get<IngredientProduit[]>(`${this.base}/produits/${produitId}/ingredients`); }
  getIngredient(produitId: string, id: string): Observable<IngredientProduit> { return this.http.get<IngredientProduit>(`${this.base}/produits/${produitId}/ingredients/${id}`); }
  addIngredient(produitId: string, body: Omit<IngredientProduit, 'id'>): Observable<IngredientProduit> { return this.http.post<IngredientProduit>(`${this.base}/produits/${produitId}/ingredients`, body); }
  updateIngredient(produitId: string, id: string, body: IngredientProduit): Observable<void> { return this.http.put<void>(`${this.base}/produits/${produitId}/ingredients/${id}`, body); }
  deleteIngredient(produitId: string, id: string): Observable<void> { return this.http.delete<void>(`${this.base}/produits/${produitId}/ingredients/${id}`); }
  deleteAllIngredients(produitId: string): Observable<void> { return this.http.delete<void>(`${this.base}/produits/${produitId}/ingredients`); }

  getImages(produitId: string): Observable<ProduitImage[]> { return this.http.get<ProduitImage[]>(`${this.base}/produits/${produitId}/images`); }
  getImage(produitId: string, id: string): Observable<ProduitImage> { return this.http.get<ProduitImage>(`${this.base}/produits/${produitId}/images/${id}`); }
  addImage(produitId: string, body: Omit<ProduitImage, 'id'>): Observable<ProduitImage> { return this.http.post<ProduitImage>(`${this.base}/produits/${produitId}/images`, body); }
  updateImage(produitId: string, id: string, body: ProduitImage): Observable<void> { return this.http.put<void>(`${this.base}/produits/${produitId}/images/${id}`, body); }
  deleteImage(produitId: string, id: string): Observable<void> { return this.http.delete<void>(`${this.base}/produits/${produitId}/images/${id}`); }
  deleteAllImages(produitId: string): Observable<void> { return this.http.delete<void>(`${this.base}/produits/${produitId}/images`); }

  getValeursNutritionnelles(produitId: string): Observable<ValeurNutritionnelle> { return this.http.get<ValeurNutritionnelle>(`${this.base}/produits/${produitId}/valeurs-nutritionnelles`); }
  createValeursNutritionnelles(produitId: string, body: ValeurNutritionnelle): Observable<ValeurNutritionnelle> { return this.http.post<ValeurNutritionnelle>(`${this.base}/produits/${produitId}/valeurs-nutritionnelles`, body); }
  updateValeursNutritionnelles(produitId: string, body: ValeurNutritionnelle): Observable<void> { return this.http.put<void>(`${this.base}/produits/${produitId}/valeurs-nutritionnelles`, body); }
  deleteValeursNutritionnelles(produitId: string): Observable<void> { return this.http.delete<void>(`${this.base}/produits/${produitId}/valeurs-nutritionnelles`); }

  getScore(id: string): Observable<ScoreNutri> { return this.http.get<ScoreNutri>(`${this.base}/ScoresNutri/${id}`); }
  getLatestScore(produitId: string): Observable<ScoreNutri> { return this.http.get<ScoreNutri>(`${this.base}/ScoresNutri/by-produit/${produitId}/latest`); }
  getScoresByProduit(produitId: string): Observable<ScoreNutri[]> { return this.http.get<ScoreNutri[]>(`${this.base}/ScoresNutri/by-produit/${produitId}`); }
  getScoresByVersion(version: string): Observable<ScoreNutri[]> { return this.http.get<ScoreNutri[]>(`${this.base}/ScoresNutri/by-version/${enc(version)}`); }
  getScoresByGrade(grade: number): Observable<ScoreNutri[]> { return this.http.get<ScoreNutri[]>(`${this.base}/ScoresNutri/by-grade/${grade}`); }
  createScore(body: Omit<ScoreNutri, 'id'>): Observable<ScoreNutri> { return this.http.post<ScoreNutri>(`${this.base}/ScoresNutri`, body); }
  updateScore(id: string, body: ScoreNutri): Observable<void> { return this.http.put<void>(`${this.base}/ScoresNutri/${id}`, body); }
  deleteScore(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/ScoresNutri/${id}`); }

  // --- Nova / Nutri-Score ---

  calculateNova(produitId: string, persister = false): Observable<NovaProduitResultat> {
    return this.http.post<NovaProduitResultat>(`${this.base}/Nova/produits/${produitId}/calculer`, null, { params: toParams({ persister }) });
  }

  refreshNova(simulation = true, details = false): Observable<NovaRefreshResultat> {
    return this.http.post<NovaRefreshResultat>(`${this.base}/Nova/refresh`, null, { params: toParams({ simulation, details }) });
  }

  calculateNutriScore(produitId: string, persister = false): Observable<NutriScoreProduitResultat> {
    return this.http.post<NutriScoreProduitResultat>(`${this.base}/NutriScore/produits/${produitId}/calculer`, null, { params: toParams({ persister }) });
  }

  calculateNutriScoreByBarcode(codeBarre: string, persister = false): Observable<NutriScoreProduitResultat> {
    return this.http.post<NutriScoreProduitResultat>(`${this.base}/NutriScore/produits/code-barre/${enc(codeBarre)}/calculer`, null, { params: toParams({ persister }) });
  }

  refreshNutriScore(simulation = true): Observable<NutriScoreRefreshResultat> {
    return this.http.post<NutriScoreRefreshResultat>(`${this.base}/NutriScore/refresh`, null, { params: toParams({ simulation }) });
  }

  getNutriScoreStatistiques(): Observable<NutriScoreStatistiques> {
    return this.http.get<NutriScoreStatistiques>(`${this.base}/NutriScore/statistiques`);
  }

  // --- Données par utilisateur : favoris, historique des scans, profil santé ---

  getFavoris(userId: string): Observable<Favori[]> { return this.http.get<Favori[]>(`${this.base}/users/${userId}/favoris`); }
  isFavori(userId: string, produitId: string): Observable<boolean> { return this.http.get<boolean>(`${this.base}/users/${userId}/favoris/${produitId}`); }
  addFavori(userId: string, produitId: string): Observable<Favori> { return this.http.post<Favori>(`${this.base}/users/${userId}/favoris/${produitId}`, null); }
  removeFavori(userId: string, produitId: string): Observable<void> { return this.http.delete<void>(`${this.base}/users/${userId}/favoris/${produitId}`); }

  getScans(userId: string): Observable<HistoriqueScan[]> { return this.http.get<HistoriqueScan[]>(`${this.base}/users/${userId}/historique-scans`); }
  getScan(userId: string, id: string): Observable<HistoriqueScan> { return this.http.get<HistoriqueScan>(`${this.base}/users/${userId}/historique-scans/${id}`); }
  getScansByProduit(userId: string, produitId: string): Observable<HistoriqueScan[]> { return this.http.get<HistoriqueScan[]>(`${this.base}/users/${userId}/historique-scans/by-produit/${produitId}`); }
  getScansNotFound(userId: string): Observable<HistoriqueScan[]> { return this.http.get<HistoriqueScan[]>(`${this.base}/users/${userId}/historique-scans/not-found`); }
  recordScan(userId: string, body: RecordScanRequest): Observable<HistoriqueScan> { return this.http.post<HistoriqueScan>(`${this.base}/users/${userId}/historique-scans`, body); }
  deleteScan(userId: string, id: string): Observable<void> { return this.http.delete<void>(`${this.base}/users/${userId}/historique-scans/${id}`); }
  clearScans(userId: string): Observable<void> { return this.http.delete<void>(`${this.base}/users/${userId}/historique-scans`); }

  getProfilSante(userId: string): Observable<ProfilSante> { return this.http.get<ProfilSante>(`${this.base}/users/${userId}/profil-sante`); }
  createProfilSante(userId: string, body: ProfilSante): Observable<ProfilSante> { return this.http.post<ProfilSante>(`${this.base}/users/${userId}/profil-sante`, body); }
  updateProfilSante(userId: string, body: ProfilSante): Observable<void> { return this.http.put<void>(`${this.base}/users/${userId}/profil-sante`, body); }
  deleteProfilSante(userId: string): Observable<void> { return this.http.delete<void>(`${this.base}/users/${userId}/profil-sante`); }

  // --- Contributions ---

  getContribution(id: string): Observable<Contribution> { return this.http.get<Contribution>(`${this.base}/Contributions/${id}`); }
  getPendingContributions(): Observable<Contribution[]> { return this.http.get<Contribution[]>(`${this.base}/Contributions/pending`); }
  getContributionsByUser(userId: string): Observable<Contribution[]> { return this.http.get<Contribution[]>(`${this.base}/Contributions/by-user/${userId}`); }
  getContributionsByStatut(statut: StatutContribution): Observable<Contribution[]> { return this.http.get<Contribution[]>(`${this.base}/Contributions/by-statut/${statut}`); }
  getContributionsByModerator(moderateurId: string): Observable<Contribution[]> { return this.http.get<Contribution[]>(`${this.base}/Contributions/by-moderator/${moderateurId}`); }
  createContribution(body: Omit<Contribution, 'id'>): Observable<Contribution> { return this.http.post<Contribution>(`${this.base}/Contributions`, body); }
  deleteContribution(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/Contributions/${id}`); }
  approveContribution(id: string, moderateurId: string): Observable<Contribution> { return this.http.post<Contribution>(`${this.base}/Contributions/${id}/approve`, { moderateurId }); }
  rejectContribution(id: string, moderateurId: string, motif: string): Observable<Contribution> { return this.http.post<Contribution>(`${this.base}/Contributions/${id}/reject`, { moderateurId, motif }); }

  getContributionsPage(query: ContributionPageQuery = {}): Observable<ContributionPage> {
    const { statut, contributeurId, page, pageSize } = query;
    return this.http.get<ContributionPage>(`${this.base}/Contributions/page`, { params: toParams({ Statut: statut, ContributeurId: contributeurId, Page: page, PageSize: pageSize }) });
  }

  /** Extraction (IA) d'une fiche produit à partir de photos. */
  extractProduct(photos: ExtractPhotos): Observable<ProductExtractionResult> {
    const form = toForm({ CodeBarre: photos.codeBarre, Front: photos.front, Nutrition: photos.nutrition, Ingredients: photos.ingredients, Barcode: photos.barcode, Packaging: photos.packaging });
    return this.http.post<ProductExtractionResult>(`${this.base}/Contributions/extract`, form);
  }

  getExtractionReserve(): Observable<ExtractionReserve> {
    return this.http.get<ExtractionReserve>(`${this.base}/Contributions/extract/reserve`);
  }

  checkGeminiKey(): Observable<GeminiKeyCheckResult> {
    return this.http.post<GeminiKeyCheckResult>(`${this.base}/Contributions/gemini-key/check`, null);
  }

  /** Soumet le brouillon (corrigé) d'une fiche avec ses photos. */
  submitDraft(input: DraftPhotos): Observable<ContributionSubmissionResult> {
    const form = toForm({ Draft: JSON.stringify(input.draft), ConfirmerIncoherences: input.confirmerIncoherences, Face: input.face, Ingredients: input.ingredients, Nutrition: input.nutrition });
    return this.http.post<ContributionSubmissionResult>(`${this.base}/Contributions/draft`, form);
  }

  // --- Utilisateurs (admin) ---

  getUsers(): Observable<FoodUserDto[]> { return this.http.get<FoodUserDto[]>(`${this.base}/Users`); }
  getUser(id: string): Observable<FoodUserDto> { return this.http.get<FoodUserDto>(`${this.base}/Users/${id}`); }
  getUserByEmail(email: string): Observable<FoodUserDto> { return this.http.get<FoodUserDto>(`${this.base}/Users/by-email/${enc(email)}`); }
  emailExists(email: string): Observable<boolean> { return this.http.get<boolean>(`${this.base}/Users/email-exists`, { params: { email } }); }
  createUser(body: AdminUserRequest): Observable<FoodUserDto> { return this.http.post<FoodUserDto>(`${this.base}/Users`, body); }
  updateUser(id: string, body: AdminUserRequest): Observable<void> { return this.http.put<void>(`${this.base}/Users/${id}`, body); }
  deleteUser(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/Users/${id}`); }

  // --- Jetons MCP et connexions OAuth ---

  getMcpTokens(): Observable<McpTokenDto[]> { return this.http.get<McpTokenDto[]>(`${this.base}/mcp-tokens`); }
  createMcpToken(body: CreateMcpTokenRequest): Observable<CreatedMcpTokenResponse> { return this.http.post<CreatedMcpTokenResponse>(`${this.base}/mcp-tokens`, body); }
  revokeMcpToken(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/mcp-tokens/${id}`); }

  getOAuthConnections(): Observable<OAuthConnexionDto[]> { return this.http.get<OAuthConnexionDto[]>(`${this.base}/oauth/connexions`); }
  revokeOAuthConnection(id: string): Observable<void> { return this.http.delete<void>(`${this.base}/oauth/connexions/${id}`); }

  // --- Upload ---

  uploadImage(file: File): Observable<UploadedImageResponse> {
    return this.http.post<UploadedImageResponse>(`${this.base}/uploads/images`, toForm({ file }));
  }

  private setToken(token: string | null): void {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    this._token.set(token);
  }
}

const enc = encodeURIComponent;

/** Ignore les valeurs absentes ; les tableaux deviennent des paramètres répétés (?Grade=0&Grade=1). */
function toParams(values: Record<string, string | number | boolean | readonly (string | number)[] | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    params = Array.isArray(value)
      ? (value as readonly (string | number)[]).reduce((p, v) => p.append(key, String(v)), params)
      : params.set(key, String(value));
  }
  return params;
}

function toForm(values: Record<string, string | boolean | File | null | undefined>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    form.append(key, value instanceof File ? value : String(value));
  }
  return form;
}
