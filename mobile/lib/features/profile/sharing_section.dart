import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/picker.dart';
import '../../shared/ui.dart';

List<(SharePermission, String)> _options() => [for (final p in _permissions) (p.$1, tr(p.$2))];

const _permissions = [
  (SharePermission.read, 'Consultation seule'),
  (SharePermission.readWrite, 'Consultation et saisie'),
];

/// Partage du suivi entre comptes : on demande l'accès au suivi d'un autre par son email,
/// l'autre accepte en choisissant le niveau (consultation seule, ou consultation et saisie).
class SharingSection extends StatefulWidget {
  const SharingSection({super.key, this.showTitle = true});

  /// false dans une feuille qui porte déjà le titre.
  final bool showTitle;

  @override
  State<SharingSection> createState() => _SharingSectionState();
}

class _SharingSectionState extends State<SharingSection> {
  late final TrackingStore _store;
  SharesOverview _o = SharesOverview(incoming: [], outgoing: []);
  bool _busy = false;
  String? _error;
  String? _notice;
  String? _confirm;
  final _email = TextEditingController();
  SharePermission _wanted = SharePermission.read;

  /// Niveau choisi pour chaque demande reçue, initialisé avec le niveau demandé.
  final _grant = <String, SharePermission>{};

  List<Share> get _received => _o.incoming.where((s) => s.pending).toList();
  List<Share> get _viewers => _o.incoming.where((s) => !s.pending).toList();
  List<Share> get _visible => _o.outgoing.where((s) => !s.pending).toList();
  List<Share> get _sent => _o.outgoing.where((s) => s.pending).toList();

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _load();
  }

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final o = await _store.api.getShares();
      for (final s in o.incoming) {
        _grant.putIfAbsent(s.id, () => s.permission);
      }
      _store.setPending(o.incoming.where((s) => s.pending).length);
      if (mounted) setState(() {
        _o = o;
        _busy = false;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _busy = false;
        _error = e.message;
      });
    }
  }

  Future<void> _run(Future<void> Function() call, String? notice, {VoidCallback? done}) async {
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      await call();
      HapticFeedback.mediumImpact();
      done?.call();
      _confirm = null;
      _notice = notice;
      await _load();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _busy = false;
        _error = e.message;
      });
      // Le niveau affiché doit refléter le serveur après un échec.
      await _load();
    }
  }

  void _request() {
    final email = _email.text.trim();
    _run(() => _store.api.requestShare(email, _wanted), tr('Demande envoyée à {email}. Elle apparaîtra ici une fois acceptée.', {'email': email}), done: () {
      _email.clear();
      _wanted = SharePermission.read;
    });
  }

  /// Refuser, retirer, quitter ou annuler : dans tous les cas la ligne de partage disparaît.
  void _remove(Share s) {
    final leavingViewed = _store.viewed?.ownerId == s.owner.id;
    _run(() => _store.api.deleteShare(s.id), null, done: () {
      if (leavingViewed) _store.viewProfile(null);
    });
  }

  void _open(Share s) {
    _store.viewProfile(ViewedProfile(ownerId: s.owner.id, displayName: s.owner.displayName, permission: s.permission));
    _store.goToTab(0);
  }

  Widget _act(String label, VoidCallback? onTap, {bool danger = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Pressable(
          onTap: onTap,
          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6), child: Text(label, style: TextStyle(fontSize: 17, color: danger ? C.bad : C.accent))),
        ),
      );

  Widget _sub(String t) => Padding(padding: const EdgeInsets.fromLTRB(16, 18, 16, 6), child: Text(t.toUpperCase(), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: C.text2)));

  @override
  Widget build(BuildContext context) {
    final viewedId = context.watch<TrackingStore>().viewed?.ownerId;

    Widget row({required Widget info, required List<Widget> actions}) => ListRow(
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: info),
            const SizedBox(width: 8),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: actions),
          ]),
        );

    Widget who(String name, String sub) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(name, style: const TextStyle(fontWeight: FontWeight.w600)),
          Text(sub, style: T.small),
        ]);

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (widget.showTitle) SectionTitle(tr('Partage')),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Text(
              tr("Demandez l'accès au suivi d'un proche avec l'email de son compte. La personne choisira si vous pouvez seulement consulter, ou aussi saisir des journées et des pesées."),
              style: T.muted,
            ),
          ),
          if (_error != null) ErrorBanner(_error!),
          if (_notice != null) ErrorBanner(_notice!, ok: true),
          Field(label: tr('Email du compte'), controller: _email, keyboard: TextInputType.emailAddress, hint: tr('prenom@exemple.fr'), onChanged: (_) => setState(() {})),
          PickerField<SharePermission>(label: tr('Accès souhaité'), value: _wanted, options: _options(), onChanged: (v) => setState(() => _wanted = v)),
          AppButton(tr('Envoyer la demande'), style: BtnStyle.secondary, onPressed: _busy || !_email.text.contains('@') ? null : _request),
        ]),
      ),
      if (_received.isNotEmpty) ...[
        _sub(tr('Demandes reçues')),
        ListGroup(children: [
          for (final s in _received)
            row(
              info: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                who(s.viewer.displayName, '${s.viewer.email} · ${tr('souhaite :')} ${tr(s.permission.label).toLowerCase()}'),
                PickerField<SharePermission>(label: tr('Niveau accordé'), value: _grant[s.id] ?? s.permission, options: _options(), compact: true, onChanged: (v) => setState(() => _grant[s.id] = v)),
              ]),
              actions: [
                _act(tr('Accepter'), _busy ? null : () => _run(() => _store.api.acceptShare(s.id, _grant[s.id] ?? s.permission), '${s.viewer.displayName} a maintenant accès à votre suivi.')),
                _act(tr('Refuser'), _busy ? null : () => _remove(s), danger: true),
              ],
            ),
        ]),
      ],
      if (_viewers.isNotEmpty) ...[
        _sub(tr('Ont accès à mon suivi')),
        ListGroup(children: [
          for (final s in _viewers)
            row(
              info: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                who(s.viewer.displayName, s.viewer.email),
                PickerField<SharePermission>(
                  label: tr("Niveau d'accès"),
                  value: s.permission,
                  options: _options(),
                  compact: true,
                  enabled: !_busy,
                  onChanged: (v) => _run(() => _store.api.setSharePermission(s.id, v), tr('Accès de {name} : {level}.', {'name': s.viewer.displayName, 'level': tr(v.label).toLowerCase()})),
                ),
              ]),
              actions: [
                if (_confirm == s.id) _act(tr('Confirmer'), _busy ? null : () => _remove(s), danger: true) else _act(tr('Retirer'), () => setState(() => _confirm = s.id), danger: true),
              ],
            ),
        ]),
      ],
      if (_visible.isNotEmpty) ...[
        _sub(tr('Suivis partagés avec moi')),
        ListGroup(children: [
          for (final s in _visible)
            row(
              info: who(s.owner.displayName, tr(s.permission.label)),
              actions: [
                if (viewedId == s.owner.id) Padding(padding: EdgeInsets.symmetric(vertical: 6, horizontal: 4), child: Text(tr('Affiché'), style: T.small)) else _act(tr('Consulter'), () => _open(s)),
                if (_confirm == s.id) _act(tr('Confirmer'), _busy ? null : () => _remove(s), danger: true) else _act(tr('Quitter'), () => setState(() => _confirm = s.id), danger: true),
              ],
            ),
        ]),
      ],
      if (_sent.isNotEmpty) ...[
        _sub(tr('Demandes envoyées')),
        ListGroup(children: [
          for (final s in _sent)
            row(
              info: who(s.owner.displayName, '${s.owner.email} · en attente'),
              actions: [_act(tr('Annuler'), _busy ? null : () => _remove(s), danger: true)],
            ),
        ]),
      ],
    ]);
  }
}
