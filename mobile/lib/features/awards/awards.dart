import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/badge_art.dart';
import '../../shared/flame.dart';
import '../../shared/medal.dart';
import '../../shared/page_scroll.dart';
import '../../shared/ui.dart';
import 'badge_detail.dart';

const _order = [
  AchievementCategory.challenge,
  AchievementCategory.activity,
  AchievementCategory.steps,
  AchievementCategory.consistency,
  AchievementCategory.nutrition,
  AchievementCategory.weight,
];

/// Apparence d'un record : couleur et pictogramme.
const _recordStyle = <String, (Color, String)>{
  'max-burn': (C.burned, 'flame'),
  'best-week-burn': (C.burned, 'flame'),
  'max-steps': (C.steps, 'steps'),
  'best-week-steps': (C.steps, 'steps'),
  'longest-steps-streak': (C.steps, 'calendar'),
  'longest-streak': (Color(0xFF64D2FF), 'calendar'),
  'longest-perfect': (C.proteinEnd, 'rings'),
  'lowest-weight': (Color(0xFFC58CFF), 'scale'),
  'best-deficit': (C.caloriesEnd, 'down'),
};

const _recordSvg = {
  'calendar': '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  'rings': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/>',
  'scale': '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 13z"/>',
  'down': '<path d="M12 4v15M6 13l6 6 6-6"/>',
};

/// Trophées : vitrine des médailles par famille, records personnels et objectifs à portée de main.
class AwardsPage extends StatelessWidget {
  const AwardsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<TrackingStore>();
    final a = context.watch<AchievementsStore>().data;

    return PageScroll(
      onRefresh: () async {
        await store.achievements.load();
      },
      topExtra: store.isOther ? 56 : 0,
      children: [
        LargeTitle(tr('Trophées')),
        if (a == null)
          const Padding(padding: EdgeInsets.only(top: 8), child: Skeleton(height: 160))
        else
          ..._content(context, store, a),
      ],
    );
  }

  List<Widget> _content(BuildContext context, TrackingStore store, Achievements a) {
    final recent = a.badges.where((b) => b.earned && b.earnedOn != null).toList()..sort((x, y) => y.earnedOn!.compareTo(x.earnedOn!));
    final next = a.badges.where((b) => !b.earned && progressOf(b) > 0).toList()..sort((x, y) => progressOf(y).compareTo(progressOf(x)));

    void open(Achievement b) => openBadgeDetail(context, b, store);

    return [
      // Vitrine : les trois derniers trophées gagnés
      Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Rise(
          child: AppCard(
            clip: true,
            child: LayoutBuilder(builder: (context, box) {
              final narrow = box.maxWidth < 300;
              final showcase = SizedBox(
                width: math.max(120.0, recent.isEmpty ? 80 : 92.0 + (math.min(3, recent.length) - 1) * 44),
                height: 96,
                child: recent.isEmpty
                    ? Center(child: Medal(art: badgeArt('first-day', AchievementCategory.consistency), earned: false, size: 80))
                    : Stack(clipBehavior: Clip.none, children: [
                        for (var i = math.min(3, recent.length) - 1; i >= 0; i--)
                          Positioned(
                            left: i == 0 ? 0 : 92.0 - 26 + (i - 1) * 44,
                            top: i == 0 ? 2 : 13,
                            child: _Pop(
                              delay: Duration(milliseconds: i * 120 + 150),
                              child: Medal(art: artOf(recent[i]), size: i == 0 ? 92 : 70, shine: i == 0, tilt: true),
                            ),
                          ),
                      ]),
              );
              final text = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text.rich(TextSpan(children: [
                  TextSpan(text: '${a.earnedCount}', style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w700)),
                  TextSpan(text: ' / ${a.totalCount}', style: T.unit.copyWith(fontSize: 19)),
                ])),
                Text(tr('trophées gagnés'), style: T.muted),
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Meter(
                    value: a.totalCount == 0 ? 0 : a.earnedCount / a.totalCount,
                    color: C.warn,
                    gradient: const LinearGradient(colors: [Color(0xFFFFD60A), Color(0xFFFF9F0A)]),
                  ),
                ),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  _Chip('${a.currentStreak}', tr('j de série')),
                  _Chip('${a.perfectDays}', tr('j parfaits')),
                ]),
              ]);
              return narrow
                  ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [showcase, const SizedBox(height: 12), text])
                  : Row(children: [showcase, const SizedBox(width: 18), Expanded(child: text)]);
            }),
          ),
        ),
      ),

      if (next.isNotEmpty) ...[
        SectionTitle(tr('À portée de main')),
        ListGroup(children: [
          for (final b in next.take(3))
            ListRow(
              onTap: () => open(b),
              child: Row(children: [
                Medal(art: artOf(b), earned: false, size: 46),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(b.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                    Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Meter(value: progressOf(b), color: artOf(b).to, height: 4)),
                    Text('${remainingText(b)} · ${(progressOf(b) * 100).round()} %', style: T.small),
                  ]),
                ),
                const Text('›', style: TextStyle(fontSize: 22, color: C.text3)),
              ]),
            ),
        ]),
      ],

      SectionTitle(tr('Records personnels')),
      SizedBox(
        height: 150,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          physics: const BouncingScrollPhysics(),
          clipBehavior: Clip.none,
          itemCount: a.records.length,
          separatorBuilder: (_, __) => const SizedBox(width: 12),
          itemBuilder: (context, i) => _Record(a.records[i]),
        ),
      ),

      for (final cat in _order)
        if (a.badges.any((b) => b.category == cat)) ..._group(context, cat, a.badges.where((b) => b.category == cat).toList(), open),
    ];
  }

  List<Widget> _group(BuildContext context, AchievementCategory cat, List<Achievement> list, void Function(Achievement) open) {
    final earned = list.where((b) => b.earned).length;
    return [
      SectionTitle(tr(categoryLabel[cat]!), small: tr('{n} sur {total}', {'n': earned, 'total': list.length})),
      LayoutBuilder(builder: (context, box) {
        final cols = box.maxWidth < 330 ? 2 : 3;
        final cell = (box.maxWidth - (cols - 1) * 10) / cols;
        return Wrap(
          spacing: 10,
          runSpacing: 22,
          children: [
            for (var i = 0; i < list.length; i++)
              SizedBox(
                width: cell,
                child: Rise(delay: Duration(milliseconds: math.min(i, 11) * 45), child: _Badge(list[i], onTap: () => open(list[i]))),
              ),
          ],
        );
      }),
    ];
  }
}

