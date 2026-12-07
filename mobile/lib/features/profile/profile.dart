import 'package:flutter/cupertino.dart' show CupertinoActionSheet, CupertinoActionSheetAction, showCupertinoModalPopup;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/auth/auth_service.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/date_field.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';
import '../onboarding/goals_draft.dart';
import 'api_keys_section.dart';
import 'sharing_section.dart';

class _GoalField {
  const _GoalField(this.key, this.label, this.unit, {this.color, this.decimal = false});
  final String key, label, unit;
  final Color? color;
  final bool decimal;
}

/// Objectifs du jour (les anneaux et les barres du Résumé).
const _daily = [
  _GoalField('dailyCaloriesMax', 'Calories max / jour', 'kcal', color: C.calories),
  _GoalField('activeCaloriesGoal', 'Objectif actives', 'kcal', color: C.burned),
  _GoalField('stepsGoal', 'Objectif de pas', 'pas', color: C.steps),
  _GoalField('proteinMinG', 'Protéines min', 'g', color: C.protein),
  _GoalField('fiberMinG', 'Fibres min', 'g', color: C.fiber),
  _GoalField('carbsMaxG', 'Glucides max', 'g', color: C.carbs),
  _GoalField('fatMaxG', 'Lipides max', 'g', color: C.fat),
];

/// Corps et repères de la courbe de poids.
const _body = [
  _GoalField('initialWeightKg', 'Poids de départ', 'kg', decimal: true),
  _GoalField('targetWeightKg', 'Poids visé', 'kg', decimal: true),
  _GoalField('heightCm', 'Taille', 'cm'),
  _GoalField('maintenanceCalories', 'Dépense hors sport', 'kcal'),
];

double? _goalValue(Goals g, String key) => switch (key) {
      'dailyCaloriesMax' => g.dailyCaloriesMax,
      'activeCaloriesGoal' => g.activeCaloriesGoal,
      'stepsGoal' => g.stepsGoal,
      'proteinMinG' => g.proteinMinG,
      'fiberMinG' => g.fiberMinG,
      'carbsMaxG' => g.carbsMaxG,
      'fatMaxG' => g.fatMaxG,
      'initialWeightKg' => g.initialWeightKg,
      'targetWeightKg' => g.targetWeightKg,
      'heightCm' => g.heightCm,
      'maintenanceCalories' => g.maintenanceCalories,
      _ => null,
    };

