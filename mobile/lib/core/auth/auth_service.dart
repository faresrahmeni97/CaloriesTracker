import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../api/api_client.dart';
import '../api/models.dart';

const _accessKey = 'ct.access';
const _refreshKey = 'ct.refresh';

class AuthService extends ChangeNotifier {
  AuthService(this._client) {
    _client.onRefresh = refresh;
    _client.onSessionExpired = sessionExpired;
  }

  final ApiClient _client;
  final _storage = const FlutterSecureStorage();

  UserDto? _user;
  String? _refreshToken;

  UserDto? get user => _user;
  bool get isLoggedIn => _user != null;

  /// Appelé au démarrage : restaure la session si un refresh token existe.
  Future<void> restoreSession() async {
    try {
      _client.accessToken = await _storage.read(key: _accessKey);
      _refreshToken = await _storage.read(key: _refreshKey);
    } catch (_) {
      _refreshToken = null;
    }
    if (_refreshToken == null) return;
    try {
      _user = UserDto.fromJson(await _client.get('/api/auth/me') as Map<String, dynamic>);
    } on ApiException catch (e) {
      // Hors ligne : on garde la session pour la prochaine ouverture.
      if (e.status == 401 || e.status == 403) await _clear();
    }
    notifyListeners();
  }

  Future<UserDto> login(String email, String password) async {
    final r = await _client.post('/api/auth/login', body: {'email': email, 'password': password}, auth: false);
    return _store(AuthResponse.fromJson(r as Map<String, dynamic>));
  }

  Future<UserDto> register(String displayName, String email, String password) async {
    final r = await _client.post(
      '/api/auth/register',
      body: {'displayName': displayName, 'email': email, 'password': password},
      auth: false,
    );
    return _store(AuthResponse.fromJson(r as Map<String, dynamic>));
  }

  /// Un seul refresh à la fois (partagé par ApiClient). Renvoie le nouveau jeton, ou null.
  Future<String?> refresh() async {
    final token = _refreshToken;
    if (token == null) return null;
    try {
      final r = await _client.post('/api/auth/refresh', body: {'refreshToken': token}, auth: false);
      final auth = AuthResponse.fromJson(r as Map<String, dynamic>);
      await _store(auth, notify: false);
      return auth.accessToken;
    } on ApiException {
      await _clear();
      return null;
    }
  }

  Future<void> logout() async {
    final token = _refreshToken;
    if (token != null && _client.accessToken != null) {
      try {
        await _client.post('/api/auth/logout', body: {'refreshToken': token});
      } catch (_) {}
    }
    await _clear();
  }

  Future<void> changePassword(String current, String next) =>
      _client.post('/api/auth/change-password', body: {'currentPassword': current, 'newPassword': next});

  void markOnboarded() {
    final u = _user;
    if (u != null && !u.onboardingCompleted) {
      _user = u.copyWith(onboardingCompleted: true);
      notifyListeners();
    }
  }

  /// Session expirée côté serveur : retour à l'écran de connexion.
  void sessionExpired() {
    _clear();
  }

  Future<UserDto> _store(AuthResponse r, {bool notify = true}) async {
    _client.accessToken = r.accessToken;
    _refreshToken = r.refreshToken;
    _user = r.user;
    try {
      await _storage.write(key: _accessKey, value: r.accessToken);
      await _storage.write(key: _refreshKey, value: r.refreshToken);
    } catch (_) {}
    if (notify) notifyListeners();
    return r.user;
  }

  Future<void> _clear() async {
    _client.accessToken = null;
    _refreshToken = null;
    _user = null;
    try {
      await _storage.delete(key: _accessKey);
      await _storage.delete(key: _refreshKey);
    } catch (_) {}
    notifyListeners();
  }
}
