import 'package:flutter/cupertino.dart' show CupertinoSliverRefreshControl;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme.dart';

/// Hauteur réservée en bas pour la barre d'onglets flottante (64 px + 10 px de marge + zone sûre).
double tabbarHeight(BuildContext context) => 84 + MediaQuery.paddingOf(context).bottom;

/// `.page` : colonne de 720 px max, marges de 16, zone sûre en haut et sous la barre d'onglets.
/// Tirer vers le bas recharge, comme sur iOS.
class PageScroll extends StatelessWidget {
  const PageScroll({super.key, required this.children, this.onRefresh, this.topExtra = 0});

  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final double topExtra;

  @override
  Widget build(BuildContext context) {
    final pad = MediaQuery.paddingOf(context);
    return CustomScrollView(
      physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
      slivers: [
        if (onRefresh != null)
          CupertinoSliverRefreshControl(
            onRefresh: () async {
              HapticFeedback.mediumImpact();
              await onRefresh!();
            },
          ),
        SliverPadding(
          padding: EdgeInsets.fromLTRB(16, pad.top + 12 + topExtra, 16, tabbarHeight(context) + 32),
          sliver: SliverToBoxAdapter(
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 720),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// `.large-title` : 34 px, gras.
class LargeTitle extends StatelessWidget {
  const LargeTitle(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) =>
      Padding(padding: const EdgeInsets.fromLTRB(0, 8, 0, 4), child: Text(text, style: T.largeTitle));
}
