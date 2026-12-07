import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_service.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/activity_rings.dart';
import '../../shared/date_field.dart';
import '../../shared/ui.dart';
import 'goals_draft.dart';

const _stepCount = 5;

const _preview = [
  RingData(key: 'k', label: 'Calories', value: 0.85, goal: 1, color: C.calories, colorEnd: C.caloriesEnd),
  RingData(key: 'p', label: 'Protéines', value: 0.7, goal: 1, color: C.protein, colorEnd: C.proteinEnd),
  RingData(key: 'f', label: 'Fibres', value: 0.5, goal: 1, color: C.fiber, colorEnd: C.fiberEnd),
];

class Onboarding extends StatefulWidget {
  const Onboarding({super.key});

  @override
  State<Onboarding> createState() => _OnboardingState();
}

class _OnboardingState extends State<Onboarding> {
  final _d = GoalsDraft(null);
  int _step = 0;
  bool _forward = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    for (final c in _d.c.values) {
      c.addListener(_rebuild);
    }
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _d.dispose();
    super.dispose();
  }

  bool get _canContinue => switch (_step) {
        1 => (_d.num('initialWeightKg') ?? 0) >= 25,
        2 => (_d.num('dailyCaloriesMax') ?? 0) >= 500 && _d.num('activeCaloriesGoal') != null,
        3 => _d.num('proteinMinG') != null && _d.num('fiberMinG') != null,
        _ => true,
      };

  void _back() {
    FocusScope.of(context).unfocus();
    setState(() {
      _forward = false;
      _step = (_step - 1).clamp(0, _stepCount - 1);
    });
  }

  Future<void> _next() async {
    FocusScope.of(context).unfocus();
    if (_step == 2 && _d.num('proteinMinG') == null) _d.set('proteinMinG', _d.suggestProtein()?.toDouble());
    if (_step < _stepCount - 1) {
      HapticFeedback.selectionClick();
      setState(() {
        _forward = true;
        _step++;
      });
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<TrackingStore>().saveGoals(_d.toUpsert());
      HapticFeedback.mediumImpact();
      if (mounted) context.read<AuthService>().markOnboarded();
    } on ApiException catch (e) {
      if (mounted) setState(() {
        _saving = false;
        _error = e.message;
      });
    }
  }

  Widget _step0() {
    final name = context.watch<AuthService>().user?.displayName ?? '';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Padding(padding: EdgeInsets.fromLTRB(0, 24, 0, 12), child: Center(child: ActivityRings(data: _preview, size: 170))),
      Text(tr('Bonjour {name}', {'name': name}), style: T.largeTitle),
      const SizedBox(height: 4),
      Text(
        tr('Définissons vos objectifs. Chaque jour, trois anneaux mesurent vos calories (à ne pas dépasser), vos protéines et vos fibres (à atteindre). Vous pourrez tout modifier plus tard dans le profil.'),
        style: T.subtitle,
      ),
    ]);
  }

  Widget _step1() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(tr('Votre poids'), style: T.largeTitle),
        const SizedBox(height: 4),
        Padding(padding: EdgeInsets.only(bottom: 18), child: Text(tr('Le poids de départ sera le premier point de votre courbe.'), style: T.subtitle)),
        Field(label: tr('Poids actuel'), controller: _d.c['initialWeightKg']!, unit: 'kg', number: true, decimal: true),
        Field(label: tr('Poids visé (optionnel)'), controller: _d.c['targetWeightKg']!, unit: 'kg', number: true, decimal: true),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Field(label: tr('Taille (optionnel)'), controller: _d.c['heightCm']!, unit: 'cm', number: true)),
          const SizedBox(width: 12),
          Expanded(child: DateField(label: tr('Début du régime'), value: _d.startDate, onChanged: (v) => setState(() => _d.startDate = v))),
        ]),
      ]);

  Widget _step2() {
    final hint = _d.suggestMaintenance();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr('Énergie'), style: T.largeTitle),
      const SizedBox(height: 4),
      Padding(padding: EdgeInsets.only(bottom: 18), child: Text(tr('Votre plafond de calories mangées, votre objectif de calories actives brûlées et de pas.'), style: T.subtitle)),
      Field(label: tr('Calories max par jour'), controller: _d.c['dailyCaloriesMax']!, unit: 'kcal', swatch: C.calories, number: true),
      Field(label: tr('Objectif calories actives'), controller: _d.c['activeCaloriesGoal']!, unit: 'kcal', swatch: C.burned, number: true),
      Field(label: tr('Objectif de pas'), controller: _d.c['stepsGoal']!, unit: tr('pas'), swatch: C.steps, number: true),
      Field(label: tr('Dépense hors sport (optionnel)'), controller: _d.c['maintenanceCalories']!, unit: 'kcal', number: true),
      _Help(
        text: tr('Sert à estimer votre déficit : dépense hors sport + calories actives − calories mangées.'),
        action: hint == null ? null : tr('Utiliser ~{n} kcal', {'n': n0(hint)}),
        onAction: () => _d.set('maintenanceCalories', hint?.toDouble()),
      ),
    ]);
  }

  Widget _step3() {
    final p = _d.suggestProtein();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr('Nutriments'), style: T.largeTitle),
      const SizedBox(height: 4),
      Padding(padding: EdgeInsets.only(bottom: 18), child: Text(tr('Minimums à atteindre et plafonds facultatifs.'), style: T.subtitle)),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Field(label: tr('Protéines min'), controller: _d.c['proteinMinG']!, unit: 'g', swatch: C.protein, number: true)),
        const SizedBox(width: 12),
        Expanded(child: Field(label: tr('Fibres min'), controller: _d.c['fiberMinG']!, unit: 'g', swatch: C.fiber, number: true)),
      ]),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Field(label: tr('Glucides max'), controller: _d.c['carbsMaxG']!, unit: 'g', swatch: C.carbs, number: true, hint: '—')),
        const SizedBox(width: 12),
        Expanded(child: Field(label: tr('Lipides max'), controller: _d.c['fatMaxG']!, unit: 'g', swatch: C.fat, number: true, hint: '—')),
      ]),
      if (p != null) _Help(text: tr('Repère courant en perte de poids : ~1,8 g/kg.'), action: 'Utiliser $p g', onAction: () => _d.set('proteinMinG', p.toDouble())),
    ]);
  }

  Widget _step4() {
    Widget line(Color c, String pre, String value, String post) => Row(children: [
          Swatch(c),
          Flexible(child: Text.rich(TextSpan(children: [TextSpan(text: '$pre '), TextSpan(text: value, style: const TextStyle(fontWeight: FontWeight.w700)), TextSpan(text: post)]), style: const TextStyle(fontSize: 15))),
        ]);
    final target = _d.num('targetWeightKg');
    final maint = _d.num('maintenanceCalories');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr("C'est prêt"), style: T.largeTitle),
      const SizedBox(height: 14),
      AppCard(
        child: Row(children: [
          const ActivityRings(data: _preview, size: 128),
          const SizedBox(width: 20),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              line(C.calories, '${tr('Calories')} ≤', n0(_d.num('dailyCaloriesMax')), ' kcal'),
              const SizedBox(height: 8),
              line(C.protein, '${tr('Protéines')} ≥', n0(_d.num('proteinMinG')), ' g'),
              const SizedBox(height: 8),
              line(C.fiber, '${tr('Fibres')} ≥', n0(_d.num('fiberMinG')), ' g'),
              const SizedBox(height: 8),
              line(C.burned, '${tr('Actives')} ≥', n0(_d.num('activeCaloriesGoal')), ' kcal'),
              const SizedBox(height: 8),
              line(C.steps, '${tr('Pas')} ≥', n0(_d.num('stepsGoal')), ''),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: 16),
      ListGroup(children: [
        ListRow(child: _kv(tr('Poids de départ'), '${n1(_d.num('initialWeightKg'))} kg')),
        if (target != null && target > 0) ListRow(child: _kv(tr('Objectif'), '${n1(target)} kg')),
        if (maint != null && maint > 0) ListRow(child: _kv(tr('Dépense hors sport'), '${n0(maint)} kcal')),
      ]),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 16), child: ErrorBanner(_error!)),
    ]);
  }

  Widget _kv(String k, String v) => Row(children: [
        Text(k, style: const TextStyle(fontSize: 17, color: C.text2)),
        const Spacer(),
        Text(v, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
      ]);

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final body = [_step0, _step1, _step2, _step3, _step4][_step]();
    final last = _step == _stepCount - 1;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, mq.padding.top + 16, 20, mq.viewInsets.bottom > 0 ? mq.viewInsets.bottom + 8 : mq.padding.bottom + 20),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: Column(
            children: [
              Row(children: [
                for (var i = 0; i < _stepCount; i++) ...[
                  if (i > 0) const SizedBox(width: 6),
                  Expanded(
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 400),
                      curve: Ease.spring,
                      height: 4,
                      decoration: BoxDecoration(color: i <= _step ? C.text : C.surface2, borderRadius: BorderRadius.circular(2)),
                    ),
                  ),
                ],
              ]),
              const SizedBox(height: 24),
              Expanded(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 550),
                  switchInCurve: Ease.spring,
                  switchOutCurve: Curves.easeOut,
                  transitionBuilder: (child, anim) {
                    final entering = child.key == ValueKey(_step);
                    final slide = Tween(begin: Offset(entering ? (_forward ? 0.08 : -0.08) : 0, 0), end: Offset.zero).animate(anim);
                    return FadeTransition(opacity: anim, child: SlideTransition(position: slide, child: child));
                  },
                  layoutBuilder: (current, previous) => Stack(alignment: Alignment.topCenter, children: [...previous, if (current != null) current]),
                  child: SingleChildScrollView(
                    key: ValueKey(_step),
                    physics: const BouncingScrollPhysics(),
                    keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                    child: body,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(children: [
                if (_step > 0) ...[
                  Expanded(child: AppButton(tr('Retour'), style: BtnStyle.secondary, onPressed: _back)),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: AppButton(
                    last ? (_saving ? tr('Enregistrement…') : tr('Commencer')) : tr('Continuer'),
                    onPressed: _canContinue && !_saving ? _next : null,
                  ),
                ),
              ]),
            ],
          ),
        ),
      ),
    );
  }
}

class _Help extends StatelessWidget {
  const _Help({required this.text, this.action, this.onAction});

  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 0, 4, 0),
      child: Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
        Text('$text ', style: const TextStyle(fontSize: 13, color: C.text2)),
        if (action != null) Pressable(onTap: onAction, child: Text(action!, style: const TextStyle(fontSize: 13, color: C.accent))),
      ]),
    );
  }
}