class _Pop extends StatefulWidget {
  const _Pop({required this.child, required this.delay});
  final Widget child;
  final Duration delay;

  @override
  State<_Pop> createState() => _PopState();
}

class _PopState extends State<_Pop> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 800));

  @override
  void initState() {
    super.initState();
    Future.delayed(widget.delay, () {
      if (mounted) _c.forward();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (_, child) {
        final v = const Cubic(0.32, 1.2, 0.5, 1).transform(_c.value);
        return Opacity(
          opacity: (_c.value * 3).clamp(0.0, 1.0),
          child: Transform.rotate(angle: -0.21 * (1 - v), child: Transform.scale(scale: 0.6 + 0.4 * v, child: child)),
        );
      },
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip(this.bold, this.text);
  final String bold, text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: C.surface2, borderRadius: BorderRadius.circular(999)),
        child: Text.rich(TextSpan(children: [
          TextSpan(text: bold, style: const TextStyle(color: C.text, fontWeight: FontWeight.w700)),
          TextSpan(text: ' $text'),
        ]), style: const TextStyle(fontSize: 13, color: C.text2)),
      );
}

class _Record extends StatelessWidget {
  const _Record(this.r);
  final PersonalRecord r;

  @override
  Widget build(BuildContext context) {
    final style = _recordStyle[r.id] ?? (C.text2, 'rings');
    final color = style.$1;
    final empty = r.value == null;
    final icon = switch (style.$2) {
      'flame' => Flame(intensity: empty ? 0 : 2.2, size: 26),
      'steps' => Svg(stepsSvg, size: 26, color: color),
      final k => Svg(_recordSvg[k] ?? _recordSvg['rings']!, size: 26, color: color),
    };
    return SizedBox(
      width: math.max(150, (MediaQuery.sizeOf(context).width - 32) * 0.46),
      child: Opacity(
        opacity: empty ? 0.85 : 1,
        child: AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.end, children: [
            SizedBox(height: 34, child: Align(alignment: Alignment.bottomLeft, child: icon)),
            const SizedBox(height: 4),
            Opacity(opacity: empty ? 0.6 : 1, child: Text(r.title.toUpperCase(), style: T.eyebrow, maxLines: 2, overflow: TextOverflow.ellipsis)),
            if (!empty) ...[
              ValueUnit(r.unit == 'kg' ? n1(r.value) : n0(r.value), r.unit, style: T.valueLg.copyWith(fontSize: 28)),
              Text(r.date == null ? '' : (r.id.startsWith('best-week') ? tr('Semaine du {date}', {'date': formatShortDay(r.date!)}) : formatShortDay(r.date!)), style: T.small),
            ] else ...[
              Text('–', style: T.valueLg.copyWith(fontSize: 28, color: C.text3)),
              Text(tr('Pas encore de record'), style: T.small),
            ],
          ]),
        ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.b, {required this.onTap});
  final Achievement b;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final art = artOf(b);
    final label = b.earned
        ? tr('{title}, obtenu le {date}', {'title': b.title, 'date': formatShortDay(b.earnedOn!)}) + (b.count > 1 ? tr(', {n} fois', {'n': b.count}) : '')
        : tr('{title}, à gagner, {progress}', {'title': b.title, 'progress': progressText(b)});
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      child: Pressable(
        onTap: () {
          HapticFeedback.selectionClick();
          onTap();
        },
        child: Column(children: [
          Stack(clipBehavior: Clip.none, alignment: Alignment.center, children: [
            Medal(art: art, earned: b.earned, size: 96),
            if (b.count > 1)
              Positioned(
                bottom: -6,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 22),
                  height: 22,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: const Color(0xFF636366), borderRadius: BorderRadius.circular(11), border: Border.all(color: C.bg, width: 2)),
                  child: Text('${b.count}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white, height: 1)),
                ),
              ),
          ]),
          const SizedBox(height: 8),
          Text(b.title, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, height: 1.25)),
          const SizedBox(height: 4),
          Text(b.earned ? (b.earnedOn == null ? '' : formatShortDay(b.earnedOn!)) : progressText(b), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: C.text2)),
          if (!b.earned && progressOf(b) > 0)
            Padding(padding: const EdgeInsets.only(top: 6), child: FractionallySizedBox(widthFactor: 0.72, child: Meter(value: progressOf(b), color: art.to, height: 4))),
        ]),
      ),
    );
  }
}
