import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/date_field.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';
import 'body_composition.dart';

class _Ctl extends ChangeNotifier {
  VoidCallback? save;
  bool busy = false;

  void set(bool v) {
    busy = v;
    notifyListeners();
  }
}

/// Pesée détaillée : poids et composition corporelle d'une balance impédancemètre (Huawei Scale…).
/// Le relevé collé en texte est lu par l'API ; les valeurs restent modifiables avant l'enregistrement.
Future<void> openWeighInSheet(BuildContext context, String date) {
  final store = context.read<TrackingStore>();
  if (!store.canWrite) return Future.value();
  final ctl = _Ctl();
  return showGlassSheet<void>(
    context,
    title: tr('Pesée'),
    action: ListenableBuilder(
      listenable: ctl,
      builder: (_, __) => AppButton('OK', style: BtnStyle.ghost, onPressed: ctl.busy ? null : () => ctl.save?.call()),
    ),
    builder: (_) => _WeighInBody(date: date, store: store, ctl: ctl),
  );
}

class _WeighInBody extends StatefulWidget {
  const _WeighInBody({required this.date, required this.store, required this.ctl});

  final String date;
  final TrackingStore store;
  final _Ctl ctl;

  @override
  State<_WeighInBody> createState() => _WeighInBodyState();
}

class _WeighInBodyState extends State<_WeighInBody> {
  final _text = TextEditingController();
  final _weight = TextEditingController();
  final _fields = {for (final f in compositionFields) f.key: TextEditingController()};

  late String _date = widget.date;
  bool _loading = true;
  bool _saving = false;
  bool _parsing = false;
  String? _error;
  String? _info;

  @override
  void initState() {
    super.initState();
    widget.ctl.save = _save;
    _load(_date);
  }

  @override
  void dispose() {
    _text.dispose();
    _weight.dispose();
    for (final c in _fields.values) {
      c.dispose();
    }
    super.dispose();
  }

  String _show(double? v) => v == null ? '' : (v == v.roundToDouble() ? '${v.round()}' : '$v'.replaceAll('.', ','));

  double? _num(TextEditingController c) => double.tryParse(c.text.trim().replaceAll(',', '.'));

  /// Pré-remplit avec la pesée déjà enregistrée à cette date, s'il y en a une.
  Future<void> _load(String date) async {
    try {
      final list = await widget.store.api.getWeights(date, date);
      if (!mounted || _date != date) return;
      final w = list.isEmpty ? null : list.first;
      _weight.text = _show(w?.weightKg);
      for (final f in compositionFields) {
        _fields[f.key]!.text = _show(w?.composition[f.key]);
      }
      setState(() => _loading = false);
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  Future<void> _analyse() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _parsing = true;
      _error = null;
    });
    try {
      final p = await widget.store.api.parseWeightText(_text.text);
      if (!mounted) return;
      final found = <String>[];
      if (p.weightKg != null) {
        _weight.text = _show(p.weightKg);
        found.add(tr('poids'));
      }
      for (final f in compositionFields) {
        final v = p.composition[f.key];
        if (v != null) {
          _fields[f.key]!.text = _show(v);
          found.add(tr(f.label).toLowerCase());
        }
      }
      HapticFeedback.selectionClick();
      setState(() {
        _parsing = false;
        _info = found.isNotEmpty
            ? tr("Rempli : {list}. Vérifiez avant d'enregistrer.", {'list': found.join(', ')})
            : tr('Aucune mesure reconnue. Le texte doit contenir des libellés comme « Poids », « IMC », « Masse grasse ».');
      });
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _parsing = false;
        _error = e.message;
      });
    }
  }

  Future<void> _save() async {
    if (_saving || _loading) return;
    final weight = _num(_weight);
    if (weight == null) {
      setState(() => _error = tr('Indiquez le poids.'));
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    widget.ctl.set(true);
    try {
      await widget.store.api.saveWeighIn(_date, {
        'weightKg': weight,
        for (final f in compositionFields)
          f.key: f.decimals == 0 ? _num(_fields[f.key]!)?.round() : _num(_fields[f.key]!),
      });
      HapticFeedback.mediumImpact();
      widget.store.bump();
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _saving = false;
        _error = e.message;
      });
      widget.ctl.set(false);
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget field(CompositionField f) => Field(
          label: tr(f.label),
          controller: _fields[f.key]!,
          unit: f.unitLabel.isEmpty ? null : f.unitLabel,
          number: true,
          decimal: f.decimals > 0,
          hint: '—',
        );

    return AnimatedOpacity(
      opacity: _loading ? 0.5 : 1,
      duration: const Duration(milliseconds: 250),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_error != null) ErrorBanner(_error!),
        DateField(
          label: tr('Date'),
          value: _date,
          onChanged: (date) {
            setState(() {
              _date = date;
              _loading = true;
            });
            _load(date);
          },
        ),
        Field(
          label: tr('Relevé de la balance'),
          controller: _text,
          maxLines: 5,
          hint: tr('Collez le texte de votre balance (Huawei Health, Zepp…) : Poids 77,45 kg, IMC 30,2, Masse grasse 42,2 %…'),
        ),
        Padding(
          padding: const EdgeInsets.only(bottom: 18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            ListenableBuilder(
              listenable: _text,
              builder: (_, __) => AppButton(
                tr('Analyser le texte et remplir les mesures'),
                style: BtnStyle.secondary,
                loading: _parsing,
                onPressed: _text.text.trim().isEmpty || _parsing ? null : _analyse,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 8, 4, 0),
              child: Text(_info ?? tr('Une capture d’écran ? Envoyez-la à Claude (connecteur MCP) : il enregistre la pesée pour vous.'), style: T.small),
            ),
          ]),
        ),
        Field(label: tr('Poids'), controller: _weight, unit: 'kg', number: true, decimal: true),
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 6, 4, 10),
          child: Eyebrow(tr('Composition corporelle (optionnel)')),
        ),
        for (var i = 0; i < compositionFields.length; i += 2)
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: field(compositionFields[i])),
            const SizedBox(width: 12),
            Expanded(child: i + 1 < compositionFields.length ? field(compositionFields[i + 1]) : const SizedBox()),
          ]),
        AppButton(tr('Enregistrer'), loading: _saving, onPressed: _loading ? null : _save),
      ]),
    );
  }
}
