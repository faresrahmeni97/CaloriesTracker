import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../core/util/meal_parser.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';

class _Ctl extends ChangeNotifier {
  VoidCallback? save;
  bool busy = false;

  void set(bool v) {
    busy = v;
    notifyListeners();
  }
}

/// Feuille de saisie d'une journée : description (tableau de Claude), totaux, pas et poids.
Future<void> openEntryEditor(BuildContext context, String date) {
  final store = context.read<TrackingStore>();
  if (!store.canWrite) return Future.value();
  final ctl = _Ctl();
  return showGlassSheet<void>(
    context,
    title: formatLongDay(date),
    action: ListenableBuilder(
      listenable: ctl,
      builder: (_, __) => AppButton('OK', style: BtnStyle.ghost, onPressed: ctl.busy ? null : () => ctl.save?.call()),
    ),
    builder: (_) => _EditorBody(date: date, store: store, ctl: ctl),
  );
}

class _EditorBody extends StatefulWidget {
  const _EditorBody({required this.date, required this.store, required this.ctl});

  final String date;
  final TrackingStore store;
  final _Ctl ctl;

  @override
  State<_EditorBody> createState() => _EditorBodyState();
}

class _EditorBodyState extends State<_EditorBody> {
  final _desc = TextEditingController();
  final _eaten = TextEditingController();
  final _burned = TextEditingController();
  final _prot = TextEditingController();
  final _carbs = TextEditingController();
  final _fat = TextEditingController();
  final _fiber = TextEditingController();
  final _steps = TextEditingController();
  final _weight = TextEditingController();

  bool _loading = true;
  bool _saving = false;
  bool _exists = false;
  bool _hadWeight = false;
  String? _error;
  String? _info;

  List<TextEditingController> get _all => [_desc, _eaten, _burned, _prot, _carbs, _fat, _fiber, _steps, _weight];

  @override
  void initState() {
    super.initState();
    widget.ctl.save = _save;
    _loadEntry();
  }

  @override
  void dispose() {
    for (final c in _all) {
      c.dispose();
    }
    super.dispose();
  }

