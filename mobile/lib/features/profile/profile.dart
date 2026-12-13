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
import '../../shared/activity_rings.dart';
import '../../shared/date_field.dart';
import '../../shared/account_switcher.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';
import '../onboarding/goals_draft.dart';
import '../showcase/showcase.dart';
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

/// Profil façon écran de réglages : carte d'identité, bannière Claude, puis des listes de lignes
/// (icône, libellé, valeur, chevron) qui ouvrent chacune une feuille.
class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late final TrackingStore _store;
  String? _notice;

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

  /// Fin d'une feuille : un message confirme l'action réussie.
  void _confirm(bool? saved, [String? message]) {
    if (saved != true || !mounted) return;
    HapticFeedback.mediumImpact();
    setState(() => _notice = message);
  }

  Future<void> _openAccount() async {
    setState(() => _notice = null);
    final auth = context.read<AuthService>();
    _confirm(await showGlassSheet<bool>(context, title: tr('Compte'), builder: (_) => _AccountSheet(auth: auth)));
  }

  Future<void> _openGoals() async {
    if (_store.isOther || _store.goals == null) return;
    setState(() => _notice = null);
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
    _confirm(saved, tr('Objectifs mis à jour.'));
  }

  Future<void> _openSharing() => showGlassSheet<void>(
        context,
        title: tr('Partage'),
        cancelLabel: tr('Fermer'),
        builder: (_) => const SharingSection(showTitle: false),
      );

  Future<void> _openClaude() => showGlassSheet<void>(
        context,
        title: tr('Accès Claude (MCP)'),
        cancelLabel: tr('Fermer'),
        builder: (_) => const ApiKeysSection(showTitle: false),
      );

  Future<void> _openLanguage() async {
    final auth = context.read<AuthService>();
    final chosen = await showGlassSheet<String>(
      context,
      title: tr('Langue'),
      cancelLabel: tr('Fermer'),
      builder: (ctx) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        ListGroup(children: [for (final l in languages) _languageRow(ctx, l)]),
        _footnote(tr('La langue est enregistrée sur votre compte : elle vous suit sur le web et sur mobile.')),
      ]),
    );
    if (chosen == null || chosen == I18n.instance.lang) return;
    HapticFeedback.selectionClick();
    // La langue change tout de suite ; l'enregistrement sur le compte suit en arrière-plan.
    try {
      await auth.updateProfile(language: chosen);
    } on ApiException {
      // Hors ligne : la langue reste appliquée sur cet appareil.
    }
  }

  Future<void> _openPassword() async {
    setState(() => _notice = null);
    final auth = context.read<AuthService>();
    final saved = await showGlassSheet<bool>(context, title: tr('Changer le mot de passe'), builder: (_) => _PasswordSheet(auth: auth));
    _confirm(saved, tr('Mot de passe modifié.'));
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

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<bool>(
        valueListenable: _store.showcase,
        builder: (context, open, _) => open ? const ShowcasePage() : _profile(context),
      );

  Widget _profile(BuildContext context) {
    final user = context.watch<AuthService>().user;
    final viewed = _store.viewed;
    final goals = _store.goals;
    final pending = _store.pendingShareRequests;
    final language = languages.firstWhere((l) => l.value == I18n.instance.lang, orElse: () => languages.first).label;

    return PageScroll(
      onRefresh: () async {
        await _store.loadGoals(force: true);
      },
      topExtra: _store.isOther ? 56 : 0,
      children: [
        PageTitle(tr('Profil')),
        if (viewed != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Text(tr('Vous consultez le suivi de {name}. Revenez au vôtre pour modifier vos objectifs.', {'name': viewed.displayName}), style: T.muted),
                ),
                AppButton(tr('Revenir à mon suivi'), style: BtnStyle.secondary, onPressed: () => _store.viewProfile(null)),
              ]),
            ),
          ),
        if (_notice != null) Padding(padding: const EdgeInsets.only(top: 10), child: ErrorBanner(_notice!, ok: true)),

        // Carte d'identité
        Padding(padding: const EdgeInsets.only(top: 12), child: Rise(child: _identity(user))),
        // Bannière mise en avant
        Padding(padding: const EdgeInsets.only(top: 12), child: Rise(delay: const Duration(milliseconds: 60), child: _banner())),

        SectionTitle(tr('Réglages généraux')),
        ListGroup(children: [
          _row(
            icon: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="0.8"/>',
            label: tr('Objectifs'),
            value: goals != null && !_store.isOther ? '${n0(goals.dailyCaloriesMax)} kcal' : null,
            onTap: _store.isOther ? null : _openGoals,
          ),
          _row(
            icon: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.4c1.6.7 2.6 2.3 3 4.6"/>',
            label: tr('Partage'),
            badge: pending,
            onTap: _openSharing,
          ),
          _row(icon: '<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2z"/>', label: tr('Accès Claude (MCP)'), onTap: _openClaude),
          _row(
            icon: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z"/>',
            label: tr('Langue'),
            value: language,
            onTap: _openLanguage,
          ),
        ]),

        SectionTitle(tr('Trophées')),
        ListGroup(children: [
          _row(
            icon: '<circle cx="12" cy="12" r="8.5"/><path d="M10 8.6v6.8l5.4-3.4z"/>',
            label: tr('Vitrine des animations'),
            onTap: () => _store.showcase.value = true,
          ),
        ]),

        SectionTitle(tr('Compte et sécurité')),
        ListGroup(children: [
          _row(icon: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', label: tr('Changer le mot de passe'), onTap: _openPassword),
          _row(
            icon: '<path d="M14 4.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M10 12h10M16.5 8.5 20 12l-3.5 3.5"/>',
            label: tr('Se déconnecter'),
            color: C.bad,
            chevron: false,
            onTap: _confirmLogout,
          ),
        ]),
        _footnote(tr('Vos objectifs et votre langue vous suivent sur le web et sur mobile.')),
      ],
    );
  }

  Widget _identity(UserDto? user) => Semantics(
        button: true,
        label: tr('Compte'),
        child: Pressable(
          onTap: _openAccount,
          child: AppCard(
            child: Row(children: [
              _Avatar(user: user, size: 56),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(user?.displayName ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
                  Text(user?.email ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, color: C.text2)),
                ]),
              ),
              const _Chevron(),
            ]),
          ),
        ),
      );

  Widget _banner() => Semantics(
        button: true,
        child: Pressable(
          onTap: _openClaude,
          child: Container(
            padding: const EdgeInsets.fromLTRB(18, 16, 12, 16),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(radius),
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF3A1D8F), Color(0xFF7A2BB8), Color(0xFFC2187A)],
              ),
            ),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tr('Suivi avec Claude'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: -0.2)),
                  const SizedBox(height: 4),
                  Text(
                    tr('Collez ou dictez vos repas : Claude remplit vos journées à votre place.'),
                    style: const TextStyle(fontSize: 13, height: 1.35, color: Color(0xD1FFFFFF)),
                  ),
                ]),
              ),
              const SizedBox(width: 12),
              const ExcludeSemantics(child: ActivityRings(data: _bannerRings, size: 84)),
            ]),
          ),
        ),
      );

  /// Ligne de réglage : icône au trait, libellé, valeur ou pastille, chevron.
  Widget _row({required String icon, required String label, String? value, int badge = 0, Color? color, bool chevron = true, VoidCallback? onTap}) {
    return Opacity(
      opacity: onTap == null ? 0.4 : 1,
      child: ListRow(
        onTap: onTap,
        child: Row(children: [
          Svg(icon, size: 22, color: color ?? C.text, stroke: 1.7),
          const SizedBox(width: 12),
          Expanded(child: Text(label, style: TextStyle(fontSize: 17, color: color ?? C.text))),
          if (value != null) Text(value, style: const TextStyle(fontSize: 15, color: C.text2)),
          if (badge > 0)
            Semantics(
              label: tr('{n} demande(s) de partage', {'n': badge}),
              child: Container(
                constraints: const BoxConstraints(minWidth: 22),
                height: 22,
                padding: const EdgeInsets.symmetric(horizontal: 6),
                alignment: Alignment.center,
                decoration: BoxDecoration(color: C.bad, borderRadius: BorderRadius.circular(11)),
                child: Text('$badge', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
              ),
            ),
          if (chevron) const _Chevron(),
        ]),
      ),
    );
  }

  Widget _languageRow(BuildContext sheet, LanguageOption l) {
    final selected = l.value == I18n.instance.lang;
    final name = tr(l.name);
    final end = l.value == 'fr' ? const Color(0xFF5E5CE6) : const Color(0xFFBF5AF2);
    return Semantics(
      selected: selected,
      button: true,
      child: ListRow(
        onTap: () => Navigator.of(sheet).pop(l.value),
        child: Row(children: [
          Container(
            width: 30,
            height: 30,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(8),
              gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [l.value == 'fr' ? const Color(0xFF0A84FF) : const Color(0xFFFF375F), end]),
            ),
            child: Text(l.code, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: Colors.white)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.label, style: const TextStyle(fontSize: 17)),
              if (name != l.label) Text(name, style: const TextStyle(fontSize: 13, color: C.text2)),
            ]),
          ),
          if (selected) const Svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', size: 20, color: C.accent, stroke: 2.5),
        ]),
      ),
    );
  }

  Widget _footnote(String text) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
        child: Text(text, style: const TextStyle(fontSize: 13, color: C.text2, height: 1.35)),
      );
}

