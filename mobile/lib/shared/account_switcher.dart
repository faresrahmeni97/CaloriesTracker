import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/auth/auth_service.dart';
import '../core/i18n/i18n.dart';
import '../core/stores.dart';
import '../core/theme.dart';
import 'page_scroll.dart';

class _Account {
  const _Account(this.id, this.name, this.profile, this.colors);
  final String id, name;

  /// null : mon propre suivi.
  final ViewedProfile? profile;
  final List<Color> colors;

  String get initial => name.characters.firstOrNull?.toUpperCase() ?? '?';
  Gradient get gradient => LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: colors);
}

/// Mon compte garde le dégradé violet de l'avatar ; les suivis partagés prennent une couleur stable selon leur id.
const _mine = [Color(0xFF5E5CE6), Color(0xFFBF5AF2)];
const _others = [
  [Color(0xFFFF9F0A), Color(0xFFFF375F)],
  [Color(0xFF30D158), Color(0xFF0A84FF)],
  [Color(0xFF64D2FF), Color(0xFF5E5CE6)],
  [Color(0xFFFFD60A), Color(0xFFFF9F0A)],
  [Color(0xFFFF6482), Color(0xFFBF5AF2)],
];

/// Même hachage que le web : un compte a la même couleur sur les deux clients.
List<Color> _colorsOf(String id) => _others[id.codeUnits.fold<int>(7, (h, c) => (h * 31 + c) & 0xFFFFFFFF) % _others.length];

/// Distance (px) au-delà de laquelle un glissé change de compte.
const _swipe = 22.0;
const _size = 36.0;

/// Avatar du compte affiché, comme dans Gmail : un glissé vers le haut ou le bas passe au suivi suivant
/// (le mien, puis ceux qu'on m'a partagés), un appui ouvre le profil.
class AccountSwitcher extends StatefulWidget {
  const AccountSwitcher({super.key});

  @override
  State<AccountSwitcher> createState() => _AccountSwitcherState();
}

