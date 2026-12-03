import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_service.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/activity_rings.dart';
import '../../shared/ui.dart';

const _demoRings = [
  RingData(key: 'k', label: 'Calories', value: 0.82, goal: 1, color: C.calories, colorEnd: C.caloriesEnd),
  RingData(key: 'p', label: 'Protéines', value: 0.68, goal: 1, color: C.protein, colorEnd: C.proteinEnd),
  RingData(key: 'f', label: 'Fibres', value: 0.55, goal: 1, color: C.fiber, colorEnd: C.fiberEnd),
];

class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  bool _register = false;
  bool _loading = false;
  String? _error;
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  bool get _valid {
    if (_email.text.trim().isEmpty || _password.text.isEmpty) return false;
    if (_register && (_name.text.trim().isEmpty || _password.text.length < 8)) return false;
    return true;
  }

  Future<void> _submit() async {
    if (!_valid || _loading) return;
    FocusScope.of(context).unfocus();
    final auth = context.read<AuthService>();
    final store = context.read<TrackingStore>();
    setState(() {
      _loading = true;
      _error = null;
    });
    store.reset();
    try {
      if (_register) {
        await auth.register(_name.text.trim(), _email.text.trim(), _password.text);
      } else {
        await auth.login(_email.text.trim(), _password.text);
      }
      HapticFeedback.mediumImpact();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _loading = false;
        _error = e.message;
      });
    }
  }

  void _toggle() => setState(() {
        _register = !_register;
        _error = null;
      });

  @override
  Widget build(BuildContext context) {
    final pad = MediaQuery.paddingOf(context);
    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      child: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.fromLTRB(20, pad.top + 48, 20, pad.bottom + 40),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: AutofillGroup(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Rise(
                    child: Column(children: [
                      const ActivityRings(data: _demoRings, size: 120),
                      const SizedBox(height: 20),
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 300),
                        child: Text(_register ? 'Créer un compte' : 'Bon retour', key: ValueKey(_register), textAlign: TextAlign.center, style: T.largeTitle),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        _register ? 'Suivez vos calories, vos macros et votre poids, jour après jour.' : 'Connectez-vous pour retrouver vos anneaux.',
                        textAlign: TextAlign.center,
                        style: T.subtitle,
                      ),
                      const SizedBox(height: 24),
                    ]),
                  ),
                  Rise(
                    delay: const Duration(milliseconds: 80),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_error != null) ErrorBanner(_error!),
                        AnimatedSize(
                          duration: const Duration(milliseconds: 350),
                          curve: Ease.spring,
                          alignment: Alignment.topCenter,
                          child: _register
                              ? Field(label: 'Prénom', controller: _name, autofill: const [AutofillHints.givenName], onChanged: (_) => setState(() {}), textInputAction: TextInputAction.next)
                              : const SizedBox(width: double.infinity),
                        ),
                        Field(label: 'Email', controller: _email, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], onChanged: (_) => setState(() {}), textInputAction: TextInputAction.next),
                        Field(
                          label: 'Mot de passe',
                          controller: _password,
                          obscure: true,
                          autofill: [_register ? AutofillHints.newPassword : AutofillHints.password],
                          onChanged: (_) => setState(() {}),
                          textInputAction: TextInputAction.done,
                          onSubmitted: (_) => _submit(),
                        ),
                        if (_register)
                          const Padding(
                            padding: EdgeInsets.fromLTRB(4, 0, 4, 6),
                            child: Text('8 caractères minimum, avec au moins une lettre et un chiffre.', style: TextStyle(fontSize: 12, color: C.text3)),
                          ),
                        const SizedBox(height: 8),
                        AppButton(_register ? 'Continuer' : 'Se connecter', loading: _loading, onPressed: _valid ? _submit : null),
                      ],
                    ),
                  ),
                  const SizedBox(height: 24),
                  Center(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(_register ? 'Déjà un compte ? ' : 'Pas encore de compte ? ', style: const TextStyle(fontSize: 15, color: C.text2)),
                        Pressable(onTap: _toggle, child: Text(_register ? 'Se connecter' : 'Créer un compte', style: const TextStyle(fontSize: 15, color: C.accent))),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
