import 'api_client.dart';
import 'models.dart';

/// Accès aux endpoints métier (objectifs, journées, poids, stats, partages, clés MCP).
/// Les appels de suivi visent le compte consulté : le sien, ou celui d'un autre via ownerId.
class TrackingApi {
  TrackingApi(this._c, this._ownerId);

  final ApiClient _c;
  final String? Function() _ownerId;

  Map<String, String?> _owner([Map<String, String?> extra = const {}]) {
    final id = _ownerId();
    return {...extra, if (id != null) 'ownerId': id};
  }

  Future<Goals?> getGoals() async {
    try {
      final j = await _c.get('/api/goals', query: _owner());
      return j == null ? null : Goals.fromJson(j as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.notFound) return null;
      rethrow;
    }
  }

  /// Toujours ses propres objectifs : on ne modifie pas ceux d'un autre.
  Future<Goals> saveGoals(Map<String, dynamic> body) async =>
      Goals.fromJson(await _c.put('/api/goals', body: body) as Map<String, dynamic>);

  Future<List<DailyEntry>> getEntries(String from, String to) async {
    final j = await _c.get('/api/entries', query: _owner({'from': from, 'to': to})) as List;
    return j.map((e) => DailyEntry.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<DailyEntry?> getEntry(String date) async {
    try {
      final j = await _c.get('/api/entries/$date', query: _owner());
      return j == null ? null : DailyEntry.fromJson(j as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.notFound) return null;
      rethrow;
    }
  }

  Future<void> saveEntry(String date, Map<String, dynamic> body) =>
      _c.put('/api/entries/$date', body: body, query: _owner());

  Future<void> deleteEntry(String date) => _c.delete('/api/entries/$date', query: _owner());

  Future<List<WeightLog>> getWeights(String from, String to) async {
    final j = await _c.get('/api/weights', query: _owner({'from': from, 'to': to})) as List;
    return j.map((e) => WeightLog.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// Poids seul : la composition corporelle déjà enregistrée ce jour-là est conservée.
  Future<void> saveWeight(String date, double kg) => saveWeighIn(date, {'weightKg': kg});

  /// Pesée avec composition corporelle ; une mesure absente (null) garde la valeur déjà enregistrée.
  Future<void> saveWeighIn(String date, Map<String, Object?> body) => _c.put('/api/weights/$date', body: body, query: _owner());

  /// Lit un relevé de balance collé en texte, sans rien enregistrer.
  Future<ParsedWeighIn> parseWeightText(String text) async =>
      ParsedWeighIn.fromJson(await _c.post('/api/weights/parse', body: {'text': text}) as Map<String, dynamic>);

  Future<void> deleteWeight(String date) => _c.delete('/api/weights/$date', query: _owner());

  Future<Achievements> getAchievements(String today) async => Achievements.fromJson(
        await _c.get('/api/achievements', query: _owner({'today': today})) as Map<String, dynamic>,
      );

  Future<Stats> getStats(StatsPeriod period, String date, String today) async => Stats.fromJson(
        await _c.get('/api/stats', query: _owner({'period': period.api, 'date': date, 'today': today}))
            as Map<String, dynamic>,
      );

  Future<SharesOverview> getShares() async =>
      SharesOverview.fromJson(await _c.get('/api/shares') as Map<String, dynamic>);

  Future<void> requestShare(String email, SharePermission p) =>
      _c.post('/api/shares/requests', body: {'email': email, 'permission': p.api});

  Future<void> acceptShare(String id, SharePermission p) =>
      _c.post('/api/shares/$id/accept', body: {'permission': p.api});

  Future<void> setSharePermission(String id, SharePermission p) =>
      _c.put('/api/shares/$id', body: {'permission': p.api});

  Future<void> deleteShare(String id) => _c.delete('/api/shares/$id');

  Future<List<ApiKey>> getApiKeys() async {
    final j = await _c.get('/api/api-keys') as List;
    return j.map((k) => ApiKey.fromJson(k as Map<String, dynamic>)).toList();
  }

  Future<CreatedApiKey> createApiKey(String name, int? expiresInDays) async => CreatedApiKey.fromJson(
        await _c.post('/api/api-keys', body: {'name': name, 'expiresInDays': expiresInDays}) as Map<String, dynamic>,
      );

  Future<void> revokeApiKey(String id) => _c.delete('/api/api-keys/$id');
}
