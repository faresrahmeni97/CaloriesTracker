import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/i18n/i18n.dart';
import '../../core/stores.dart';
import '../../core/theme.dart';
import '../../shared/celebration.dart';
import '../../shared/glass_drop.dart';
import '../../shared/ring_burst.dart';
import '../../shared/steps_award.dart';
import '../../shared/ui.dart';
import '../awards/awards.dart';
import '../history/history.dart';
import '../profile/profile.dart';
import '../summary/summary.dart';
import '../trends/trends.dart';
import '../weight/weight_page.dart';

class _Tab {
  const _Tab(this.label, this.svg);
  final String label, svg;
}

const _tabs = [
  _Tab('Résumé', '<circle cx="14" cy="14" r="11"/><circle cx="14" cy="14" r="7"/><circle cx="14" cy="14" r="3"/>'),
  _Tab('Tendances', '<path d="M5 23V14M11 23V8M17 23v-6M23 23V5"/>'),
  _Tab('Poids', '<rect x="4.5" y="4.5" width="19" height="19" rx="6"/><path d="M9.5 11.5a6.5 6.5 0 0 1 9 0L14 15.5z"/>'),
  _Tab('Journal', '<rect x="5" y="5" width="18" height="19" rx="3"/><path d="M5 11h18M10 3v4M18 3v4"/>'),
  _Tab('Trophées',
      '<circle cx="14" cy="11" r="7"/><path d="M10.5 17 8.5 25l5.5-3 5.5 3-2-8"/><path d="m14 7.8 1 2 2.2.3-1.6 1.6.4 2.2-2-1-2 1 .4-2.2-1.6-1.6 2.2-.3z"/>'),
  _Tab('Profil', '<circle cx="14" cy="10" r="5"/><path d="M5 24c1.5-5 5-7 9-7s7.5 2 9 7"/>'),
];

/// Seuil de défilement avant que la barre ne se compacte (comme la barre d'onglets d'iOS 26).
const _compactAfter = 120.0;

