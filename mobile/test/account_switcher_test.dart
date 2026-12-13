import 'package:calories_tracker/core/api/api_client.dart';
import 'package:calories_tracker/core/api/models.dart';
import 'package:calories_tracker/core/auth/auth_service.dart';
import 'package:calories_tracker/core/stores.dart';
import 'package:calories_tracker/core/theme.dart';
import 'package:calories_tracker/shared/account_switcher.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';

Share _share(String id, String name) => Share(
      id: 's$id',
      owner: ShareUser(id: id, displayName: name, email: '$id@example.fr'),
      viewer: ShareUser(id: 'me', displayName: 'Fares', email: 'me@example.fr'),
      pending: false,
      permission: SharePermission.read,
    );

void main() {
  testWidgets('avatar : un glissé change de suivi, un appui ouvre le profil', (tester) async {
    // Aucune vraie requête : toute lecture d'API échoue en silence.
    final client = ApiClient(client: MockClient((_) async => http.Response('{}', 404)));
    final auth = AuthService(client);
    final store = TrackingStore(client, auth);
    store.setShares(SharesOverview(incoming: [], outgoing: [_share('w1', 'Wijden'), _share('a1', 'Alex')]));
    expect(store.sharedWithMe.map((s) => s.owner.displayName), ['Alex', 'Wijden']);

    await tester.pumpWidget(MaterialApp(
      theme: buildTheme(),
      home: MultiProvider(
        providers: [
          ChangeNotifierProvider.value(value: auth),
          ChangeNotifierProvider.value(value: store),
        ],
        child: const Scaffold(body: Center(child: AccountSwitcher())),
      ),
    ));

    final avatar = find.byType(AccountSwitcher);
    // Vers le bas : compte suivant (Alex), puis Wijden.
    await tester.drag(avatar, const Offset(0, 40));
    expect(store.viewed?.ownerId, 'a1');
    // L'étiquette du compte choisi apparaît à côté de l'avatar.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Alex'), findsOneWidget);
    await tester.pumpAndSettle();

    await tester.drag(avatar, const Offset(0, 40));
    await tester.pumpAndSettle();
    expect(store.viewed?.ownerId, 'w1');

    // Vers le haut : retour en arrière ; encore une fois : mon suivi.
    await tester.drag(avatar, const Offset(0, -40));
    await tester.pumpAndSettle();
    expect(store.viewed?.ownerId, 'a1');
    await tester.drag(avatar, const Offset(0, -40));
    await tester.pumpAndSettle();
    expect(store.viewed, isNull);

    // Un petit glissé ne change rien.
    await tester.drag(avatar, const Offset(0, 10));
    await tester.pumpAndSettle();
    expect(store.viewed, isNull);

    await tester.tap(avatar);
    expect(store.tabRequest.value, 5);
    expect(tester.takeException(), isNull);
  });
}