/// Profil façon Réglages iOS : carte d'identité, langue, objectifs en lecture (édition dans une feuille),
/// partage, accès Claude, sécurité et déconnexion.
class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late final TrackingStore _store;
  String? _goalsMsg;
  String? _pwdMsg;
  bool _savingLang = false;

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _store.addListener(_onStore);
    _store.loadGoals(force: true).catchError((_) => null);
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    super.dispose();
  }

  void _onStore() {
    if (mounted) setState(() {});
  }

  /// La langue change tout de suite ; l'enregistrement sur le compte suit en arrière-plan.
  Future<void> _chooseLanguage(String value) async {
    if (value == I18n.instance.lang || _savingLang) return;
    HapticFeedback.selectionClick();
    setState(() => _savingLang = true);
    try {
      await context.read<AuthService>().updateProfile(language: value);
    } on ApiException {
      // Hors ligne : la langue reste appliquée sur cet appareil.
    } finally {
      if (mounted) setState(() => _savingLang = false);
    }
  }

  Future<void> _editName() async {
    final auth = context.read<AuthService>();
    final saved = await showGlassSheet<bool>(
      context,
      title: tr('Modifier le nom'),
      builder: (_) => _NameSheet(auth: auth),
    );
    if (saved == true) HapticFeedback.mediumImpact();
  }

  Future<void> _editGoals() async {
    if (_store.isOther || _store.goals == null) return;
    final ctl = _SheetCtl();
    final saved = await showGlassSheet<bool>(
      context,
      title: tr('Objectifs'),
      action: ListenableBuilder(
        listenable: ctl,
        builder: (_, _) => AppButton('OK', style: BtnStyle.ghost, onPressed: ctl.busy ? null : () => ctl.save?.call()),
      ),
      builder: (_) => _GoalsSheet(store: _store, ctl: ctl),
    );
    if (saved == true && mounted) {
      HapticFeedback.mediumImpact();
      setState(() => _goalsMsg = tr('Objectifs mis à jour.'));
    }
  }

  Future<void> _changePassword() async {
    final auth = context.read<AuthService>();
    final saved = await showGlassSheet<bool>(
      context,
      title: tr('Changer le mot de passe'),
      builder: (_) => _PasswordSheet(auth: auth),
    );
    if (saved == true && mounted) {
      HapticFeedback.mediumImpact();
      setState(() => _pwdMsg = tr('Mot de passe modifié.'));
    }
  }

  Future<void> _confirmLogout() async {
    final ok = await showCupertinoModalPopup<bool>(
      context: context,
      builder: (ctx) => CupertinoActionSheet(
        title: Text(tr('Se déconnecter de cet appareil ?')),
        actions: [
          CupertinoActionSheetAction(isDestructiveAction: true, onPressed: () => Navigator.of(ctx).pop(true), child: Text(tr('Se déconnecter'))),
        ],
        cancelButton: CupertinoActionSheetAction(onPressed: () => Navigator.of(ctx).pop(false), child: Text(tr('Annuler'))),
      ),
    );
    if (ok != true || !mounted) return;
    _store.reset();
    await context.read<AuthService>().logout();
  }

  String _show(Goals g, _GoalField f) {
    final v = _goalValue(g, f.key);
    if (v == null) return '—';
    return '${f.decimal ? n1(v) : n0(v)} ${tr(f.unit)}';
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final user = auth.user;
    final viewed = _store.viewed;
    final goals = _store.goals;

    return PageScroll(
      onRefresh: () async {
        await _store.loadGoals(force: true);
      },
      topExtra: _store.isOther ? 56 : 0,
      children: [
        LargeTitle(tr('Profil')),
        Padding(padding: const EdgeInsets.only(top: 8), child: Rise(child: _identity(user))),

        _groupTitle(tr('Langue')),
        ListGroup(children: [for (final l in languages) _languageRow(l)]),
        _footnote(tr('La langue est enregistrée sur votre compte : elle vous suit sur le web et sur mobile.')),

        SectionTitle(
          tr('Objectifs'),
          trailing: !_store.isOther && goals != null ? AppButton(tr('Modifier'), style: BtnStyle.ghost, full: false, onPressed: _editGoals) : null,
        ),
        if (_goalsMsg != null) ErrorBanner(_goalsMsg!, ok: true),
        if (viewed != null)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Text(tr('Vous consultez le suivi de {name}. Revenez au vôtre pour modifier vos objectifs.', {'name': viewed.displayName}), style: T.muted),
              ),
              AppButton(tr('Revenir à mon suivi'), style: BtnStyle.secondary, onPressed: () => _store.viewProfile(null)),
            ]),
          )
        else if (goals != null) ...[
          _groupTitle(tr('Chaque jour'), top: 0),
          ListGroup(children: [for (final f in _daily) _goalRow(goals, f)]),
          _groupTitle(tr('Corps')),
          ListGroup(children: [
            for (final f in _body) _goalRow(goals, f),
            _valueRow(tr('Début du régime'), formatDayFull(goals.startDate.substring(0, 10))),
          ]),
        ] else
          const Skeleton(height: 220),

        const SharingSection(),
        const ApiKeysSection(),

        SectionTitle(tr('Sécurité')),
        if (_pwdMsg != null) ErrorBanner(_pwdMsg!, ok: true),
        ListGroup(children: [
          ListRow(
            onTap: _changePassword,
            child: Row(children: [
              _tile(const Color(0xFF636366), const Svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', size: 18, color: Colors.white, stroke: 1.8)),
              const SizedBox(width: 12),
              Expanded(child: Text(tr('Changer le mot de passe'), style: const TextStyle(fontSize: 17))),
              const _Chevron(),
            ]),
          ),
        ]),
        _footnote(tr('Vos autres sessions seront déconnectées.')),

        Padding(
          padding: const EdgeInsets.only(top: 28),
          child: ListGroup(children: [
            ListRow(onTap: _confirmLogout, child: Center(child: Text(tr('Se déconnecter'), style: const TextStyle(fontSize: 17, color: C.bad)))),
          ]),
        ),
      ],
    );
  }

  Widget _identity(UserDto? user) {
    final parts = (user?.displayName ?? '?').trim().split(RegExp(r'\s+'));
    final initials = parts.take(2).map((p) => p.characters.firstOrNull?.toUpperCase() ?? '').join();
    final created = DateTime.tryParse(user?.createdAt ?? '');
    return AppCard(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        gradient: const RadialGradient(center: Alignment.topLeft, radius: 1.6, colors: [Color(0x38BF5AF2), C.surface]),
        color: C.surface,
      ),
      child: Row(children: [
        Container(
          width: 68,
          height: 68,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5E5CE6), Color(0xFFBF5AF2)]),
            boxShadow: [BoxShadow(color: Color(0x598C5AF0), blurRadius: 20, offset: Offset(0, 6))],
          ),
          child: Text(initials, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Flexible(child: Text(user?.displayName ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700))),
              const SizedBox(width: 6),
              Semantics(
                button: true,
                label: tr('Modifier le nom'),
                child: Pressable(
                  onTap: _editName,
                  child: Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: C.surface2, shape: BoxShape.circle),
                    child: const Svg('<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>', size: 15, color: C.accent),
                  ),
                ),
              ),
            ]),
            Text(user?.email ?? '', style: T.muted, maxLines: 1, overflow: TextOverflow.ellipsis),
            if (created != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(tr('Membre depuis {date}', {'date': dateFormat('MMMM y').format(created.toLocal())}), style: const TextStyle(fontSize: 13, color: C.text3)),
              ),
          ]),
        ),
      ]),
    );
  }

  Widget _languageRow(LanguageOption l) {
    final selected = l.value == I18n.instance.lang;
    final name = tr(l.name);
    return Semantics(
      selected: selected,
      button: true,
      child: ListRow(
        onTap: () => _chooseLanguage(l.value),
        child: Row(children: [
          _tile(
            l.value == 'fr' ? const Color(0xFF0A84FF) : const Color(0xFFFF375F),
            Text(l.code, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: Colors.white)),
            end: l.value == 'fr' ? const Color(0xFF5E5CE6) : const Color(0xFFBF5AF2),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.label, style: const TextStyle(fontSize: 17)),
              if (name != l.label) Text(name, style: const TextStyle(fontSize: 13, color: C.text2)),
            ]),
          ),
          AnimatedOpacity(
            opacity: selected ? 1 : 0,
            duration: const Duration(milliseconds: 200),
            child: const Svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', size: 20, color: C.accent, stroke: 2.5),
          ),
        ]),
      ),
    );
  }

  Widget _goalRow(Goals g, _GoalField f) => ListRow(
        onTap: _editGoals,
        child: Row(children: [
          if (f.color != null) Swatch(f.color!),
          Expanded(child: Text(tr(f.label), style: const TextStyle(fontSize: 17))),
          Text(_show(g, f), style: const TextStyle(fontSize: 17, color: C.text2)),
          const _Chevron(),
        ]),
      );

  Widget _valueRow(String label, String value) => ListRow(
        onTap: _editGoals,
        child: Row(children: [
          Expanded(child: Text(label, style: const TextStyle(fontSize: 17))),
          Text(value, style: const TextStyle(fontSize: 17, color: C.text2)),
          const _Chevron(),
        ]),
      );

  Widget _tile(Color color, Widget child, {Color? end}) => Container(
        width: 30,
        height: 30,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(8),
          color: color,
          gradient: end == null ? null : LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [color, end]),
        ),
        child: child,
      );

  Widget _groupTitle(String text, {double top = 22}) => Padding(
        padding: EdgeInsets.fromLTRB(16, top, 16, 7),
        child: Text(text.toUpperCase(), style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3)),
      );

  Widget _footnote(String text) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 7, 16, 0),
        child: Text(text, style: const TextStyle(fontSize: 13, color: C.text2, height: 1.35)),
      );
}

