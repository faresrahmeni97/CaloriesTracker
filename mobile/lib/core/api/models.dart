double _d(dynamic v) => (v as num?)?.toDouble() ?? 0;
double? _dn(dynamic v) => (v as num?)?.toDouble();
int _i(dynamic v) => (v as num?)?.toInt() ?? 0;
int? _in(dynamic v) => (v as num?)?.toInt();

class UserDto {
  UserDto({
    required this.id,
    required this.email,
    required this.displayName,
    required this.role,
    this.language = 'fr',
    required this.onboardingCompleted,
    required this.createdAt,
  });

  final String id;
  final String email;
  final String displayName;
  final String role;
  final String language;
  final bool onboardingCompleted;
  final String createdAt;

  factory UserDto.fromJson(Map<String, dynamic> j) => UserDto(
        id: j['id'] as String,
        email: j['email'] as String? ?? '',
        displayName: j['displayName'] as String? ?? '',
        role: j['role'] as String? ?? '',
        language: j['language'] as String? ?? 'fr',
        onboardingCompleted: j['onboardingCompleted'] as bool? ?? false,
        createdAt: j['createdAt'] as String? ?? '',
      );

  UserDto copyWith({bool? onboardingCompleted}) => UserDto(
        id: id,
        email: email,
        displayName: displayName,
        role: role,
        onboardingCompleted: onboardingCompleted ?? this.onboardingCompleted,
        createdAt: createdAt,
      );
}

class AuthResponse {
  AuthResponse({required this.accessToken, required this.refreshToken, required this.user});

  final String accessToken;
  final String refreshToken;
  final UserDto user;

  factory AuthResponse.fromJson(Map<String, dynamic> j) => AuthResponse(
        accessToken: j['accessToken'] as String,
        refreshToken: j['refreshToken'] as String,
        user: UserDto.fromJson(j['user'] as Map<String, dynamic>),
      );
}

class Goals {
  Goals({
    required this.dailyCaloriesMax,
    required this.activeCaloriesGoal,
    required this.stepsGoal,
    this.maintenanceCalories,
    required this.proteinMinG,
    required this.fiberMinG,
    this.carbsMaxG,
    this.fatMaxG,
    required this.initialWeightKg,
    this.targetWeightKg,
    this.heightCm,
    required this.startDate,
  });

  final double dailyCaloriesMax;
  final double activeCaloriesGoal;
  final double stepsGoal;
  final double? maintenanceCalories;
  final double proteinMinG;
  final double fiberMinG;
  final double? carbsMaxG;
  final double? fatMaxG;
  final double initialWeightKg;
  final double? targetWeightKg;
  final double? heightCm;
  final String startDate;

  factory Goals.fromJson(Map<String, dynamic> j) => Goals(
        dailyCaloriesMax: _d(j['dailyCaloriesMax']),
        activeCaloriesGoal: _d(j['activeCaloriesGoal']),
        stepsGoal: _d(j['stepsGoal']),
        maintenanceCalories: _dn(j['maintenanceCalories']),
        proteinMinG: _d(j['proteinMinG']),
        fiberMinG: _d(j['fiberMinG']),
        carbsMaxG: _dn(j['carbsMaxG']),
        fatMaxG: _dn(j['fatMaxG']),
        initialWeightKg: _d(j['initialWeightKg']),
        targetWeightKg: _dn(j['targetWeightKg']),
        heightCm: _dn(j['heightCm']),
        startDate: j['startDate'] as String? ?? '',
      );
}

class DailyEntry {
  DailyEntry({
    required this.id,
    required this.date,
    required this.caloriesEaten,
    required this.caloriesBurned,
    required this.proteinG,
    required this.carbsG,
    required this.fatG,
    required this.fiberG,
    this.steps,
    this.description,
  });

  final String id;
  final String date;
  final double caloriesEaten;
  final double caloriesBurned;
  final double proteinG;
  final double carbsG;
  final double fatG;
  final double fiberG;

