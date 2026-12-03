import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_service.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/date_field.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import '../onboarding/goals_draft.dart';
import 'api_keys_section.dart';
import 'sharing_section.dart';

class _GoalField {
  const _GoalField(this.key, this.label, this.unit, {this.color, this.decimal = false});
  final String key, label, unit;
  final Color? color;
  final bool decimal;
}

const _fields = [
  _GoalField('dailyCaloriesMax', 'Calories max / jour', 'kcal', color: C.calories),
  _GoalField('activeCaloriesGoal', 'Objectif actives', 'kcal', color: C.burned),
  _GoalField('stepsGoal', 'Objectif de pas', 'pas', color: C.steps),
  _GoalField('proteinMinG', 'Protéines min', 'g', color: C.protein),
  _GoalField('fiberMinG', 'Fibres min', 'g', color: C.fiber),
  _GoalField('carbsMaxG', 'Glucides max', 'g', color: C.carbs),
  _GoalField('fatMaxG', 'Lipides max', 'g', color: C.fat),
  _GoalField('maintenanceCalories', 'Dépense hors sport', 'kcal'),
  _GoalField('heightCm', 'Taille', 'cm'),
  _GoalField('initialWeightKg', 'Poids de départ', 'kg', decimal: true),
  _GoalField('targetWeightKg', 'Poids visé', 'kg', decimal: true),
];

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late final TrackingStore _store;
  GoalsDraft? _draft;
  bool _saving = false;
  String? _goalsMsg;
  bool _goalsOk = false;
  String? _pwdMsg;
  bool _pwdOk = false;
  final _cur = TextEditingController();
  final _new = TextEditingController();

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _store.addListener(_sync);
    _store.loadGoals(force: true).catchError((_) => null);
    _sync();
  }

  @override
  void dispose() {
    _store.removeListener(_sync);
    _draft?.dispose();
    _cur.dispose();
    _new.dispose();
    super.dispose();
  }

  /// Formulaire = ses propres objectifs ; vide pendant la consultation d'un autre suivi.
  void _sync() {
    final g = _store.goals;
    if (_store.isOther || g == null) {
      if (_draft != null) {
        _draft!.dispose();
        _draft = null;
      }
    } else if (_draft == null) {
      _draft = GoalsDraft(g);
    }
    if (mounted) setState(() {});
  }

  Future<void> _saveGoals() async {
    final d = _draft;
    if (d == null) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _goalsMsg = null;
    });
    try {
      final g = await _store.saveGoals(d.toUpsert());
      HapticFeedback.mediumImpact();
      d.dispose();
      setState(() {
        _draft = GoalsDraft(g);
        _saving = false;
        _goalsOk = true;
        _goalsMsg = 'Objectifs mis à jour.';
      });
    } on ApiException catch (e) {
      setState(() {
        _saving = false;
        _goalsOk = false;
        _goalsMsg = e.message;
      });
    }
  }

  Future<void> _changePassword() async {
    FocusScope.of(context).unfocus();
    setState(() => _pwdMsg = null);
    try {
      await context.read<AuthService>().changePassword(_cur.text, _new.text);
      HapticFeedback.mediumImpact();
      setState(() {
        _pwdOk = true;
        _pwdMsg = 'Mot de passe modifié.';
        _cur.clear();
        _new.clear();
      });
    } on ApiException catch (e) {
      setState(() {
        _pwdOk = false;
        _pwdMsg = e.message;
      });
    }
  }

  Future<void> _logout() async {
    _store.reset();
    await context.read<AuthService>().logout();
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final user = auth.user;
    final initial = (user?.displayName ?? '?').characters.firstOrNull?.toUpperCase() ?? '?';
    final d = _draft;
    final viewed = _store.viewed;

    return PageScroll(
      onRefresh: () async {
        await _store.loadGoals(force: true);
      },
      topExtra: _store.isOther ? 56 : 0,
      children: [
        const LargeTitle('Profil'),
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Rise(
            child: AppCard(
              child: Row(children: [
                Container(
                  width: 56,
                  height: 56,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5E5CE6), Color(0xFFBF5AF2)])),
                  child: Text(initial, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(user?.displayName ?? '', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600)),
                    Text(user?.email ?? '', style: T.muted, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ]),
                ),
              ]),
            ),
          ),
        ),

        const SectionTitle('Objectifs'),
        if (viewed != null)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Padding(padding: const EdgeInsets.only(bottom: 14), child: Text('Vous consultez le suivi de ${viewed.displayName}. Revenez au vôtre pour modifier vos objectifs.', style: T.muted)),
              AppButton('Revenir à mon suivi', style: BtnStyle.secondary, onPressed: () => _store.viewProfile(null)),
            ]),
          )
        else if (d != null)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (_goalsMsg != null) ErrorBanner(_goalsMsg!, ok: _goalsOk),
              LayoutBuilder(builder: (context, box) {
                final two = box.maxWidth >= 300;
                Widget f(_GoalField g) => Field(label: g.label, controller: d.c[g.key]!, unit: g.unit, swatch: g.color, number: true, decimal: g.decimal, hint: '—');
                final date = DateField(label: 'Début du régime', value: d.startDate, onChanged: (v) => setState(() => d.startDate = v));
                final all = [..._fields.map(f), date];
                if (!two) return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: all);
                final rows = <Widget>[];
                for (var i = 0; i < all.length; i += 2) {
                  rows.add(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(child: all[i]),
                    const SizedBox(width: 12),
                    Expanded(child: i + 1 < all.length ? all[i + 1] : const SizedBox.shrink()),
                  ]));
                }
                return Column(children: rows);
              }),
              AppButton(_saving ? 'Enregistrement…' : 'Enregistrer les objectifs', onPressed: _saving ? null : _saveGoals),
            ]),
          )
        else
          const Skeleton(height: 220),

        const SharingSection(),
        const ApiKeysSection(),

        const SectionTitle('Sécurité'),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (_pwdMsg != null) ErrorBanner(_pwdMsg!, ok: _pwdOk),
            Field(label: 'Mot de passe actuel', controller: _cur, obscure: true, autofill: const [AutofillHints.password], onChanged: (_) => setState(() {})),
            Field(label: 'Nouveau mot de passe', controller: _new, obscure: true, autofill: const [AutofillHints.newPassword], onChanged: (_) => setState(() {})),
            AppButton('Changer le mot de passe', style: BtnStyle.secondary, onPressed: _cur.text.isEmpty || _new.text.length < 8 ? null : _changePassword),
            const Padding(padding: EdgeInsets.fromLTRB(4, 10, 4, 0), child: Text('Vos autres sessions seront déconnectées.', style: T.small)),
          ]),
        ),

        Padding(
          padding: const EdgeInsets.only(top: 28),
          child: ListGroup(children: [
            ListRow(onTap: _logout, child: const Center(child: Text('Se déconnecter', style: TextStyle(fontSize: 17, color: C.bad)))),
          ]),
        ),
      ],
    );
  }
}