const _bannerRings = [
  RingData(key: 'k', label: 'Calories', value: 0.86, goal: 1, color: C.calories, colorEnd: C.caloriesEnd),
  RingData(key: 'p', label: 'Protéines', value: 0.7, goal: 1, color: C.protein, colorEnd: C.proteinEnd),
  RingData(key: 'f', label: 'Fibres', value: 0.52, goal: 1, color: C.fiber, colorEnd: C.fiberEnd),
];

/// Initiales (deux au plus) sur le dégradé violet.
class _Avatar extends StatelessWidget {
  const _Avatar({required this.user, required this.size});

  final UserDto? user;
  final double size;

  @override
  Widget build(BuildContext context) {
    final parts = (user?.displayName ?? '?').trim().split(RegExp(r'\s+'));
    final initials = parts.take(2).map((p) => p.characters.firstOrNull?.toUpperCase() ?? '').join();
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5E5CE6), Color(0xFFBF5AF2)]),
        boxShadow: [BoxShadow(color: Color(0x4D8C5AF0), blurRadius: 18, offset: Offset(0, 6))],
      ),
      child: Text(initials, style: TextStyle(fontSize: size * 0.39, fontWeight: FontWeight.w700)),
    );
  }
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

/// Feuille du compte : avatar, ancienneté, nom affiché modifiable, email.
class _AccountSheet extends StatefulWidget {
  const _AccountSheet({required this.auth});

  final AuthService auth;

  @override
  State<_AccountSheet> createState() => _AccountSheetState();
}

class _AccountSheetState extends State<_AccountSheet> {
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
    final user = widget.auth.user;
    final created = DateTime.tryParse(user?.createdAt ?? '');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Center(child: _Avatar(user: user, size: 84)),
      if (created != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(tr('Membre depuis {date}', {'date': dateFormat('MMMM y').format(created.toLocal())}), textAlign: TextAlign.center, style: T.small),
        ),
      const SizedBox(height: 18),
      if (_error != null) ErrorBanner(_error!),
      Field(
        label: tr('Prénom'),
        controller: _name,
        autofill: const [AutofillHints.givenName],
        textInputAction: TextInputAction.done,
        onChanged: (_) => setState(() {}),
        onSubmitted: (_) => _save(),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(4, 0, 4, 6),
        child: Text(tr('Email').toUpperCase(), style: const TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3)),
      ),
      Container(
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(12)),
        child: Text(user?.email ?? '', style: const TextStyle(fontSize: 17, color: C.text2)),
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
