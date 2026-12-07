import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/picker.dart';
import '../../shared/ui.dart';

const _expirations = [
  (30 as int?, '30 jours'),
  (90 as int?, '90 jours'),
  (365 as int?, '1 an'),
  (null as int?, 'Jamais'),
];

DateFormat get _date => dateFormat('d MMM y');

/// Clés d'accès personnelles pour brancher Claude (serveur MCP) sur son compte.
class ApiKeysSection extends StatefulWidget {
  const ApiKeysSection({super.key, this.showTitle = true});

  /// false dans une feuille qui porte déjà le titre.
  final bool showTitle;

  @override
  State<ApiKeysSection> createState() => _ApiKeysSectionState();
}

class _ApiKeysSectionState extends State<ApiKeysSection> {
  late final TrackingStore _store;
  final _mcpUrl = '${kApiUrl.replaceAll(RegExp(r'/+$'), '')}/mcp';
  List<ApiKey> _keys = [];
  bool _loaded = false;
  String? _error;
  bool _adding = false;
  bool _creating = false;
  CreatedApiKey? _created;
  String? _confirm;
  bool _revoking = false;
  String? _copied;
  final _name = TextEditingController();
  int? _days = 90;

  String get _command => 'claude mcp add --transport http calories $_mcpUrl --header "Authorization: Bearer ${_created?.secret ?? ''}"';

  @override
  void initState() {
    super.initState();
    _store = context.read<TrackingStore>();
    _store.api.getApiKeys().then((k) {
      if (mounted) setState(() {
        _keys = k;
        _loaded = true;
      });
    }).catchError((Object e) {
      if (mounted) setState(() {
        _error = e is ApiException ? e.message : tr('Une erreur est survenue.');
        _loaded = true;
      });
    });
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    setState(() {
      _creating = true;
      _error = null;
    });
    try {
      final c = await _store.api.createApiKey(_name.text.trim(), _days);
      HapticFeedback.mediumImpact();
      setState(() {
        _keys = [c.key, ..._keys];
        _created = c;
        _creating = false;
        _adding = false;
      });
    } on ApiException catch (e) {
      setState(() {
        _creating = false;
        _error = e.message;
      });
    }
  }

  Future<void> _revoke(ApiKey k) async {
    setState(() {
      _revoking = true;
      _error = null;
    });
    try {
      await _store.api.revokeApiKey(k.id);
      setState(() {
        _keys = [for (final x in _keys) x.id == k.id ? x.revoked() : x];
        _confirm = null;
        _revoking = false;
      });
    } on ApiException catch (e) {
      setState(() {
        _revoking = false;
        _error = e.message;
      });
    }
  }

  Future<void> _copy(String what, String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    HapticFeedback.selectionClick();
    setState(() => _copied = what);
    Future.delayed(const Duration(milliseconds: 1800), () {
      if (mounted) setState(() => _copied = null);
    });
  }

  String _status(ApiKey k) {
    final used = k.lastUsedAt != null ? tr('utilisée le {date}', {'date': _date.format(DateTime.parse(k.lastUsedAt!).toLocal())}) : tr('jamais utilisée');
    if (k.revokedAt != null) return '${k.prefix}… · ${tr('révoquée le {date}', {'date': _date.format(DateTime.parse(k.revokedAt!).toLocal())})}';
    if (k.expiresAt != null && !DateTime.parse(k.expiresAt!).isAfter(DateTime.now())) return '${k.prefix}… · ${tr('expirée le {date}', {'date': _date.format(DateTime.parse(k.expiresAt!).toLocal())})}';
    final expiry = k.expiresAt != null ? tr('expire le {date}', {'date': _date.format(DateTime.parse(k.expiresAt!).toLocal())}) : tr('sans expiration');
    return '${k.prefix}… · $used · $expiry';
  }

  Widget _copyRow(String id, String text) => Container(
        padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
        decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(10)),
        child: Row(children: [
          Expanded(child: SelectableText(text, style: const TextStyle(fontSize: 13, fontFamily: 'monospace'))),
          AppButton(_copied == id ? tr('Copié') : tr('Copier'), style: BtnStyle.ghost, onPressed: () => _copy(id, text)),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final created = _created;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (widget.showTitle) SectionTitle(tr('Accès Claude (MCP)')),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Text(
              tr("Une clé permet à Claude de lire et d'enregistrer vos journées, vos pesées et vos objectifs à votre place, depuis un client MCP. Elle donne accès à tout votre compte : ne la partagez pas."),
              style: T.muted,
            ),
          ),
          const Padding(padding: EdgeInsets.fromLTRB(4, 0, 4, 6), child: Text("ADRESSE DU SERVEUR", style: TextStyle(fontSize: 13, color: C.text2, letterSpacing: 0.3))),
          _copyRow('url', _mcpUrl),
          const SizedBox(height: 12),
          if (_error != null) ErrorBanner(_error!),
          if (created != null)
            Container(
              margin: const EdgeInsets.symmetric(vertical: 14),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: C.ok.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(tr('Clé « {name} » créée', {'name': created.key.name}), style: const TextStyle(fontWeight: FontWeight.w700)),
                Padding(padding: EdgeInsets.symmetric(vertical: 4), child: Text(tr('Copiez-la maintenant : elle ne sera plus jamais affichée.'), style: T.small)),
                _copyRow('secret', created.secret),
                Padding(padding: EdgeInsets.symmetric(vertical: 4), child: Text(tr('Pour Claude Code :'), style: T.small)),
                _copyRow('command', _command),
                const SizedBox(height: 12),
                AppButton(tr("J'ai copié la clé"), style: BtnStyle.secondary, onPressed: () => setState(() => _created = null)),
              ]),
            ),
          if (_adding)
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Field(label: tr('Nom'), controller: _name, hint: 'Claude Desktop', onChanged: (_) => setState(() {})),
              PickerField<int?>(label: tr('Expiration'), value: _days, options: [for (final e in _expirations) (e.$1, tr(e.$2))], onChanged: (v) => setState(() => _days = v)),
              Row(children: [
                Expanded(child: AppButton(tr('Annuler'), style: BtnStyle.secondary, onPressed: () => setState(() => _adding = false))),
                const SizedBox(width: 10),
                Expanded(child: AppButton(tr('Créer la clé'), loading: _creating, onPressed: _name.text.trim().isEmpty ? null : _create)),
              ]),
            ])
          else if (created == null)
            AppButton(tr('Nouvelle clé'), style: BtnStyle.secondary, onPressed: () => setState(() {
                  _name.clear();
                  _days = 90;
                  _error = null;
                  _adding = true;
                })),
        ]),
      ),
      if (_keys.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: ListGroup(children: [
            for (final k in _keys)
              ListRow(
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(k.name, style: TextStyle(fontWeight: FontWeight.w600, color: k.isActive ? C.text : C.text2, decoration: k.isActive ? null : TextDecoration.lineThrough)),
                      Text(_status(k), style: T.small),
                    ]),
                  ),
                  if (k.isActive)
                    if (_confirm == k.id)
                      AppButton(tr('Confirmer'), style: BtnStyle.danger, full: false, onPressed: _revoking ? null : () => _revoke(k))
                    else
                      AppButton(tr('Révoquer'), style: BtnStyle.danger, full: false, onPressed: () => setState(() => _confirm = k.id)),
                ]),
              ),
          ]),
        )
      else if (_loaded)
        Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 0), child: Text(tr('Aucune clé pour le moment.'), style: TextStyle(fontSize: 14, color: C.text2))),
    ]);
  }
}