  /// null tant que les pas du jour n'ont pas été saisis.
  final int? steps;
  final String? description;

  factory DailyEntry.fromJson(Map<String, dynamic> j) => DailyEntry(
        id: j['id'] as String? ?? '',
        date: (j['date'] as String).substring(0, 10),
        caloriesEaten: _d(j['caloriesEaten']),
        caloriesBurned: _d(j['caloriesBurned']),
        proteinG: _d(j['proteinG']),
        carbsG: _d(j['carbsG']),
        fatG: _d(j['fatG']),
        fiberG: _d(j['fiberG']),
        steps: _in(j['steps']),
        description: j['description'] as String?,
      );
}

/// Clés JSON des mesures de composition corporelle (balance impédancemètre), dans l'ordre du relevé.
const bodyCompositionKeys = [
  'bmi',
  'bodyFatPct',
  'skeletalMuscleKg',
  'visceralFat',
  'basalMetabolismKcal',
  'bodyWaterPct',
  'boneMassKg',
  'proteinPct',
  'fatFreeMassKg',
  'heartRateBpm',
];

/// Mesures présentes dans un JSON de pesée ; les absentes (null) sont omises.
Map<String, double> _composition(Map<String, dynamic> j) => {
      for (final k in bodyCompositionKeys)
        if (j[k] != null) k: _d(j[k]),
    };

class WeightLog {
  WeightLog({required this.date, required this.weightKg, this.composition = const {}});

  final String date;
  final double weightKg;

  /// Composition corporelle mesurée, par clé de [bodyCompositionKeys].
  final Map<String, double> composition;

  factory WeightLog.fromJson(Map<String, dynamic> j) => WeightLog(
        date: (j['date'] as String).substring(0, 10),
        weightKg: _d(j['weightKg']),
        composition: _composition(j),
      );
}

/// Relevé de balance lu dans un texte : null / absent = non trouvé.
class ParsedWeighIn {
  ParsedWeighIn({this.weightKg, this.composition = const {}});

  final double? weightKg;
  final Map<String, double> composition;

  factory ParsedWeighIn.fromJson(Map<String, dynamic> j) => ParsedWeighIn(weightKg: _dn(j['weightKg']), composition: _composition(j));
}

enum StatsPeriod { week, month, sixMonths, year }

extension StatsPeriodApi on StatsPeriod {
  String get api => name;
}

class StatsBucket {
  StatsBucket({
    required this.start,
    required this.end,
    required this.daysLogged,
    required this.caloriesEaten,
    required this.caloriesBurned,
    required this.netCalories,
    required this.proteinG,
    required this.carbsG,
    required this.fatG,
    required this.fiberG,
    required this.steps,
    this.weightKg,
  });

  final String start;
  final String end;
  final int daysLogged;
  final double caloriesEaten;
  final double caloriesBurned;
  final double netCalories;
  final double proteinG;
  final double carbsG;
  final double fatG;
  final double fiberG;
  final double steps;
  final double? weightKg;

  factory StatsBucket.fromJson(Map<String, dynamic> j) => StatsBucket(
        start: (j['start'] as String).substring(0, 10),
        end: (j['end'] as String).substring(0, 10),
        daysLogged: _i(j['daysLogged']),
        caloriesEaten: _d(j['caloriesEaten']),
        caloriesBurned: _d(j['caloriesBurned']),
        netCalories: _d(j['netCalories']),
        proteinG: _d(j['proteinG']),
        carbsG: _d(j['carbsG']),
        fatG: _d(j['fatG']),
        fiberG: _d(j['fiberG']),
        steps: _d(j['steps']),
        weightKg: _dn(j['weightKg']),
      );
}

