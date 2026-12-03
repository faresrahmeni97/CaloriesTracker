import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

import 'core/api/api_client.dart';
import 'core/auth/auth_service.dart';
import 'core/stores.dart';
import 'core/theme.dart';
import 'features/auth/auth_page.dart';
import 'features/onboarding/onboarding.dart';
import 'features/shell/shell.dart';
import 'shared/activity_rings.dart';
import 'shared/ui.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('fr_FR');

  // iPhone 12 et Galaxy S23 Ultra : un téléphone se tient droit, comme sur le web.
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  // Plein écran sous l'encoche, le poinçon de la caméra et la barre de gestes.
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.transparent,
    systemNavigationBarDividerColor: Colors.transparent,
    systemNavigationBarIconBrightness: Brightness.light,
    systemNavigationBarContrastEnforced: false,
  ));

  final client = ApiClient();
  final auth = AuthService(client);
  final store = TrackingStore(client, auth);
  runApp(App(auth: auth, store: store));
}

class App extends StatelessWidget {
  const App({super.key, required this.auth, required this.store});

  final AuthService auth;
  final TrackingStore store;

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider.value(value: auth),
        ChangeNotifierProvider.value(value: store),
        ChangeNotifierProvider.value(value: store.rings),
        ChangeNotifierProvider.value(value: store.achievements),
      ],
      child: MaterialApp(
        title: 'Calories',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        themeMode: ThemeMode.dark,
        locale: const Locale('fr', 'FR'),
        supportedLocales: const [Locale('fr', 'FR')],
        localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
        scrollBehavior: const BouncyScroll(),
        builder: (context, child) {
          // Les réglages de taille de police du téléphone sont respectés, mais bornés : la mise en page tient.
          final mq = MediaQuery.of(context);
          return MediaQuery(
            data: mq.copyWith(textScaler: mq.textScaler.clamp(minScaleFactor: 0.9, maxScaleFactor: 1.25)),
            child: DefaultTextStyle(style: T.base, child: ColoredBox(color: C.bg, child: child!)),
          );
        },
        home: const _Gate(),
      ),
    );
  }
}

/// Aiguillage : connexion → onboarding → app, avec un fondu entre chaque étape (les guards du web).
class _Gate extends StatefulWidget {
  const _Gate();

  @override
  State<_Gate> createState() => _GateState();
}

class _GateState extends State<_Gate> {
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    context.read<AuthService>().restoreSession().whenComplete(() {
      if (mounted) setState(() => _ready = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final Widget page;
    if (!_ready) {
      page = const _Splash(key: ValueKey('splash'));
    } else if (!auth.isLoggedIn) {
      page = const AuthPage(key: ValueKey('auth'));
    } else if (!auth.user!.onboardingCompleted) {
      page = const Onboarding(key: ValueKey('onboarding'));
    } else {
      page = const Shell(key: ValueKey('shell'));
    }

    return Scaffold(
      backgroundColor: C.bg,
      resizeToAvoidBottomInset: false,
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 450),
        switchInCurve: Ease.spring,
        switchOutCurve: Curves.easeOut,
        transitionBuilder: (child, anim) => FadeTransition(opacity: anim, child: child),
        child: page,
      ),
    );
  }
}

/// Écran de démarrage : les trois anneaux, le temps de restaurer la session.
class _Splash extends StatelessWidget {
  const _Splash({super.key});

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: ActivityRings(
        size: 120,
        data: [
          RingData(key: 'k', label: 'Calories', value: 0.82, goal: 1, color: C.calories, colorEnd: C.caloriesEnd),
          RingData(key: 'p', label: 'Protéines', value: 0.68, goal: 1, color: C.protein, colorEnd: C.proteinEnd),
          RingData(key: 'f', label: 'Fibres', value: 0.55, goal: 1, color: C.fiber, colorEnd: C.fiberEnd),
        ],
      ),
    );
  }
}