class _Chevron extends StatelessWidget {
  const _Chevron();

  @override
  Widget build(BuildContext context) =>
      const Padding(padding: EdgeInsets.only(left: 8), child: Text('›', style: TextStyle(fontSize: 22, color: C.text3, height: 1)));
}

class _SheetCtl extends ChangeNotifier {
  VoidCallback? save;
  bool busy = false;

  void set(bool v) {
    busy = v;
    notifyListeners();
  }
}

/// Feuille d'édition des objectifs, regroupés comme dans le profil.
class _GoalsSheet extends StatefulWidget {
  const _GoalsSheet({required this.store, required this.ctl});

  final TrackingStore store;
  final _SheetCtl ctl;

  @override
  State<_GoalsSheet> createState() => _GoalsSheetState();
}

class _GoalsSheetState extends State<_GoalsSheet> {
  late final GoalsDraft _d = GoalsDraft(widget.store.goals);
  String? _error;

  @override
  void initState() {
    super.initState();
    widget.ctl.save = _save;
  }

  @override
  void dispose() {
    widget.ctl.save = null;
    _d.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    widget.ctl.set(true);
    setState(() => _error = null);
    try {
      await widget.store.saveGoals(_d.toUpsert());
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      widget.ctl.set(false);
    }
  }

  Widget _field(_GoalField g) =>
      Field(label: tr(g.label), controller: _d.c[g.key]!, unit: tr(g.unit), swatch: g.color, number: true, decimal: g.decimal, hint: '—');

