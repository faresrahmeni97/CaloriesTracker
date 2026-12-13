import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/badge_art.dart';
import '../../shared/medal.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ring_variants.dart';
import '../../shared/ui.dart';

/// Nom de chaque effet, tel qu'affiché dans la vitrine.
const _styleLabel = {
  VfxStyle.silk: 'Soie',
  VfxStyle.ribbon: 'Ruban',
  VfxStyle.smoke: 'Fumée',
  VfxStyle.plasma: 'Plasma',
  VfxStyle.bubbles: 'Bulles de glace',
  VfxStyle.eclipse: 'Éclipse',
  VfxStyle.fire: 'Feu',
  VfxStyle.star: 'Étoile',
  VfxStyle.sparkler: 'Cierge magique',
  VfxStyle.fireworks: 'Feu d’artifice',
  VfxStyle.love: 'Cœurs',
};

/// Familles de trophées fêtés par leur médaille (les défis ont leur section).
const _families = [
  AchievementCategory.activity,
  AchievementCategory.steps,
  AchievementCategory.consistency,
  AchievementCategory.nutrition,
  AchievementCategory.weight,
];

/// Vitrine des animations : toutes les célébrations à portée de doigt, pour vérifier leur rendu. Chaque ligne
/// passe par les vrais écrans (RingBurst, StepsAward, Celebration), exactement comme quand le trophée est gagné.
/// Affichée dans l'onglet Profil (et non par-dessus) : les animations du shell restent au premier plan.
class ShowcasePage extends StatefulWidget {
  const ShowcasePage({super.key});

  @override
  State<ShowcasePage> createState() => _ShowcasePageState();
}

class _ShowcasePageState extends State<ShowcasePage> {
  late final TrackingStore _store = context.read<TrackingStore>();

  @override
  void initState() {
    super.initState();
    if (_store.achievements.data == null) _store.achievements.load();
  }

  void _playSteps() {
    final goal = _store.goals?.stepsGoal ?? 10000;
    _store.rings.previewSteps((goal * 1.0432).roundToDouble(), goal);
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _store.achievements,
      builder: (context, _) {
        final badges = _store.achievements.data?.badges;
        return PageScroll(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: Pressable(
                onTap: () => _store.showcase.value = false,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    const Icon(Icons.chevron_left_rounded, color: C.accent, size: 28),
                    Text(tr('Profil'), style: const TextStyle(fontSize: 17, color: C.accent)),
                  ]),
                ),
              ),
            ),
            LargeTitle(tr('Vitrine des animations')),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 4, 4, 0),
              child: Text(tr('Touchez une animation pour la jouer, telle qu’elle apparaît quand vous la gagnez.'), style: const TextStyle(fontSize: 15, color: C.text2)),
            ),

            SectionTitle(tr('Objectifs du jour')),
            ListGroup(children: [
              for (final k in goalOrder.where((k) => k != GoalKey.steps))
                _row(dots: [classic[k]!.color], title: tr(goalLabel[k]!), value: tr(_styleLabel[VfxStyle.silk]!), onTap: () => _store.rings.preview([k])),
              _row(
                dots: [for (final k in [GoalKey.kcal, GoalKey.prot, GoalKey.fib]) classic[k]!.color],
                title: tr('Trois objectifs d’un coup'),
                value: tr(_styleLabel[VfxStyle.silk]!),
                onTap: () => _store.rings.preview([GoalKey.kcal, GoalKey.prot, GoalKey.fib]),
              ),
              _row(dots: [classic[GoalKey.steps]!.color], title: tr('Objectif de pas'), value: tr(_styleLabel[VfxStyle.sparkler]!), onTap: _playSteps),
            ]),

            SectionTitle(tr('Défis'), small: tr('Animations rares')),
            ListGroup(children: [
              for (final e in challengeFx.entries)
                () {
                  final badge = _asEarned(badges?.where((b) => b.id == e.key).firstOrNull ?? _placeholder(e.key, e.value));
                  return _row(
                    medal: artOf(badge),
                    title: badge.title,
                    subtitle: '${tr(e.value.rarity)} · ${tr(e.value.name)}',
                    value: tr(_styleLabel[e.value.style]!),
                    onTap: () => _store.achievements.replay(badge),
                  );
                }(),
            ]),

            if (badges == null)
              Padding(padding: const EdgeInsets.all(16), child: Text(tr('Chargement des trophées…'), style: const TextStyle(color: C.text2)))
            else
              for (final category in _families)
                if (badges.any((b) => b.category == category && !challengeFx.containsKey(b.id))) ...[
                  SectionTitle(tr(categoryLabel[category]!)),
                  ListGroup(children: [
                    for (final b in badges.where((b) => b.category == category && !challengeFx.containsKey(b.id)).map(_asEarned))
                      _row(medal: artOf(b), title: b.title, subtitle: b.description, onTap: () => _store.achievements.replay(b)),
                  ]),
                ],
          ],
        );
      },
    );
  }

  Widget _row({List<Color>? dots, BadgeArt? medal, required String title, String? subtitle, String? value, required VoidCallback onTap}) {
    return ListRow(
      onTap: onTap,
      padding: EdgeInsets.symmetric(horizontal: 16, vertical: medal != null ? 8 : 12),
      child: Row(children: [
        SizedBox(
          width: 42,
          child: medal != null
              ? Medal(art: medal, size: 42)
              : Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  for (var i = 0; i < dots!.length; i++)
                    Transform.translate(
                      offset: Offset(-4.0 * i, 0),
                      child: Container(
                        width: 14,
                        height: 14,
                        decoration: BoxDecoration(shape: BoxShape.circle, color: dots[i], boxShadow: [BoxShadow(color: dots[i].withValues(alpha: 0.6), blurRadius: 8)]),
                      ),
                    ),
                ]),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, color: C.text)),
            if (subtitle != null && subtitle.isNotEmpty) Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: C.text2)),
          ]),
        ),
        if (value != null) Padding(padding: const EdgeInsets.only(left: 8), child: Text(value, style: const TextStyle(fontSize: 15, color: C.text2))),
        const Padding(padding: EdgeInsets.only(left: 8), child: Icon(Icons.play_arrow_rounded, color: C.accent, size: 18)),
      ]),
    );
  }
}

/// Montré comme gagné : la vitrine joue l'animation telle qu'elle apparaît au moment de la victoire.
Achievement _asEarned(Achievement b) => Achievement(
      id: b.id,
      category: b.category,
      title: b.title,
      description: b.description,
      earned: true,
      earnedOn: b.earnedOn,
      count: b.count < 1 ? 1 : b.count,
      current: b.current,
      target: b.target,
      unit: b.unit,
    );

/// Défi que l'API ne renvoie pas (encore) : on le montre avec le nom de son effet.
Achievement _placeholder(String id, ChallengeFx fx) => Achievement(
      id: id,
      category: id.startsWith('burn-')
          ? AchievementCategory.activity
          : id.startsWith('steps-')
              ? AchievementCategory.steps
              : id.startsWith('weight-')
                  ? AchievementCategory.weight
                  : AchievementCategory.challenge,
      title: tr(fx.name),
      description: '',
      earned: true,
      earnedOn: null,
      count: 1,
      current: 0,
      target: 1,
      unit: '',
    );
