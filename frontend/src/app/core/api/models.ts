export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: string;
  language: string;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: UserDto;
}

export interface Goals {
  dailyCaloriesMax: number;
  activeCaloriesGoal: number;
  stepsGoal: number;
  maintenanceCalories: number | null;
  proteinMinG: number;
  fiberMinG: number;
  carbsMaxG: number | null;
  fatMaxG: number | null;
  initialWeightKg: number;
  targetWeightKg: number | null;
  heightCm: number | null;
  startDate: string;
  updatedAt?: string | null;
}

export type UpsertGoals = Omit<Goals, 'updatedAt' | 'startDate'> & { startDate: string | null };

export interface DailyEntry {
  id: string;
  date: string;
  caloriesEaten: number;
  caloriesBurned: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** null tant que les pas du jour n'ont pas été saisis. */
  steps: number | null;
  description: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export type UpsertEntry = Pick<
  DailyEntry,
  'caloriesEaten' | 'caloriesBurned' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'steps' | 'description'
>;

/** Mesures de composition corporelle d'une balance impédancemètre ; null = non mesurée. */
export interface BodyComposition {
  bmi: number | null;
  bodyFatPct: number | null;
  skeletalMuscleKg: number | null;
  visceralFat: number | null;
  basalMetabolismKcal: number | null;
  bodyWaterPct: number | null;
  boneMassKg: number | null;
  proteinPct: number | null;
  fatFreeMassKg: number | null;
  heartRateBpm: number | null;
}

export interface WeightLog extends BodyComposition {
  id: string;
  date: string;
  weightKg: number;
}

/** Une mesure absente (null) garde la valeur déjà enregistrée ce jour-là. */
export type UpsertWeight = { weightKg: number } & Partial<BodyComposition>;

/** Relevé de balance lu dans un texte ; null = non trouvé. */
export type ParsedWeighIn = { weightKg: number | null } & BodyComposition;

export type StatsPeriod = 'week' | 'month' | 'sixMonths' | 'year';
export type StatsGranularity = 'day' | 'week' | 'month';

export interface StatsBucket {
  start: string;
  end: string;
  daysLogged: number;
  caloriesEaten: number;
  caloriesBurned: number;
  netCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** Moyenne des jours où les pas ont été saisis. */
  steps: number;
  weightKg: number | null;
}

export interface StatsSummary {
  daysInPeriod: number;
  daysLogged: number;
  avgCaloriesEaten: number;
  avgCaloriesBurned: number;
  avgNetCalories: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
  avgFiberG: number;
  avgSteps: number;
  totalSteps: number;
  daysWithSteps: number;
  totalCaloriesEaten: number;
  totalCaloriesBurned: number;
  daysUnderCalorieMax: number;
  daysProteinGoalMet: number;
  daysFiberGoalMet: number;
  daysBurnGoalMet: number;
  daysStepsGoalMet: number;
  estimatedDeficitKcal: number | null;
  estimatedFatLossKg: number | null;
}

export interface WeightSummary {
  initialKg: number;
  targetKg: number | null;
  currentKg: number | null;
  currentDate: string | null;
  changeSinceStartKg: number | null;
  periodStartKg: number | null;
  periodEndKg: number | null;
  periodChangeKg: number | null;
  progressToTargetPct: number | null;
  /** Dernière pesée, avec sa composition corporelle éventuelle. */
  latest: WeightLog | null;
  /** Pesée précédente avec composition corporelle, pour l'évolution entre deux relevés. */
  previous: WeightLog | null;
}

export interface Stats {
  period: StatsPeriod;
  granularity: StatsGranularity;
  from: string;
  to: string;
  buckets: StatsBucket[];
  summary: StatsSummary;
  weight: WeightSummary | null;
  currentStreakDays: number;
}

export interface ProblemDetails {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]>;
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreateApiKey {
  name: string;
  expiresInDays: number | null;
}

/** Le secret n'est renvoyé qu'à la création. */
export interface CreatedApiKey {
  key: ApiKey;
  secret: string;
}

export type SharePermission = 'read' | 'readWrite';
export type ShareStatus = 'pending' | 'accepted';

export interface ShareUser {
  id: string;
  displayName: string;
  email: string;
}

export interface Share {
  id: string;
  owner: ShareUser;
  viewer: ShareUser;
  status: ShareStatus;
  permission: SharePermission;
  createdAt: string;
  respondedAt: string | null;
}

/** incoming : qui voit (ou demande à voir) mon suivi. outgoing : les suivis que je vois (ou demande à voir). */
export interface SharesOverview {
  incoming: Share[];
  outgoing: Share[];
}

export type AchievementCategory = 'challenge' | 'activity' | 'steps' | 'consistency' | 'nutrition' | 'weight';

/** Trophée gagné (earnedOn) ou en cours (current / target). count > 1 : gagné plusieurs fois. */
export interface Achievement {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  earned: boolean;
  earnedOn: string | null;
  count: number;
  current: number;
  target: number;
  unit: string;
}

export interface PersonalRecord {
  id: string;
  title: string;
  value: number | null;
  unit: string;
  date: string | null;
}

export interface Achievements {
  records: PersonalRecord[];
  badges: Achievement[];
  earnedCount: number;
  totalCount: number;
  currentStreak: number;
  perfectDays: number;
}
