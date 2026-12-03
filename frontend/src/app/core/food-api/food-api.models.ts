// Modèles de l'API CleanArchitecture.Sample (swagger). Les enums sont numériques côté serveur.

export enum ClasseAdditif { C0, C1, C2, C3, C4, C5, C6, C7, C8 }
export enum NiveauRisque { R1 = 1, R2, R3, R4, R5, R6 }
export enum Grade { A, B, C, D, E }
export enum Role { R0, R1, R2 }
export enum Objectif { O0, O1, O2, O3 }
export enum Regime { None = 0, R1 = 1, R2 = 2, R4 = 4, R8 = 8, R16 = 16 }
export enum Presence { Contient, Traces }
export enum TypeImage { Face, Ingredients, Nutrition }
export enum TypeNutriScore { T0, T1, T2, T3, T4, T5 }
export enum StatutProduit { S0, S1, S2, S3 }
export enum SourceDonnee { D0, D1, D2, D3 }
export enum StatutContribution { EnAttente, Validee, Rejetee }
export enum TypeContribution { T0, T1 }
export enum OrigineScore { Calcule, Declare }
export enum ConfianceScore { C0, C1, C2 }
export enum FieldConfidence { F0, F1, F2 }
export enum ExtractionSource { E0, E1, E2 }
export enum ExtractionKey { Partagee, Personnelle }
export enum PersonalKeyProblem { P0, P1 }
export enum GeminiKeyStatus { G0, G1, G2, G3 }
export enum ContributionSubmissionStatus { S0, S1, S2 }

// --- Auth ---

export interface FoodUserDto {
  id: string;
  email: string;
  role: Role;
  creeLe: string;
}

export interface FoodAuthResponse {
  token: string;
  expiresAt: string;
  user: FoodUserDto;
}

export interface FoodCredentials {
  email: string;
  password: string;
}

export interface AdminUserRequest {
  id?: string;
  email: string;
  role: Role;
  motDePasse?: string;
}

// --- Référentiels ---

export interface Additif {
  id: number;
  codeE: string;
  nom: string;
  classe: ClasseAdditif;
  risque: NiveauRisque;
}

export interface Allergene {
  id: number;
  code: string;
  nom: string;
}

export interface Categorie {
  id: number;
  nom: string;
  parentId: number | null;
  parent?: Categorie | null;
  enfants?: Categorie[];
}

export interface ConditionSante {
  id: number;
  code: string;
  nom: string;
}

export interface Marque {
  id: number;
  nom: string;
  estTunisienne: boolean;
  logoUrl: string | null;
}

// --- Produits ---

export interface ValeurNutritionnelle {
  produitId: string;
  energieKj: number | null;
  energieKcal: number | null;
  proteines: number | null;
  glucides: number | null;
  sucres: number | null;
  lipides: number | null;
  acidesGrasSatures: number | null;
  fibres: number | null;
  sel: number | null;
  fruitsLegumesPct: number | null;
  autres: string | null;
}

export interface IngredientProduit {
  id: string;
  produitId: string;
  nom: string;
  ordre: number;
  pourcentage: number | null;
}

export interface ProduitImage {
  id: string;
  produitId: string;
  type: TypeImage;
  url: string;
  ocrTexteBrut: string | null;
}

export interface ScoreNutri {
  id: string;
  produitId: string;
  version: string;
  pointsNegatifs: number;
  pointsPositifs: number;
  scoreTotal: number;
  grade: Grade;
  calculeLe: string;
  origine: OrigineScore;
  confiance: ConfianceScore;
  detail: string | null;
}

export interface Produit {
  id: string;
  codeBarre: string;
  nom: string;
  alias: string | null;
  quantite: string | null;
  imageUrl: string | null;
  novaGroup: number | null;
  novaDetail: string | null;
  novaCalculeLe: string | null;
  type: TypeNutriScore;
  statut: StatutProduit;
  source: SourceDonnee;
  creeLe: string;
  marqueId: number | null;
  marque?: Marque | null;
  categorieId: number | null;
  categorie?: Categorie | null;
  valeurNutritionnelle?: ValeurNutritionnelle | null;
  scores?: ScoreNutri[];
  ingredients?: IngredientProduit[];
  images?: ProduitImage[];
}

