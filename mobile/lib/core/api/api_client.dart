import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../i18n/i18n.dart';

/// URL de l'API. Surchargeable : `flutter run --dart-define=API_URL=http://10.0.2.2:5092`.
const String kApiUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: 'https://caloriestracker-jnm8.onrender.com',
);

class ApiException implements Exception {
  ApiException(this.message, {this.status = 0});

  final String message;
  final int status;

  bool get notFound => status == 404;

  @override
  String toString() => message;
}

/// Équivalent de `describeError` côté web : message lisible depuis la réponse ProblemDetails.
ApiException _fromResponse(http.Response r) {
  if (r.statusCode == 429) return ApiException(tr('Trop de tentatives. Patientez une minute.'), status: 429);
  try {
    final body = jsonDecode(utf8.decode(r.bodyBytes));
    if (body is Map<String, dynamic>) {
      final errors = body['errors'];
      if (errors is Map && errors.isNotEmpty) {
        final text = errors.values.expand((v) => v is List ? v : [v]).join(' ');
        return ApiException(text, status: r.statusCode);
      }
      final msg = body['detail'] ?? body['title'];
      if (msg is String && msg.isNotEmpty) return ApiException(msg, status: r.statusCode);
    }
  } catch (_) {}
  return ApiException(tr('Une erreur est survenue.'), status: r.statusCode);
}

typedef TokenRefresher = Future<String?> Function();

/// Client HTTP JSON : Bearer automatique, un seul refresh partagé en cas de 401.
class ApiClient {
  ApiClient({http.Client? client}) : _http = client ?? http.Client();

  final http.Client _http;

  String? accessToken;
  TokenRefresher? onRefresh;
  void Function()? onSessionExpired;

  Future<String?>? _refreshing;

  Uri _uri(String path, Map<String, String?>? query) {
    final base = Uri.parse(kApiUrl);
    final q = <String, String>{
      for (final e in (query ?? {}).entries)
        if (e.value != null) e.key: e.value!,
    };
    return base.replace(path: '${base.path}$path'.replaceAll('//', '/'), queryParameters: q.isEmpty ? null : q);
  }

  Future<dynamic> get(String path, {Map<String, String?>? query, bool auth = true}) =>
      _send('GET', path, query: query, auth: auth);

  Future<dynamic> post(String path, {Object? body, Map<String, String?>? query, bool auth = true}) =>
      _send('POST', path, body: body, query: query, auth: auth);

  Future<dynamic> put(String path, {Object? body, Map<String, String?>? query}) =>
      _send('PUT', path, body: body, query: query);

  Future<dynamic> delete(String path, {Map<String, String?>? query}) => _send('DELETE', path, query: query);

  Future<dynamic> _send(
    String method,
    String path, {
    Object? body,
    Map<String, String?>? query,
    bool auth = true,
    bool retried = false,
  }) async {
    final req = http.Request(method, _uri(path, query));
    req.headers['Accept'] = 'application/json';
    // Messages d'erreur et trophées dans la langue de l'interface.
    req.headers['Accept-Language'] = I18n.instance.lang;
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    if (auth && accessToken != null) req.headers['Authorization'] = 'Bearer $accessToken';

    http.Response res;
    try {
      res = await http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 75)));
    } on TimeoutException {
      throw ApiException(tr('Le serveur met trop de temps à répondre. Il démarre peut-être : réessayez dans quelques secondes.'));
    } on SocketException {
      throw ApiException(tr('Impossible de joindre le serveur. Il démarre peut-être (plan gratuit) : réessayez dans quelques secondes.'));
    } on http.ClientException {
      throw ApiException(tr('Impossible de joindre le serveur. Il démarre peut-être (plan gratuit) : réessayez dans quelques secondes.'));
    }

    if (res.statusCode == 401 && auth && !retried && onRefresh != null) {
      _refreshing ??= onRefresh!().whenComplete(() => _refreshing = null);
      final token = await _refreshing;
      if (token == null) {
        onSessionExpired?.call();
        throw _fromResponse(res);
      }
      return _send(method, path, body: body, query: query, auth: auth, retried: true);
    }

    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (res.bodyBytes.isEmpty) return null;
      try {
        return jsonDecode(utf8.decode(res.bodyBytes));
      } catch (_) {
        return null;
      }
    }
    throw _fromResponse(res);
  }
}