  String _show(double? v) => v == null ? '' : (v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1).replaceAll('.', ','));

  Future<void> _loadEntry() async {
    try {
      final api = widget.store.api;
      final r = await Future.wait([api.getEntry(widget.date), api.getWeights(widget.date, widget.date)]);
      final entry = r[0] as DailyEntry?;
      final weights = r[1] as List<WeightLog>;
      if (!mounted) return;
      if (entry != null) {
        _exists = true;
        _desc.text = entry.description ?? '';
        _eaten.text = _show(entry.caloriesEaten);
        _burned.text = _show(entry.caloriesBurned);
        _prot.text = _show(entry.proteinG);
        _carbs.text = _show(entry.carbsG);
        _fat.text = _show(entry.fatG);
        _fiber.text = _show(entry.fiberG);
        _steps.text = entry.steps == null ? '' : '${entry.steps}';
      }
      _hadWeight = weights.isNotEmpty;
      if (weights.isNotEmpty) _weight.text = _show(weights.first.weightKg);
      setState(() => _loading = false);
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  double? _num(TextEditingController c) => double.tryParse(c.text.trim().replaceAll(',', '.'));

  void _analyse() {
    final t = extractTotals(_desc.text);
    final found = <String>[];
    void apply(TextEditingController c, num? v, String label) {
      if (v != null) {
        c.text = _show(v.toDouble());
        found.add(label);
      }
    }

    apply(_eaten, t.caloriesEaten, tr('calories'));
    apply(_prot, t.proteinG, tr('protéines'));
    apply(_carbs, t.carbsG, tr('glucides'));
    apply(_fat, t.fatG, tr('lipides'));
    apply(_fiber, t.fiberG, tr('fibres'));
    apply(_burned, t.caloriesBurned, tr('actives brûlées'));
    apply(_steps, t.steps, tr('pas'));
    HapticFeedback.selectionClick();
    setState(() => _info = found.isNotEmpty
        ? tr("Rempli : {list}. Vérifiez avant d'enregistrer.", {'list': found.join(', ')})
        : tr('Aucun total reconnu. Le texte doit contenir un tableau avec une ligne « Total ».'));
  }

  Future<void> _save() async {
    if (_saving || _loading) return;
    // Les pas peuvent être saisis seuls, avant les repas.
    if (_num(_eaten) == null && _num(_steps) == null) {
      setState(() => _error = tr('Indiquez au moins les calories mangées ou les pas.'));
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    widget.ctl.set(true);
    final api = widget.store.api;
    try {
      final weight = _num(_weight);
      await Future.wait([
        api.saveEntry(widget.date, {
          'caloriesEaten': _num(_eaten) ?? 0,
          'caloriesBurned': _num(_burned) ?? 0,
          'proteinG': _num(_prot) ?? 0,
          'carbsG': _num(_carbs) ?? 0,
          'fatG': _num(_fat) ?? 0,
          'fiberG': _num(_fiber) ?? 0,
          'steps': _num(_steps)?.round(),
          'description': _desc.text.trim().isEmpty ? null : _desc.text.trim(),
        }),
        if (weight != null) api.saveWeight(widget.date, weight) else if (_hadWeight) api.deleteWeight(widget.date),
      ]);
      HapticFeedback.mediumImpact();
      _done();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _saving = false;
        _error = e.message;
      });
      widget.ctl.set(false);
    }
  }

  Future<void> _remove() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: C.surface2,
        title: Text(tr('Supprimer cette journée ?')),
        content: Text(tr('La saisie de cette journée sera supprimée.'), style: TextStyle(color: C.text2)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr('Annuler'))),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(tr('Supprimer'), style: const TextStyle(color: C.bad))),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _saving = true);
    try {
      await widget.store.api.deleteEntry(widget.date);
      HapticFeedback.mediumImpact();
      _done();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _saving = false;
        _error = e.message;
      });
    }
  }

  void _done() {
    widget.store.bump();
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    Widget pair(Widget a, Widget b) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: a), const SizedBox(width: 12), Expanded(child: b)]);

    return AnimatedOpacity(
      opacity: _loading ? 0.5 : 1,
      duration: const Duration(milliseconds: 250),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_error != null) ErrorBanner(_error!),
        Field(
          label: tr('Description de la journée'),
          controller: _desc,
          maxLines: 6,
          hint: tr('Collez ici le tableau renvoyé par Claude (Aliment | kcal | Prot | Gluc | Lip …) ou décrivez vos repas.'),
        ),
        Padding(
          padding: const EdgeInsets.only(bottom: 18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            ListenableBuilder(
              listenable: _desc,
              builder: (_, __) => AppButton(tr('Analyser le texte et remplir les totaux'), style: BtnStyle.secondary, onPressed: _desc.text.trim().isEmpty ? null : _analyse),
            ),
            if (_info != null) Padding(padding: const EdgeInsets.fromLTRB(4, 8, 4, 0), child: Text(_info!, style: T.small)),
          ]),
        ),
        pair(
          Field(label: tr('Mangées'), controller: _eaten, unit: 'kcal', swatch: C.calories, number: true),
          Field(label: tr('Actives brûlées'), controller: _burned, unit: 'kcal', swatch: C.burned, number: true),
        ),
        pair(
          Field(label: tr('Protéines'), controller: _prot, unit: 'g', swatch: C.protein, number: true, decimal: true),
          Field(label: tr('Glucides'), controller: _carbs, unit: 'g', swatch: C.carbs, number: true, decimal: true),
        ),
        pair(
          Field(label: tr('Lipides'), controller: _fat, unit: 'g', swatch: C.fat, number: true, decimal: true),
          Field(label: tr('Fibres'), controller: _fiber, unit: 'g', swatch: C.fiber, number: true, decimal: true),
        ),
        Field(label: tr('Pas'), controller: _steps, unit: tr('pas'), swatch: C.steps, number: true, hint: '—'),
        Field(label: tr('Poids du jour (optionnel)'), controller: _weight, unit: 'kg', number: true, decimal: true),
        AppButton(tr('Enregistrer'), loading: _saving, onPressed: _loading ? null : _save),
        if (_exists) Padding(padding: EdgeInsets.only(top: 8), child: AppButton(tr('Supprimer cette journée'), style: BtnStyle.danger, onPressed: _saving ? null : _remove)),
      ]),
    );
  }
}