class StatsSummary {
  StatsSummary({
    required this.daysInPeriod,
    required this.daysLogged,
    required this.avgCaloriesEaten,
    required this.avgCaloriesBurned,
    required this.avgNetCalories,
    required this.avgProteinG,
    required this.avgCarbsG,
    required this.avgFatG,
    required this.avgFiberG,
    required this.avgSteps,
    required this.totalSteps,
    required this.daysWithSteps,
    required this.totalCaloriesEaten,
    required this.totalCaloriesBurned,
    required this.daysUnderCalorieMax,
    required this.daysProteinGoalMet,
    required this.daysFiberGoalMet,
    required this.daysBurnGoalMet,
    required this.daysStepsGoalMet,
    this.estimatedDeficitKcal,
    this.estimatedFatLossKg,
  });

  final int daysInPeriod;
  final int daysLogged;
  final double avgCaloriesEaten;
  final double avgCaloriesBurned;
  final double avgNetCalories;
  final double avgProteinG;
  final double avgCarbsG;
  final double avgFatG;
  final double avgFiberG;
  final double avgSteps;
  final double totalSteps;
  final int daysWithSteps;
  final double totalCaloriesEaten;
  final double totalCaloriesBurned;
  final int daysUnderCalorieMax;
  final int daysProteinGoalMet;
  final int daysFiberGoalMet;
  final int daysBurnGoalMet;
  final int daysStepsGoalMet;
  final double? estimatedDeficitKcal;
  final double? estimatedFatLossKg;

  factory StatsSummary.fromJson(Map<String, dynamic> j) => StatsSummary(
        daysInPeriod: _i(j['daysInPeriod']),
        daysLogged: _i(j['daysLogged']),
        avgCaloriesEaten: _d(j['avgCaloriesEaten']),
        avgCaloriesBurned: _d(j['avgCaloriesBurned']),
        avgNetCalories: _d(j['avgNetCalories']),
        avgProteinG: _d(j['avgProteinG']),
        avgCarbsG: _d(j['avgCarbsG']),
        avgFatG: _d(j['avgFatG']),
        avgFiberG: _d(j['avgFiberG']),
        avgSteps: _d(j['avgSteps']),
        totalSteps: _d(j['totalSteps']),
        daysWithSteps: _i(j['daysWithSteps']),
        totalCaloriesEaten: _d(j['totalCaloriesEaten']),
        totalCaloriesBurned: _d(j['totalCaloriesBurned']),
        daysUnderCalorieMax: _i(j['daysUnderCalorieMax']),
        daysProteinGoalMet: _i(j['daysProteinGoalMet']),
        daysFiberGoalMet: _i(j['daysFiberGoalMet']),
        daysBurnGoalMet: _i(j['daysBurnGoalMet']),
        daysStepsGoalMet: _i(j['daysStepsGoalMet']),
        estimatedDeficitKcal: _dn(j['estimatedDeficitKcal']),
        estimatedFatLossKg: _dn(j['estimatedFatLossKg']),
      );
}

class WeightSummary {
  WeightSummary({
    required this.initialKg,
    this.targetKg,
    this.currentKg,
    this.currentDate,
    this.changeSinceStartKg,
    this.periodStartKg,
    this.periodEndKg,
    this.periodChangeKg,
    this.progressToTargetPct,
    this.latest,
    this.previous,
  });

  final double initialKg;
  final double? targetKg;
  final double? currentKg;
  final String? currentDate;
  final double? changeSinceStartKg;
  final double? periodStartKg;
  final double? periodEndKg;
  final double? periodChangeKg;
  final double? progressToTargetPct;

  /// Dernière pesée, avec sa composition corporelle éventuelle.
  final WeightLog? latest;

  /// Pesée précédente avec composition corporelle, pour l'évolution entre deux relevés.
  final WeightLog? previous;

