import 'package:calories_tracker/core/api/api_client.dart';
import 'package:calories_tracker/core/auth/auth_service.dart';
import 'package:calories_tracker/core/i18n/i18n.dart';
import 'package:calories_tracker/core/stores.dart';
import 'package:calories_tracker/core/theme.dart';
import 'package:calories_tracker/core/util/dates.dart';
import 'package:calories_tracker/features/profile/profile.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _user = '{"id":"u1","email":"fares@example.fr","displayName":"Fares Rahmani","role":"User","language":"fr","onboardingCompleted":true,"createdAt":"2026-11-01T00:00:00Z"}';

/// API simulée : un utilisateur, ses objectifs, aucun partage ni clé.
http.Client fakeApi() => MockClient((req) async {
      final p = req.url.path;
      final body = switch (p) {
        '/api/auth/login' => '{"accessToken":"a","refreshToken":"r","user":$_user}',
        '/api/goals' =>
          '{"dailyCaloriesMax":2000,"activeCaloriesGoal":500,"stepsGoal":10000,"maintenanceCalories":2200,"proteinMinG":120,"fiberMinG":25,"carbsMaxG":220,"fatMaxG":70,"initialWeightKg":90,"targetWeightKg":85,"heightCm":180,"startDate":"2026-11-02"}',
        '/api/shares' => '{"incoming":[],"outgoing":[]}',
        '/api/api-keys' => '[]',
        _ => null,
      };
      return body == null ? http.Response('', 404) : http.Response.bytes(body.codeUnits, 200, headers: {'content-type': 'application/json'});
    });

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await initializeDateFormatting();
  });

  tearDown(() => I18n.instance.set('fr'));

  test('tr : français par défaut, anglais traduit, paramètres remplacés', () async {
    await I18n.instance.set('fr');
    expect(tr('Profil'), 'Profil');
    expect(tr('Reste {n} kcal', {'n': '250'}), 'Reste 250 kcal');
    await I18n.instance.set('en');
    expect(tr('Profil'), 'Profile');
    expect(tr('Reste {n} kcal', {'n': '250'}), '250 kcal left');
    // Texte sans traduction : le français reste affiché.
    expect(tr('Texte inconnu'), 'Texte inconnu');
  });

  test('dates et nombres suivent la langue', () async {
    await I18n.instance.set('fr');
    expect(formatLongDay('2026-12-07'), 'Lundi 7 décembre');
    expect(n0(12500), '12 500');
    await I18n.instance.set('en');
    expect(formatLongDay('2026-12-07'), 'Monday, December 7');
    expect(n0(12500), '12,500');
  });

  testWidgets('profil en français puis en anglais', (tester) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    final client = ApiClient(client: fakeApi());
    final auth = AuthService(client);
    final store = TrackingStore(client, auth);
    await tester.runAsync(() => auth.login('fares@example.fr', 'secret123'));

    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider.value(value: auth),
        ChangeNotifierProvider.value(value: store),
      ],
      child: MaterialApp(theme: buildTheme(), home: const Scaffold(body: ProfilePage())),
    ));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('Profil'), findsOneWidget);
    expect(find.text('Fares Rahmani'), findsOneWidget);
    expect(find.text('FR'), findsOneWidget); // initiales de Fares Rahmani
    expect(find.text('Réglages généraux'), findsOneWidget);
    expect(find.text('Objectifs'), findsOneWidget);
    expect(find.text('Français'), findsOneWidget); // valeur de la ligne Langue
    expect(find.text('2 000 kcal'), findsOneWidget);

    await tester.runAsync(() => I18n.instance.set('en'));
    rebuildAll(tester.element(find.byType(MaterialApp)));
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('Profile'), findsOneWidget);
    expect(find.text('General settings'), findsOneWidget);
    expect(find.text('Goals'), findsOneWidget);
    expect(find.text('2,000 kcal'), findsOneWidget);
    expect(find.text('English'), findsOneWidget);

    // La ligne Objectifs ouvre la feuille d'édition, traduite elle aussi.
    await tester.tap(find.text('Goals'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('MAX CALORIES / DAY'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('vitrine des animations : ouverte depuis le profil, chaque ligne joue son animation', (tester) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    final client = ApiClient(client: fakeApi());
    final auth = AuthService(client);
    final store = TrackingStore(client, auth);
    await tester.runAsync(() => auth.login('fares@example.fr', 'secret123'));
    await tester.pumpWidget(MultiProvider(
      providers: [ChangeNotifierProvider.value(value: auth), ChangeNotifierProvider.value(value: store)],
      child: MaterialApp(theme: buildTheme(), home: const Scaffold(body: ProfilePage())),
    ));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pump(const Duration(seconds: 1));

    await tester.scrollUntilVisible(find.text('Vitrine des animations'), 200);
    await tester.tap(find.text('Vitrine des animations'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(store.showcase.value, isTrue);
    expect(find.text('Objectifs du jour'), findsOneWidget);

    // Objectif du jour : la soie ; défi : son effet rare (ici les bulles du Prisme, montré sous son nom d'effet).
    await tester.tap(find.text('Calories').first);
    expect(store.rings.queue.single.fx.style.name, 'silk');
    store.rings.reset();
    await tester.scrollUntilVisible(find.text('Prisme'), 200);
    await tester.ensureVisible(find.text('Prisme'));
    await tester.pump();
    await tester.tap(find.text('Prisme'));
    expect(store.rings.queue.single.fx.style.name, 'bubbles');
    store.rings.reset();

    await tester.ensureVisible(find.text('Profil'));
    await tester.pump();
    await tester.tap(find.text('Profil'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(store.showcase.value, isFalse);
    expect(find.text('Réglages généraux'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
