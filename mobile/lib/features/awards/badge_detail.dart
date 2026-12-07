import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';

import '../../core/api/models.dart';
import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../core/util/dates.dart';
import '../../shared/badge_art.dart';
import '../../shared/medal.dart';
import '../../shared/ring_variants.dart';
import '../../shared/ui.dart';
import '../../shared/widgets.dart';

const _size = 210.0;

/// Coupe un texte en lignes courtes pour la gravure au dos de la médaille.
List<String> _wrap(String text, [int max = 16]) {
  final lines = <String>[];
  var line = '';
  for (final word in text.split(' ')) {
    if (line.isNotEmpty && ('$line $word').length > max) {
      lines.add(line);
      line = word;
    } else {
      line = line.isNotEmpty ? '$line $word' : word;
    }
  }
  if (line.isNotEmpty) lines.add(line);
  return lines.take(3).toList();
}

/// Fiche d'un trophée : la médaille tourne à l'ouverture et se fait pivoter au doigt ; au dos, la date
/// d'obtention gravée, ou la progression pour un trophée à gagner.
Future<void> openBadgeDetail(BuildContext context, Achievement badge, TrackingStore store) {
  return showGlassSheet<void>(
    context,
    title: badge.title,
    cancelLabel: tr('Fermer'),
    builder: (ctx) => _Detail(badge: badge, onReplay: () {
      Navigator.of(ctx).pop();
      store.achievements.replay(badge);
    }),
  );
}

class _Detail extends StatelessWidget {
  const _Detail({required this.badge, required this.onReplay});

  final Achievement badge;
  final VoidCallback onReplay;

  @override
  Widget build(BuildContext context) {
    final art = artOf(badge);
    final fx = challengeFx[badge.id];
    final pct = (progressOf(badge) * 100).round();

    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 20),
      child: Column(children: [
        _Coin(badge: badge, art: art),
        Padding(padding: EdgeInsets.only(bottom: 14), child: Text(tr('Faites glisser la médaille pour la retourner.'), style: T.small)),
        Text(tr(categoryLabel[badge.category]!).toUpperCase(), style: T.eyebrow),
        Padding(padding: const EdgeInsets.fromLTRB(0, 4, 0, 6), child: Text(badge.title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700))),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 340),
          child: Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(badge.description, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, color: C.text2))),
        ),
        if (badge.earned) ...[
          Text(tr('Obtenu le {date}', {'date': formatDayFull(badge.earnedOn ?? todayIso())}), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: C.ok)),
          if (badge.count > 1) Padding(padding: const EdgeInsets.only(top: 6), child: Text(tr('Gagné {n} fois', {'n': badge.count}), style: T.muted)),
        ] else ...[
          Text(progressText(badge), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: SizedBox(width: 220, child: Semantics(value: '$pct %', child: Meter(value: progressOf(badge), color: art.to)))),
          Text(remainingText(badge), style: T.muted),
        ],
        Padding(
          padding: const EdgeInsets.only(top: 22),
          child: Opacity(
            opacity: badge.earned ? 1 : 0.5,
            child: Column(children: [
              if (fx != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(999), gradient: LinearGradient(colors: fx.chip.length == 1 ? [fx.chip.first, fx.chip.first] : fx.chip)),
                  child: Text('${tr(fx.rarity)} · ${tr(fx.name)}'.toUpperCase(), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.9, color: fx.dark ? const Color(0xFF1A1205) : Colors.white)),
                ),
              if (badge.earned) Padding(padding: const EdgeInsets.only(top: 10), child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 280), child: AppButton("✦ Voir l'animation", style: BtnStyle.secondary, onPressed: onReplay)))
              else if (fx != null) Padding(padding: EdgeInsets.only(top: 10), child: Text(tr('Animation rare débloquée avec ce défi'), style: T.small)),
            ]),
          ),
        ),
      ]),
    );
  }
}

/// La pièce : face, tranche en couches de métal, dos gravé. Se retourne au doigt et se pose sur la face
/// la plus proche avec un ressort.
class _Coin extends StatefulWidget {
  const _Coin({required this.badge, required this.art});

  final Achievement badge;
  final BadgeArt art;

  @override
  State<_Coin> createState() => _CoinState();
}

class _CoinState extends State<_Coin> with TickerProviderStateMixin {
  late final AnimationController _spin = AnimationController(vsync: this, duration: const Duration(milliseconds: 1300))..forward();
  late final AnimationController _angle = AnimationController.unbounded(vsync: this, value: 0);
  double _startX = 0, _startAngle = 0;
  bool _drag = false;

  @override
  void dispose() {
    _spin.dispose();
    _angle.dispose();
    super.dispose();
  }