export interface ProduitResume {
  id: string;
  codeBarre: string;
  nom: string;
  quantite: string | null;
  imageUrl: string | null;
  novaGroup: number | null;
  type: TypeNutriScore;
  statut: StatutProduit;
  source: SourceDonnee;
  creeLe: string;
  marqueId: number | null;
  marqueNom: string | null;
  marqueLogoUrl: string | null;
  categorieId: number | null;
  categorieNom: string | null;
  grade: Grade | null;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProduitPageQuery {
  q?: string;
  categorieId?: number;
  marqueId?: number;
  tunisien?: boolean;
  grade?: Grade[];
  sansScore?: boolean;
  statut?: StatutProduit[];
  type?: TypeNutriScore;
  novaGroup?: number;
  source?: SourceDonnee;
  publie?: boolean;
  ids?: string[];
  tri?: string;
  desc?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ProduitStats {
  total: number;
  parStatut: Record<string, number>;
  parNova: Record<string, number>;
  sansNova: number;
  parType: Record<string, number>;
  parSource: Record<string, number>;
  recents: ProduitResume[];
}

// --- Utilisateur ---

export interface Favori {
  userId: string;
  produitId: string;
  produit?: Produit | null;
  ajouteLe: string;
}

export interface HistoriqueScan {
  id: string;
  userId: string;
  produitId: string | null;
  produit?: Produit | null;
  codeBarreScanne: string;
  trouve: boolean;
  scanneLe: string;
}

export interface RecordScanRequest {
  codeBarre: string;
  produitId?: string | null;
}

export interface ProfilSante {
  userId: string;
  objectif: Objectif;
  regime: Regime;
  onboardingComplete: boolean;
}

// --- Contributions ---

export interface Contribution {
  id: string;
  produitId: string | null;
  produit?: Produit | null;
  contributeurId: string;
  moderateurId: string | null;
  type: TypeContribution;
  proposition: string;
  statut: StatutContribution;
  motif: string | null;
  soumisLe: string;
  traiteLe: string | null;
}

export interface ContributionResume {
  id: string;
  produitId: string | null;
  produitNom: string | null;
  produitCodeBarre: string | null;
  produitImageUrl: string | null;
  produitStatut: StatutProduit | null;
  marqueNom: string | null;
  contributeurId: string;
  contributeurEmail: string | null;
  moderateurId: string | null;
  type: TypeContribution;
  statut: StatutContribution;
  motif: string | null;
  soumisLe: string;
  traiteLe: string | null;
}

export interface ContributionCompteurs {
  enAttente: number;
  validees: number;
  rejetees: number;
  total: number;
}

export interface ContributionPage extends PagedResult<ContributionResume> {
  compteurs: ContributionCompteurs;
}

export interface ContributionPageQuery {
  statut?: StatutContribution;
  contributeurId?: string;
  page?: number;
  pageSize?: number;
}

export interface DoubtfulField {
  field: string;
  reason: string;
}

export interface ContributionSubmissionResult {
  status: ContributionSubmissionStatus;
  contributionId: string | null;
  produitId: string | null;
  message: string | null;
  doubtfulFields: DoubtfulField[] | null;
  photos: unknown[] | null;
  lienPhotos: string | null;
}

export interface IngredientDraft {
  nom: string;
  pourcentage: number | null;
}

export interface NutritionDraft {
  energieKj: number | null;
  energieKcal: number | null;
  proteines: number | null;
  glucides: number | null;
  sucres: number | null;
  lipides: number | null;
  acidesGrasSatures: number | null;
  fibres: number | null;
  sel: number | null;
  fruitsLegumesPct: number | null;
}

export interface ProductDraft {
  codeBarre: string | null;
  nom: string | null;
  marque: string | null;
  quantite: string | null;
  categorie: string | null;
  ingredients: IngredientDraft[] | null;
  allergenes: string[] | null;
  nutrition: NutritionDraft | null;
  confidence: Record<string, FieldConfidence> | null;
}

export interface ProductExtractionResult {
  source: ExtractionSource;
  produitId: string | null;
  draft: ProductDraft | null;
  doubtfulFields: DoubtfulField[] | null;
  key: ExtractionKey;
  personalKeyProblem: PersonalKeyProblem | null;
  reserveRemaining: number | null;
}

export interface ExtractionReserve {
  remaining: number;
  limit: number;
}

export interface GeminiKeyCheckResult {
  status: GeminiKeyStatus;
  message: string | null;
}

/** Photos de la fiche produit : toutes optionnelles. */
export interface ExtractPhotos {
  codeBarre?: string;
  front?: File;
  nutrition?: File;
  ingredients?: File;
  barcode?: File;
  packaging?: File;
}

export interface DraftPhotos {
  draft: ProductDraft;
  confirmerIncoherences?: boolean;
  face?: File;
  ingredients?: File;
  nutrition?: File;
}

// --- Scores ---

export interface NovaProduitResultat {
  produitId: string;
  codeBarre: string;
  nom: string;
  groupeAvant: number | null;
  groupe: number | null;
  statut: string;
  groupeMinimum: number | null;
  raison: string | null;
  marqueurs: { groupe: number; type: string; source: string; marqueur: string }[];
  ingredientsNonDetailles: string[];
  persiste: boolean;
}

export interface NovaRefreshResultat {
  version: string;
  simulation: boolean;
  totalProduits: number;
  repartition: Record<string, number>;
  changements: number;
  transitions: Record<string, number>;
  details: unknown[] | null;
  dureeMs: number;
}

export interface NutriScoreProduitResultat {
  produitId: string;
  codeBarre: string;
  nom: string;
  type: TypeNutriScore;
  version: string;
  calcule: boolean;
  statut: string;
  raison: string | null;
  grade: Grade | null;
  scoreTotal: number | null;
  pointsNegatifs: number | null;
  pointsPositifs: number | null;
  origine: OrigineScore | null;
  confiance: ConfianceScore | null;
  scoreMin: number | null;
  scoreMax: number | null;
  persiste: boolean;
  detail?: unknown;
}

export interface NutriScoreRefreshResultat {
  version: string;
  simulation: boolean;
  totalProduits: number;
  calcules: number;
  declares: number;
  estimes: number;
  nonConcernes: number;
  donneesInsuffisantes: number;
  donneesIncoherentes: number;
  gradeIndetermine: number;
  scoresAjoutes: number;
  scoresMisAJour: number;
  scoresSupprimes: number;
  produitsPassesValides: number;
  parGrade: Record<string, number>;
  parConfiance: Record<string, number>;
  parRaison: Record<string, number>;
  dureeMs: number;
}

export interface NutriScoreStatistiques {
  version: string;
  totalProduits: number;
  avecScore: number;
  sansScore: number;
  parGrade: Record<string, number>;
  parOrigine: Record<string, number>;
  parConfiance: Record<string, number>;
}

// --- Divers ---

export interface HealthResponse {
  status: string;
  timestamp: string;
  version: string;
}

export interface McpTokenDto {
  id: string;
  nom: string;
  prefixe: string;
  creeLe: string;
  expireLe: string | null;
  revoqueLe: string | null;
  derniereUtilisationLe: string | null;
  actif: boolean;
}

export interface CreateMcpTokenRequest {
  nom: string;
  joursValidite?: number;
}

export interface CreatedMcpTokenResponse {
  info: McpTokenDto;
  token: string;
  mcpUrl: string;
}

export interface OAuthConnexionDto {
  id: string;
  application: string;
  creeLe: string;
  expireLe: string | null;
  revoqueLe: string | null;
  derniereUtilisationLe: string | null;
  active: boolean;
}

export interface UploadedImageResponse {
  url: string;
}