  Widget _grid(List<Widget> all, bool two) {
    if (!two) return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: all);
    return Column(children: [
      for (var i = 0; i < all.length; i += 2)
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: all[i]),
          const SizedBox(width: 12),
          Expanded(child: i + 1 < all.length ? all[i + 1] : const SizedBox.shrink()),
        ]),
    ]);
  }

  Widget title(String t) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 4, 4, 10),
        child: Text(t.toUpperCase(), style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3)),
      );

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, box) {
      final two = box.maxWidth >= 300;
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_error != null) ErrorBanner(_error!),
        title(tr('Chaque jour')),
        _grid([for (final f in _daily) _field(f)], two),
        const SizedBox(height: 8),
        title(tr('Corps')),
        _grid([
          for (final f in _body) _field(f),
          DateField(label: tr('Début du régime'), value: _d.startDate, onChanged: (v) => setState(() => _d.startDate = v)),
        ], two),
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 0, 4, 14),
          child: Text(tr('La dépense hors sport sert à estimer votre déficit.'), style: T.small),
        ),
        ListenableBuilder(
          listenable: widget.ctl,
          builder: (_, _) => AppButton(tr('Enregistrer les objectifs'), loading: widget.ctl.busy, onPressed: widget.ctl.busy ? null : _save),
        ),
      ]);
    });
  }
}

/// Feuille du nom affiché.
class _NameSheet extends StatefulWidget {
  const _NameSheet({required this.auth});

  final AuthService auth;

  @override
  State<_NameSheet> createState() => _NameSheetState();
}

class _NameSheetState extends State<_NameSheet> {
  late final _name = TextEditingController(text: widget.auth.user?.displayName ?? '');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final name = _name.text.trim();
    if (name.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.auth.updateProfile(displayName: name);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_error != null) ErrorBanner(_error!),
      Field(
        label: tr('Prénom'),
        controller: _name,
        autofill: const [AutofillHints.givenName],
        textInputAction: TextInputAction.done,
        onChanged: (_) => setState(() {}),
        onSubmitted: (_) => _save(),
      ),
      AppButton(tr('Enregistrer'), loading: _busy, onPressed: _busy || _name.text.trim().isEmpty ? null : _save),
    ]);
  }
}

/// Feuille du changement de mot de passe, avec affichage des mots de passe à la demande.
class _PasswordSheet extends StatefulWidget {
  const _PasswordSheet({required this.auth});

  final AuthService auth;

  @override
  State<_PasswordSheet> createState() => _PasswordSheetState();
}

class _PasswordSheetState extends State<_PasswordSheet> {
  final _cur = TextEditingController();
  final _new = TextEditingController();
  bool _show = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _cur.dispose();
    _new.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.auth.changePassword(_cur.text, _new.text);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final valid = _cur.text.isNotEmpty && _new.text.length >= 8;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_error != null) ErrorBanner(_error!),
      Field(label: tr('Mot de passe actuel'), controller: _cur, obscure: !_show, autofill: const [AutofillHints.password], onChanged: (_) => setState(() {})),
      Field(label: tr('Nouveau mot de passe'), controller: _new, obscure: !_show, autofill: const [AutofillHints.newPassword], onChanged: (_) => setState(() {})),
      Padding(
        padding: const EdgeInsets.fromLTRB(4, 0, 4, 10),
        child: Text(tr('8 caractères minimum, avec au moins une lettre et un chiffre.'), style: const TextStyle(fontSize: 12, color: C.text3)),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(4, 0, 0, 4),
        child: Row(children: [
          Expanded(child: Text(tr('Afficher les mots de passe'), style: const TextStyle(fontSize: 15, color: C.text2))),
          Switch.adaptive(value: _show, activeTrackColor: C.ok, onChanged: (v) => setState(() => _show = v)),
        ]),
      ),
      const SizedBox(height: 8),
      AppButton(tr('Changer le mot de passe'), loading: _busy, onPressed: !valid || _busy ? null : _save),
      Padding(padding: const EdgeInsets.fromLTRB(4, 10, 4, 0), child: Text(tr('Vos autres sessions seront déconnectées.'), style: T.small)),
    ]);
  }
}