/// Coquille de l'app connectée. La couche fonctionnelle est en Liquid Glass : barre d'onglets flottante
/// avec une goutte qui glisse et s'étire d'un onglet à l'autre, bandeau du suivi consulté. Le contenu,
/// lui, reste opaque et se fond sous les barres.
class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  int _tab = 0;
  bool _compact = false;
  double _lastY = 0;
  int _rev = -1;
  String? _owner;
  late final TrackingStore _store;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _store = context.read<TrackingStore>();
    _store.addListener(_onStore);
    _store.tabRequest.addListener(_onTabRequest);
    _onStore();
    _store.api.getShares().then((o) => _store.setPending(o.incoming.where((s) => s.pending).length)).catchError((_) {});
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _store.removeListener(_onStore);
    _store.tabRequest.removeListener(_onTabRequest);
    super.dispose();
  }

  void _onTabRequest() {
    final i = _store.tabRequest.value;
    if (i == null) return;
    _store.tabRequest.value = null;
    _select(i);
  }

  /// Trophées à jour après chaque saisie et à chaque changement de suivi : les nouveaux sont célébrés.
  void _onStore() {
    final owner = _store.viewed?.ownerId;
    if (_rev != _store.revision || _owner != owner) {
      _rev = _store.revision;
      _owner = owner;
      _store.achievements.load();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // De retour dans l'app (plusieurs heures plus tard, ou après une saisie ailleurs) : on rafraîchit.
    if (state == AppLifecycleState.resumed) _store.bump();
  }

  void _select(int i) {
    if (i == _tab) return;
    HapticFeedback.selectionClick();
    _store.showcase.value = false;
    setState(() {
      _tab = i;
      // Nouvel écran : la barre se redéploie.
      _compact = false;
      _lastY = 0;
    });
  }

  /// Se compacte en descendant, se redéploie dès qu'on remonte.
  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n is! ScrollUpdateNotification) return false;
    final y = math.max(0.0, n.metrics.pixels);
    var next = _compact;
    if (y > _lastY + 6 && y > _compactAfter) {
      next = true;
    } else if (y < _lastY - 6 || y <= _compactAfter) {
      next = false;
    }
    _lastY = y;
    if (next != _compact) setState(() => _compact = next);
    return false;
  }

  Widget _page(int i) => switch (i) {
        0 => const SummaryPage(),
        1 => const TrendsPage(),
        2 => const WeightPage(),
        3 => const HistoryPage(),
        4 => const AwardsPage(),
        _ => const ProfilePage(),
      };

  @override
  Widget build(BuildContext context) {
    final store = context.watch<TrackingStore>();
    final pad = MediaQuery.paddingOf(context);
    final viewed = store.viewed;

    return ListenableBuilder(
      listenable: Listenable.merge([store.rings, store.achievements, store.showcase]),
      builder: (context, _) {
        final ring = store.rings.queue.isEmpty ? null : store.rings.queue.first;
        // Les anneaux passent d'abord : les trophées attendent la fin de leur animation.
        final cel = ring == null && store.achievements.celebrations.isNotEmpty ? store.achievements.celebrations.first : null;
        final overlay = ring != null || cel != null;

        return PopScope(
          canPop: _tab == 0 && !overlay && !store.showcase.value,
          onPopInvokedWithResult: (didPop, _) {
            if (didPop) return;
            if (ring != null) {
              store.rings.dismiss();
            } else if (cel != null) {
              store.achievements.dismissCelebration();
            } else if (store.showcase.value) {
              store.showcase.value = false;
            } else {
              _select(0);
            }
          },
          child: Stack(
            children: [
              NotificationListener<ScrollNotification>(
                onNotification: _onScroll,
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 320),
                  switchInCurve: Ease.spring,
                  switchOutCurve: Curves.easeOut,
                  transitionBuilder: (child, anim) => FadeTransition(
                    opacity: anim,
                    child: SlideTransition(position: Tween(begin: const Offset(0, 0.012), end: Offset.zero).animate(anim), child: child),
                  ),
                  layoutBuilder: (current, previous) => Stack(fit: StackFit.expand, children: [...previous, if (current != null) current]),
                  child: KeyedSubtree(key: ValueKey(_tab), child: _page(_tab)),
                ),
              ),

              // Effet de bord : le contenu se fond sous les barres.
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: pad.top + 18,
                child: const IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xE6000000), Color(0x00000000)])),
                  ),
                ),
              ),
              Positioned(
                bottom: 0,
                left: 0,
                right: 0,
                height: pad.bottom + 110,
                child: const IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xD9000000), Color(0xD9000000), Color(0x00000000)], stops: [0, 0.25, 1]),
                    ),
                  ),
                ),
              ),

              if (viewed != null)
                Positioned(
                  top: pad.top + 8,
                  left: 12,
                  right: 12,
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 696),
                      child: GlassDrop(
                        alignment: Alignment.topCenter,
                        child: Glass(
                          radius: 26,
                          padding: const EdgeInsets.fromLTRB(18, 8, 8, 8),
                          child: Row(children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(tr('Suivi de {name}', {'name': viewed.displayName}), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                                Text(viewed.permission.name == 'readWrite' ? tr('Consultation et saisie') : tr('Consultation seule'), style: const TextStyle(fontSize: 12, color: C.text2)),
                              ]),
                            ),
                            const SizedBox(width: 12),
                            Pressable(
                              scale: 0.94,
                              onTap: () {
                                store.viewProfile(null);
                                _select(0);
                              },
                              child: Container(
                                height: 44,
                                padding: const EdgeInsets.symmetric(horizontal: 16),
                                alignment: Alignment.center,
                                decoration: BoxDecoration(color: C.accent, borderRadius: BorderRadius.circular(22)),
                                child: Text(tr('Mon suivi'), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: Colors.white)),
                              ),
                            ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),

              Positioned(
                left: 12,
                right: 12,
                bottom: pad.bottom + 10,
                child: Center(
                  child: GlassDrop(
                    child: _TabBar(index: _tab, compact: _compact, badge: store.pendingShareRequests, onSelect: _select),
                  ),
                ),
              ),

              if (ring != null)
                Positioned.fill(
                  child: ring.steps != null
                      ? StepsAward(key: ValueKey('ring${ring.id}'), show: ring, onClose: store.rings.dismiss)
                      : RingBurst(key: ValueKey('ring${ring.id}'), show: ring, onClose: store.rings.dismiss),
                )
              else if (cel != null)
                Positioned.fill(
                  child: _Fade(
                    key: ValueKey('cel${cel.badge.id}${cel.badge.count}${cel.replay}'),
                    child: Celebration(item: cel, remaining: store.achievements.celebrations.length - 1, onNext: store.achievements.dismissCelebration),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

class _Fade extends StatelessWidget {
  const _Fade({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1),
        duration: const Duration(milliseconds: 350),
        curve: Ease.out,
        builder: (_, v, child) => Opacity(opacity: v, child: child),
        child: child,
      );
}

/// Barre d'onglets flottante en Liquid Glass : la goutte de verre glisse sous l'onglet actif avec de
/// vrais ressorts. Le bord qui avance part vite, l'autre suit : la goutte s'étire pendant le trajet
/// puis se rétracte, comme un liquide.
class _TabBar extends StatefulWidget {
  const _TabBar({required this.index, required this.compact, required this.badge, required this.onSelect});

  final int index;
  final bool compact;
  final int badge;
  final ValueChanged<int> onSelect;

  @override
  State<_TabBar> createState() => _TabBarState();
}

class _TabBarState extends State<_TabBar> with TickerProviderStateMixin {
  late final AnimationController _left = AnimationController.unbounded(vsync: this, value: widget.index.toDouble());
  late final AnimationController _right = AnimationController.unbounded(vsync: this, value: widget.index + 1.0);
  late final AnimationController _jelly = AnimationController(vsync: this, duration: const Duration(milliseconds: 600));
  Offset? _light;

  static const _lead = SpringDescription(mass: 1, stiffness: 520, damping: 25);
  static const _follow = SpringDescription(mass: 1, stiffness: 190, damping: 18);

  @override
  void didUpdateWidget(_TabBar old) {
    super.didUpdateWidget(old);
    if (old.index == widget.index) return;
    final right = widget.index > old.index;
    final leader = right ? _right : _left;
    final follower = right ? _left : _right;
    final to = widget.index.toDouble();
    leader.animateWith(SpringSimulation(_lead, leader.value, right ? to + 1 : to, leader.velocity));
    Future.delayed(const Duration(milliseconds: 50), () {
      if (mounted) follower.animateWith(SpringSimulation(_follow, follower.value, right ? to : to + 1, follower.velocity));
    });
    _jelly.forward(from: 0);
  }

  @override
  void dispose() {
    _left.dispose();
    _right.dispose();
    _jelly.dispose();
    super.dispose();
  }

  static final _jellyY = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 0.84).chain(CurveTween(curve: Curves.easeOut)), weight: 30),
    TweenSequenceItem(tween: Tween(begin: 0.84, end: 1.05).chain(CurveTween(curve: Curves.easeInOut)), weight: 30),
    TweenSequenceItem(tween: Tween(begin: 1.05, end: 1.0).chain(CurveTween(curve: Curves.easeOut)), weight: 40),
  ]);

  @override
  Widget build(BuildContext context) {
    final avail = MediaQuery.sizeOf(context).width - 24;
    final width = math.min(avail, widget.compact ? 360.0 : 520.0);
    final height = widget.compact ? 52.0 : 64.0;
    final radius = widget.compact ? 26.0 : 32.0;

    return AnimatedContainer(
      duration: const Duration(milliseconds: 500),
      curve: Ease.spring,
      width: width,
      height: height,
      child: Listener(
        onPointerDown: (e) => setState(() => _light = e.localPosition),
        onPointerMove: (e) => setState(() => _light = e.localPosition),
        onPointerUp: (_) => setState(() => _light = null),
        onPointerCancel: (_) => setState(() => _light = null),
        child: Glass(
          radius: radius,
          child: Stack(
            children: [
              // Reflet spéculaire qui suit le doigt.
              Positioned.fill(
                child: IgnorePointer(
                  child: AnimatedOpacity(
                    opacity: _light == null ? 0 : 1,
                    duration: const Duration(milliseconds: 400),
                    child: CustomPaint(painter: _SpotPainter(_light ?? Offset.zero)),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(6),
                child: LayoutBuilder(builder: (context, box) {
                  final cell = box.maxWidth / _tabs.length;
                  return Stack(
                    children: [
                      AnimatedBuilder(
                        animation: Listenable.merge([_left, _right, _jelly]),
                        builder: (_, __) {
                          final l = _left.value * cell;
                          final r = _right.value * cell;
                          return Positioned(
                            left: l,
                            width: math.max(8, r - l),
                            top: 0,
                            bottom: 0,
                            child: Transform.scale(
                              scaleY: _jelly.isAnimating ? _jellyY.transform(_jelly.value) : 1,
                              child: const _Lens(),
                            ),
                          );
                        },
                      ),
                      Row(children: [
                        for (var i = 0; i < _tabs.length; i++)
                          Expanded(
                            child: _TabItem(
                              tab: _tabs[i],
                              active: i == widget.index,
                              compact: widget.compact,
                              badge: i == _tabs.length - 1 ? widget.badge : 0,
                              onTap: () => widget.onSelect(i),
                            ),
                          ),
                      ]),
                    ],
                  );
                }),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Lens extends StatelessWidget {
  const _Lens();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        color: const Color(0x14FFFFFF),
        gradient: const RadialGradient(center: Alignment(0, -1), radius: 1.1, colors: [Color(0x33FFFFFF), Color(0x00FFFFFF)], stops: [0, 0.6]),
        border: const Border(top: BorderSide(color: Color(0x59FFFFFF), width: 1)),
        boxShadow: const [BoxShadow(color: Color(0x59000000), blurRadius: 14, offset: Offset(0, 4))],
      ),
    );
  }
}

class _SpotPainter extends CustomPainter {
  _SpotPainter(this.at);
  final Offset at;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(
      Offset.zero & size,
      Paint()..shader = RadialGradient(colors: const [Color(0x29FFFFFF), Color(0x00FFFFFF)], stops: const [0, 0.7]).createShader(Rect.fromCircle(center: at, radius: 120)),
    );
  }

  @override
  bool shouldRepaint(_SpotPainter old) => old.at != at;
}

class _TabItem extends StatefulWidget {
  const _TabItem({required this.tab, required this.active, required this.compact, required this.badge, required this.onTap});

  final _Tab tab;
  final bool active, compact;
  final int badge;
  final VoidCallback onTap;

  @override
  State<_TabItem> createState() => _TabItemState();
}

class _TabItemState extends State<_TabItem> with SingleTickerProviderStateMixin {
  late final AnimationController _pop = AnimationController(vsync: this, duration: const Duration(milliseconds: 550));
  bool _down = false;

  static final _scale = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 1.16).chain(CurveTween(curve: Curves.easeOut)), weight: 40),
    TweenSequenceItem(tween: Tween(begin: 1.16, end: 1.0).chain(CurveTween(curve: Ease.spring)), weight: 60),
  ]);

  @override
  void didUpdateWidget(_TabItem old) {
    super.didUpdateWidget(old);
    if (!old.active && widget.active) _pop.forward(from: 0);
  }

  @override
  void dispose() {
    _pop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.active ? C.calories : const Color(0x9EEBEBF5);
    return Semantics(
      button: true,
      selected: widget.active,
      label: tr(widget.tab.label) + (widget.badge > 0 ? ', ${tr('{n} demande(s) de partage', {'n': widget.badge})}' : ''),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _down = true),
        onTapUp: (_) => setState(() => _down = false),
        onTapCancel: () => setState(() => _down = false),
        onTap: widget.onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            AnimatedScale(
              scale: _down ? 0.82 : 1,
              duration: Duration(milliseconds: _down ? 100 : 450),
              curve: _down ? Curves.easeOut : Ease.spring,
              child: AnimatedBuilder(
                animation: _pop,
                builder: (_, child) => Transform.scale(scale: _pop.isAnimating ? _scale.transform(_pop.value) : 1, child: child),
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    TweenAnimationBuilder<Color?>(
                      tween: ColorTween(end: color),
                      duration: const Duration(milliseconds: 300),
                      builder: (_, c, __) => Svg(widget.tab.svg, size: 26, color: c ?? color, viewBox: 28),
                    ),
                    if (widget.badge > 0)
                      Positioned(
                        top: -4,
                        right: -10,
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 18),
                          height: 18,
                          padding: const EdgeInsets.symmetric(horizontal: 5),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(color: C.bad, borderRadius: BorderRadius.circular(9)),
                          child: Text('${widget.badge}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white, height: 1)),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 400),
              curve: Ease.spring,
              child: AnimatedOpacity(
                opacity: widget.compact ? 0 : 1,
                duration: const Duration(milliseconds: 250),
                child: SizedBox(
                  height: widget.compact ? 0 : 14,
                  child: AnimatedDefaultTextStyle(
                    duration: const Duration(milliseconds: 300),
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: color, height: 1.4),
                    child: Text(tr(widget.tab.label), maxLines: 1, overflow: TextOverflow.clip),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