  void _release() {
    if (!_drag) return;
    _drag = false;
    final target = (_angle.value / 180).round() * 180.0;
    HapticFeedback.selectionClick();
    _angle.animateWith(SpringSimulation(const SpringDescription(mass: 1, stiffness: 120, damping: 12), _angle.value, target, _angle.velocity / 60));
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.badge;
    final art = widget.art;
    final shape = medalShapes[art.shape]!;
    final gold = art.metal == MedalMetal.gold;
    final edge = !b.earned ? const Color(0xFF1C1C1E) : (gold ? const Color(0xFF8A6216) : const Color(0xFF74747C));

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onHorizontalDragStart: (d) {
        _drag = true;
        _angle.stop();
        _startX = d.localPosition.dx;
        _startAngle = _angle.value;
      },
      onHorizontalDragUpdate: (d) => _angle.value = _startAngle + (d.localPosition.dx - _startX) * 0.9,
      onHorizontalDragEnd: (_) => _release(),
      onHorizontalDragCancel: _release,
      onTap: () {
        // Un toucher suffit aussi à la retourner.
        _drag = true;
        _angle.animateWith(SpringSimulation(const SpringDescription(mass: 1, stiffness: 120, damping: 12), _angle.value, (_angle.value / 180).round() * 180.0 + 180, 0));
      },
      child: Semantics(
        image: true,
        label: b.earned ? tr('Médaille {title}, obtenue', {'title': b.title}) : tr('Médaille {title}, à gagner : {progress}', {'title': b.title, 'progress': progressText(b)}),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: AnimatedBuilder(
            animation: Listenable.merge([_spin, _angle]),
            builder: (context, _) {
              final e = const Cubic(0.16, 0.9, 0.3, 1.04).transform(_spin.value);
              final deg = _angle.value;
              final rad = deg * math.pi / 180;
              final frontVisible = math.cos(rad) >= 0;

              Widget layer(double z, Widget child) => Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.identity()..translateByDouble(0, 0, z, 1),
                    child: child,
                  );

              final edges = [
                for (final z in const [-4.5, -3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.5])
                  layer(z, CustomPaint(size: const Size(_size, _size), painter: _EdgePainter(shape, edge))),
              ];
              final front = layer(-5, Medal(art: art, earned: b.earned, size: _size, shine: b.earned));
              final back = layer(
                5,
                Transform(
                  alignment: Alignment.center,
                  transform: Matrix4.identity()..rotateY(math.pi),
                  child: CustomPaint(size: const Size(_size, _size), painter: _BackPainter(b, art, shape)),
                ),
              );

              final m = Matrix4.identity()
                ..setEntry(3, 2, 1 / 900 / 1.0)
                ..rotateY(rad + (-360 * (1 - e)) * math.pi / 180)
                ..scaleByDouble(0.6 + 0.4 * e, 0.6 + 0.4 * e, 1, 1);

              return Opacity(
                opacity: (_spin.value / 0.3).clamp(0.0, 1.0),
                child: Transform(
                  alignment: Alignment.center,
                  transform: m,
                  child: SizedBox(
                    width: _size,
                    height: _size,
                    child: Stack(clipBehavior: Clip.none, children: [...edges, if (frontVisible) back else front, if (frontVisible) front else back]),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _EdgePainter extends CustomPainter {
  _EdgePainter(this.shape, this.color);
  final Path shape;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    canvas.drawPath(shape, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_EdgePainter old) => old.color != color;
}

class _BackPainter extends CustomPainter {
  _BackPainter(this.badge, this.art, this.shape);
  final Achievement badge;
  final BadgeArt art;
  final Path shape;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    final gold = art.metal == MedalMetal.gold;
    final stops = gold
        ? [hex('#fff3c9'), hex('#c99b3c'), hex('#f4dc93'), hex('#9c6d17')]
        : [hex('#f4f4f7'), hex('#a9a9b1'), hex('#e4e4e8'), hex('#8b8b93')];
    canvas.drawPath(
      shape,
      Paint()
        ..shader = badge.earned ? LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: stops).createShader(shape.getBounds()) : null
        ..color = const Color(0xFF0C0C0D),
    );
    canvas.drawPath(shape, Paint()..style = PaintingStyle.stroke..strokeWidth = 1.5..color = badge.earned ? const Color(0x4D000000) : const Color(0xFF3A3A3C));

    final title = _wrap(badge.title.toUpperCase());
    final lines = badge.earned
        ? [...title, '', badge.earnedOn != null ? formatDayFull(badge.earnedOn!) : '']
        : [...title, '', progressText(badge)];
    final top = 50 - ((lines.length - 1) * 9) / 2 + 2;
    final color = !badge.earned ? const Color(0xFF6E6E73) : (gold ? const Color(0xFF6E4C0C) : const Color(0xFF5B5B63));
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].isEmpty) continue;
      final lead = i == 0;
      final tp = TextPainter(
        text: TextSpan(text: lines[i], style: TextStyle(fontSize: lead ? 8 : 6.5, fontWeight: lead ? FontWeight.w800 : FontWeight.w600, letterSpacing: 0.3, color: color)),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(50 - tp.width / 2, top + i * 9 - tp.height / 2));
    }
  }

  @override
  bool shouldRepaint(_BackPainter old) => false;
}