  factory WeightSummary.fromJson(Map<String, dynamic> j) => WeightSummary(
        initialKg: _d(j['initialKg']),
        targetKg: _dn(j['targetKg']),
        currentKg: _dn(j['currentKg']),
        currentDate: (j['currentDate'] as String?)?.substring(0, 10),
        changeSinceStartKg: _dn(j['changeSinceStartKg']),
        periodStartKg: _dn(j['periodStartKg']),
        periodEndKg: _dn(j['periodEndKg']),
        periodChangeKg: _dn(j['periodChangeKg']),
        progressToTargetPct: _dn(j['progressToTargetPct']),
        latest: j['latest'] == null ? null : WeightLog.fromJson(j['latest'] as Map<String, dynamic>),
        previous: j['previous'] == null ? null : WeightLog.fromJson(j['previous'] as Map<String, dynamic>),
      );
}

class Stats {
  Stats({
    required this.period,
    required this.granularity,
    required this.from,
    required this.to,
    required this.buckets,
    required this.summary,
    this.weight,
    required this.currentStreakDays,
  });

  final StatsPeriod period;
  final String granularity; // day | week | month
  final String from;
  final String to;
  final List<StatsBucket> buckets;
  final StatsSummary summary;
  final WeightSummary? weight;
  final int currentStreakDays;

  factory Stats.fromJson(Map<String, dynamic> j) => Stats(
        period: StatsPeriod.values.firstWhere((p) => p.name == j['period'], orElse: () => StatsPeriod.week),
        granularity: j['granularity'] as String? ?? 'day',
        from: (j['from'] as String).substring(0, 10),
        to: (j['to'] as String).substring(0, 10),
        buckets: ((j['buckets'] as List?) ?? []).map((b) => StatsBucket.fromJson(b as Map<String, dynamic>)).toList(),
        summary: StatsSummary.fromJson(j['summary'] as Map<String, dynamic>),
        weight: j['weight'] == null ? null : WeightSummary.fromJson(j['weight'] as Map<String, dynamic>),
        currentStreakDays: _i(j['currentStreakDays']),
      );
}

class ApiKey {
  ApiKey({
    required this.id,
    required this.name,
    required this.prefix,
    this.expiresAt,
    this.lastUsedAt,
    this.revokedAt,
  });

  final String id;
  final String name;
  final String prefix;
  final String? expiresAt;
  final String? lastUsedAt;
  final String? revokedAt;

  factory ApiKey.fromJson(Map<String, dynamic> j) => ApiKey(
        id: j['id'] as String,
        name: j['name'] as String? ?? '',
        prefix: j['prefix'] as String? ?? '',
        expiresAt: j['expiresAt'] as String?,
        lastUsedAt: j['lastUsedAt'] as String?,
        revokedAt: j['revokedAt'] as String?,
      );

  ApiKey revoked() => ApiKey(
        id: id,
        name: name,
        prefix: prefix,
        expiresAt: expiresAt,
        lastUsedAt: lastUsedAt,
        revokedAt: DateTime.now().toIso8601String(),
      );

  bool get isActive =>
      revokedAt == null && (expiresAt == null || DateTime.parse(expiresAt!).isAfter(DateTime.now()));
}

class CreatedApiKey {
  CreatedApiKey({required this.key, required this.secret});

  final ApiKey key;
  final String secret;

  factory CreatedApiKey.fromJson(Map<String, dynamic> j) =>
      CreatedApiKey(key: ApiKey.fromJson(j['key'] as Map<String, dynamic>), secret: j['secret'] as String);
}

enum SharePermission { read, readWrite }

extension SharePermissionX on SharePermission {
  String get label => this == SharePermission.read ? 'Consultation seule' : 'Consultation et saisie';
  String get api => name;
  static SharePermission parse(String? s) => s == 'readWrite' ? SharePermission.readWrite : SharePermission.read;
}

class ShareUser {
  ShareUser({required this.id, required this.displayName, required this.email});

  final String id;
  final String displayName;
  final String email;

