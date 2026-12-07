import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../i18n/i18n.dart';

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
      _setUser(UserDto.fromJson(await _client.get('/api/auth/me') as Map<String, dynamic>));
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
      body: {'displayName': displayName, 'email': email, 'password': password, 'language': I18n.instance.lang},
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

  /// Modifie le nom affiché et/ou la langue (appliquée tout de suite, puis enregistrée sur le compte).
  Future<UserDto> updateProfile({String? displayName, String? language}) async {
    if (language != null) await I18n.instance.set(language);
    final r = await _client.put('/api/auth/me', body: {
      if (displayName != null) 'displayName': displayName,
      if (language != null) 'language': language,
    });
    final u = _setUser(UserDto.fromJson(r as Map<String, dynamic>));
    notifyListeners();
    return u;
  }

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
    _setUser(r.user);
    try {
      await _storage.write(key: _accessKey, value: r.accessToken);
      await _storage.write(key: _refreshKey, value: r.refreshToken);
    } catch (_) {}
    if (notify) notifyListeners();
    return r.user;
  }

  /// La langue enregistrée sur le compte suit l'utilisateur d'un appareil à l'autre.
  UserDto _setUser(UserDto u) {
    if (isLang(u.language)) I18n.instance.set(u.language);
    _user = u;
    return u;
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