class _AccountSwitcherState extends State<AccountSwitcher> with TickerProviderStateMixin {
  /// Retour élastique de l'avatar quand on le lâche.
  late final _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 450));

  /// Arrivée du nouvel avatar, par le haut ou par le bas.
  late final _roll = AnimationController(vsync: this, duration: const Duration(milliseconds: 500), value: 1);
  late final _flash = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));

  double _drag = 0;
  double _release = 0;
  bool _dragging = false;
  int _rollDir = 1;
  String _flashText = '';

  @override
  void dispose() {
    _back.dispose();
    _roll.dispose();
    _flash.dispose();
    super.dispose();
  }

  List<_Account> _accounts(BuildContext context) {
    final me = context.watch<AuthService>().user;
    final store = context.watch<TrackingStore>();
    return [
      _Account(me?.id ?? 'me', me?.displayName ?? '?', null, _mine),
      for (final s in store.sharedWithMe)
        _Account(
          s.owner.id,
          s.owner.displayName,
          ViewedProfile(ownerId: s.owner.id, displayName: s.owner.displayName, permission: s.permission),
          _colorsOf(s.owner.id),
        ),
    ];
  }

  int _index(List<_Account> list) {
    final owner = context.read<TrackingStore>().viewed?.ownerId;
    return owner == null ? 0 : math.max(0, list.indexWhere((a) => a.id == owner));
  }

  void _update(double d) {
    // Suit le doigt puis résiste, comme un élastique.
    setState(() {
      _dragging = true;
      _drag = d;
    });
  }

  void _end(List<_Account> list) {
    final d = _drag;
    _release = d.sign * math.min(14, d.abs() * 0.45);
    setState(() {
      _dragging = false;
      _drag = 0;
    });
    _back.forward(from: 0);
    // Vers le bas (ou la droite) : compte suivant, comme Gmail.
    if (d.abs() >= _swipe) _shift(list, d > 0 ? 1 : -1);
  }

  void _shift(List<_Account> list, int dir) {
    if (list.length < 2) return;
    final next = list[(_index(list) + dir + list.length) % list.length];
    HapticFeedback.selectionClick();
    _rollDir = dir;
    _flashText = next.profile != null ? next.name : tr('Mon suivi');
    _roll.forward(from: 0);
    _flash.forward(from: 0);
    context.read<TrackingStore>().viewProfile(next.profile);
  }

  /// Étiquette du compte choisi : apparaît, reste, puis s'efface.
  double _flashOpacity(double t) => t < 0.15 ? t / 0.15 : (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25);

  @override
  Widget build(BuildContext context) {
    final list = _accounts(context);
    final cur = list[_index(list)];
    final peek = list.length > 1 ? list[(_index(list) + 1) % list.length] : null;
    final multi = list.length > 1;
    final reduce = MediaQuery.disableAnimationsOf(context);

    final base = cur.profile != null ? tr('Suivi de {name}', {'name': cur.name}) : tr('Profil');
    final label = multi ? '$base. ${tr('Glissez vers le haut ou le bas pour changer de suivi.')}' : base;

    final avatar = AnimatedBuilder(
      animation: Listenable.merge([_back, _roll]),
      builder: (context, _) {
        final offset = _dragging
            ? _drag.sign * math.min(14, _drag.abs() * 0.45)
            : _release * (1 - Curves.easeOutBack.transform(_back.value));
        final t = reduce ? 1.0 : Curves.easeOutBack.transform(_roll.value);
        final face = Transform.translate(
          offset: Offset(0, -_rollDir * (1 - t) * _size),
          child: Transform.scale(
            scale: 0.7 + 0.3 * t,
            child: Opacity(
              opacity: _roll.value.clamp(0.0, 1.0),
              child: Container(
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, gradient: cur.gradient),
                child: Text(cur.initial, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
              ),
            ),
          ),
        );
        return Transform.translate(
          offset: Offset(0, offset),
          child: SizedBox.square(dimension: _size, child: ClipOval(child: face)),
        );
      },
    );

    return Semantics(
      button: true,
      label: label,
      onIncrease: multi ? () => _shift(list, 1) : null,
      onDecrease: multi ? () => _shift(list, -1) : null,
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          // Le glissé se mesure depuis le point de contact, comme sur le web.
          dragStartBehavior: DragStartBehavior.down,
          onTap: () => context.read<TrackingStore>().goToTab(5),
          onVerticalDragUpdate: multi ? (d) => _update(_drag + d.delta.dy) : null,
          onVerticalDragEnd: multi ? (_) => _end(list) : null,
          onVerticalDragCancel: multi ? () => _end(const []) : null,
          onHorizontalDragUpdate: multi ? (d) => _update(_drag + d.delta.dx) : null,
          onHorizontalDragEnd: multi ? (_) => _end(list) : null,
          onHorizontalDragCancel: multi ? () => _end(const []) : null,
          child: Stack(clipBehavior: Clip.none, children: [
            avatar,
            // Le compte suivant dépasse derrière : on devine qu'il y a autre chose à faire glisser.
            if (peek != null)
              Positioned(
                right: -5,
                bottom: -5,
                child: AnimatedScale(
                  scale: _dragging ? 1.2 : 1,
                  duration: const Duration(milliseconds: 300),
                  curve: Curves.easeOutBack,
                  child: Container(
                    width: 18,
                    height: 18,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(shape: BoxShape.circle, gradient: peek.gradient, border: Border.all(color: C.bg, width: 2)),
                    child: Text(peek.initial, style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: Colors.white, height: 1)),
                  ),
                ),
              ),
            Positioned(
              right: _size + 8,
              top: 0,
              bottom: 0,
              child: IgnorePointer(
                child: AnimatedBuilder(
                  animation: _flash,
                  builder: (context, _) {
                    final t = _flash.value;
                    if (t == 0 || t == 1) return const SizedBox.shrink();
                    final appear = Curves.easeOutBack.transform((t / 0.15).clamp(0.0, 1.0));
                    return Center(
                      child: Opacity(
                        opacity: _flashOpacity(t).clamp(0.0, 1.0),
                        child: Transform.translate(
                          offset: Offset(8 * (1 - appear), 0),
                          child: Transform.scale(
                            scale: 0.9 + 0.1 * appear,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                              decoration: BoxDecoration(color: C.surface3, borderRadius: BorderRadius.circular(14)),
                              child: Text(_flashText, maxLines: 1, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: C.text)),
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Titre de page avec l'avatar qui change de suivi à droite ; actions : boutons placés avant l'avatar.
class PageTitle extends StatelessWidget {
  const PageTitle(this.title, {super.key, this.actions = const []});
  final String title;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(child: LargeTitle(title)),
        for (final a in actions) Padding(padding: const EdgeInsets.only(right: 12, bottom: 9), child: a),
        const AccountSwitcher(),
      ]);
}