  factory ShareUser.fromJson(Map<String, dynamic> j) => ShareUser(
        id: j['id'] as String,
        displayName: j['displayName'] as String? ?? '',
        email: j['email'] as String? ?? '',
      );
}

class Share {
  Share({
    required this.id,
    required this.owner,
    required this.viewer,
    required this.pending,
    required this.permission,
  });

  final String id;
  final ShareUser owner;
  final ShareUser viewer;
  final bool pending;
  final SharePermission permission;

  factory Share.fromJson(Map<String, dynamic> j) => Share(
        id: j['id'] as String,
        owner: ShareUser.fromJson(j['owner'] as Map<String, dynamic>),
        viewer: ShareUser.fromJson(j['viewer'] as Map<String, dynamic>),
        pending: j['status'] == 'pending',
        permission: SharePermissionX.parse(j['permission'] as String?),
      );
}

class SharesOverview {
  SharesOverview({required this.incoming, required this.outgoing});

  final List<Share> incoming;
  final List<Share> outgoing;

  factory SharesOverview.fromJson(Map<String, dynamic> j) => SharesOverview(
        incoming: ((j['incoming'] as List?) ?? []).map((s) => Share.fromJson(s as Map<String, dynamic>)).toList(),
        outgoing: ((j['outgoing'] as List?) ?? []).map((s) => Share.fromJson(s as Map<String, dynamic>)).toList(),
      );
}

enum AchievementCategory { challenge, activity, steps, consistency, nutrition, weight }

class Achievement {
  Achievement({
    required this.id,
    required this.category,
    required this.title,
    required this.description,
    required this.earned,
    this.earnedOn,
    required this.count,
    required this.current,
    required this.target,
    required this.unit,
  });

  final String id;
  final AchievementCategory category;
  final String title;
  final String description;
  final bool earned;
  final String? earnedOn;
  final int count;
  final double current;
  final double target;
  final String unit;

  factory Achievement.fromJson(Map<String, dynamic> j) => Achievement(
        id: j['id'] as String,
        category: AchievementCategory.values.firstWhere(
          (c) => c.name == j['category'],
          orElse: () => AchievementCategory.consistency,
        ),
        title: j['title'] as String? ?? '',
        description: j['description'] as String? ?? '',
        earned: j['earned'] as bool? ?? false,
        earnedOn: (j['earnedOn'] as String?)?.substring(0, 10),
        count: _i(j['count']),
        current: _d(j['current']),
        target: _d(j['target']),
        unit: j['unit'] as String? ?? '',
      );
}

class PersonalRecord {
  PersonalRecord({required this.id, required this.title, this.value, required this.unit, this.date});

  final String id;
  final String title;
  final double? value;
  final String unit;
  final String? date;

  factory PersonalRecord.fromJson(Map<String, dynamic> j) => PersonalRecord(
        id: j['id'] as String,
        title: j['title'] as String? ?? '',
        value: _dn(j['value']),
        unit: j['unit'] as String? ?? '',
        date: (j['date'] as String?)?.substring(0, 10),
      );
}

class Achievements {
  Achievements({
    required this.records,
    required this.badges,
    required this.earnedCount,
    required this.totalCount,
    required this.currentStreak,
    required this.perfectDays,
  });

  final List<PersonalRecord> records;
  final List<Achievement> badges;
  final int earnedCount;
  final int totalCount;
  final int currentStreak;
  final int perfectDays;

  factory Achievements.fromJson(Map<String, dynamic> j) => Achievements(
        records: ((j['records'] as List?) ?? []).map((r) => PersonalRecord.fromJson(r as Map<String, dynamic>)).toList(),
        badges: ((j['badges'] as List?) ?? []).map((b) => Achievement.fromJson(b as Map<String, dynamic>)).toList(),
        earnedCount: _i(j['earnedCount']),
        totalCount: _i(j['totalCount']),
        currentStreak: _i(j['currentStreak']),
        perfectDays: _i(j['perfectDays']),
      );
}
