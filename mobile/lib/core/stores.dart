import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../shared/badge_art.dart';
import '../shared/ring_variants.dart';
import 'api/api_client.dart';
import 'api/models.dart';
import 'api/tracking_api.dart';
import 'auth/auth_service.dart';
import 'i18n/i18n.dart';
import 'util/dates.dart';

/// Suivi affiché par l'application : le sien (null) ou celui d'un autre utilisateur
/// qui a accepté le partage. TrackingApi y ajoute ownerId ; le serveur revérifie l'accès.
class ViewedProfile {
  const ViewedProfile({required this.ownerId, required this.displayName, required this.permission});
  final String ownerId, displayName;
  final SharePermission permission;
}

/// Une animation à jouer : objectifs du jour (classique) ou défi relevé (rare).
class RingShow {
  RingShow({
    this.id = 0,
    this.eyebrow,
    required this.title,
    required this.subtitle,
    this.chipLabel,
    this.chipColors,
    this.chipDark = false,
    required this.fx,
    required this.tier,
    required this.replay,
    this.steps,
    this.image,
    this.medal,
  });

  final int id;
  final String? eyebrow;
  final String title, subtitle;
  final String? chipLabel;
  final List<Color>? chipColors;
  final bool chipDark;
  final VfxSpec fx;

  /// 0 = objectifs du jour, 1 à 4 = rareté du défi. Les plus simples passent en premier.
  final int tier;
  final bool replay;

  /// Objectif de pas : l'animation de l'anneau bleu ciel et sa médaille, à la place des anneaux classiques.
  final ({double value, double goal})? steps;

  /// Illustration qui saute à l'écran au choc (trophées personnels), chemin d'asset.
  final String? image;

  /// Médaille qui arrive en tournoyant, et la lueur de son halo (trophées de poids).
  final ({BadgeArt art, Color halo})? medal;

  RingShow withId(int id, {VfxSpec? fx}) => RingShow(
        id: id,
        eyebrow: eyebrow,
        title: title,
        subtitle: subtitle,
        chipLabel: chipLabel,
        chipColors: chipColors,
        chipDark: chipDark,
        fx: fx ?? this.fx,
        tier: tier,
        replay: replay,
        steps: steps,
        image: image,
        medal: medal,
      );
}

/// Trophée à célébrer ; replay = rejoué depuis sa fiche.
class Celebrated {
  Celebrated(this.badge, {this.replay = false});
  final Achievement badge;
  final bool replay;
}

const _title = {
  GoalKey.kcal: 'Plafond respecté',
  GoalKey.prot: 'Protéines atteintes',
  GoalKey.fib: 'Fibres atteintes',
  GoalKey.burn: 'Objectif actif atteint',
  GoalKey.steps: 'Objectif de pas atteint',
};

const _subtitle = {
  GoalKey.kcal: 'Vous restez sous votre plafond de calories.',
  GoalKey.prot: 'Votre minimum de protéines est atteint.',
  GoalKey.fib: 'Votre minimum de fibres est atteint.',
  GoalKey.burn: 'Vos calories actives du jour sont brûlées.',
  GoalKey.steps: 'Votre objectif de pas est atteint.',
};

/// État partagé entre les écrans : suivi consulté, objectifs, éditeur de journée,
/// et un compteur de révision que les pages écoutent pour se recharger.
class TrackingStore extends ChangeNotifier {
  TrackingStore(this._client, this._auth) {
    api = TrackingApi(_client, () => _viewed?.ownerId);
    rings = RingsStore(this, _auth);
    achievements = AchievementsStore(this, _auth, rings);
  }

  final ApiClient _client;
  final AuthService _auth;
  late final TrackingApi api;
  late final RingsStore rings;
  late final AchievementsStore achievements;

  ViewedProfile? _viewed;
  Goals? goals;
  String selectedDate = todayIso();
  int revision = 0;

  /// Demandes d'accès à mon suivi en attente de réponse (badge de l'onglet Profil).
  int pendingShareRequests = 0;

  /// Suivis des autres que j'ai le droit de consulter (partages acceptés) : comptes du sélecteur de l'avatar.
  List<Share> sharedWithMe = const [];

  /// Un écran demande à changer d'onglet (0 Résumé … 5 Profil) ; la coquille l'exécute.
  final tabRequest = ValueNotifier<int?>(null);

  /// Vitrine des animations ouverte dans l'onglet Profil (le retour Android la referme).
  final showcase = ValueNotifier<bool>(false);

  void goToTab(int i) => tabRequest.value = i;

  ViewedProfile? get viewed => _viewed;
  bool get isOther => _viewed != null;
  bool get canWrite => _viewed == null || _viewed!.permission == SharePermission.readWrite;
  bool get hasGoals => goals != null;

  Future<Goals?> loadGoals({bool force = false}) async {
    if (goals != null && !force) return goals;
    final owner = _viewed?.ownerId;
    final g = await api.getGoals();
    // Ignore une réponse arrivée après un changement de suivi.
    if (_viewed?.ownerId == owner) {
      goals = g;
      notifyListeners();
    }
    return g;
  }

  Future<Goals> saveGoals(Map<String, dynamic> body) async {
    final g = await api.saveGoals(body);
    if (!isOther) goals = g;
    bump();
    return g;
  }

  /// Bascule sur le suivi d'un autre utilisateur, ou revient au sien (null).
  void viewProfile(ViewedProfile? profile) {
    _viewed = profile;
    goals = null;
    selectedDate = todayIso();
    loadGoals(force: true).catchError((_) => null);
    bump();
  }

  void selectDate(String date) {
    selectedDate = date;
    notifyListeners();
  }

  void bump() {
    revision++;
    notifyListeners();
  }

  void reset() {
    _viewed = null;
    goals = null;
    selectedDate = todayIso();
    pendingShareRequests = 0;
    sharedWithMe = const [];
    achievements.reset();
    rings.reset();
    notifyListeners();
  }

  /// Met à jour le compteur de demandes et la liste des suivis consultables après une lecture des partages.
  void setShares(SharesOverview o) {
    pendingShareRequests = o.incoming.where((s) => s.pending).length;
    sharedWithMe = o.outgoing.where((s) => !s.pending).toList()
      ..sort((a, b) => a.owner.displayName.compareTo(b.owner.displayName));
    notifyListeners();
  }
}

/// Animations des anneaux. Les objectifs du jour atteints depuis la dernière visite (aujourd'hui ou hier,
/// pour une journée saisie le lendemain matin) ont l'animation classique, chacun dans sa couleur.
/// L'objectif de pas a la sienne, façon anneau Bouger de l'app Forme : anneau bleu ciel et médaille.
/// Les défis difficiles ont chacun leur animation rare ; ils arrivent par AchievementsStore.
class RingsStore extends ChangeNotifier {
  RingsStore(this._tracking, this._auth);

  final TrackingStore _tracking;
  final AuthService _auth;
  int _nextId = 1;

  List<RingShow> queue = [];

  /// Après un chargement : met en file les objectifs du jour atteints depuis la dernière visite.
  Future<void> check(List<DailyEntry> entries, Goals? goals) async {
    final userId = _auth.user?.id;
    if (userId == null || goals == null || _tracking.isOther) return;

    final today = todayIso();
    final yesterday = addDays(today, -1);
    final key = 'ct.rings.$userId';
    final prefs = await SharedPreferences.getInstance();
    final seen = _readSeen(prefs.getString(key));
    var changed = false;

    for (final e in entries) {
      if (e.date.compareTo(yesterday) < 0 || e.date.compareTo(today) > 0) continue;
      final closed = closedGoals(e, goals);
      final before = {...(seen[e.date] ?? <String>[])};
      final fresh = closed.where((k) => !before.contains(k.name)).toList();
      if (fresh.isEmpty) continue;

      seen[e.date] = {...before, ...closed.map((k) => k.name)}.toList();
      changed = true;
      final others = fresh.where((k) => k != GoalKey.steps).toList();
      // Les cinq d'un coup : c'est le défi « Journée complète », fêté en or par les trophées.
      if (others.isNotEmpty && closed.length < goalOrder.length) _push(_classic(others, false));
      if (fresh.contains(GoalKey.steps)) _push(_stepsAward(e, goals, false));
    }

    if (!changed) return;
    // On ne garde qu'une semaine d'historique.
    final limit = addDays(today, -7);
    seen.removeWhere((d, _) => d.compareTo(limit) < 0);
    await prefs.setString(key, jsonEncode(seen));
  }

  /// Rejoue l'animation des objectifs atteints de la journée affichée.
  void replay(DailyEntry entry, Goals goals) {
    final closed = closedGoals(entry, goals);
    final others = closed.where((k) => k != GoalKey.steps).toList();
    if (others.isNotEmpty) _push(_classic(others, true));
    if (closed.contains(GoalKey.steps)) _push(_stepsAward(entry, goals, true));
  }

  /// Vitrine : joue l'animation des objectifs donnés, comme un « Revoir ».
  void preview(List<GoalKey> keys) {
    if (keys.isNotEmpty) _push(_classic(keys, true));
  }

  /// Vitrine : joue la récompense de l'objectif de pas.
  void previewSteps(double steps, double goal) => _push(_stepsShow(steps, goal, true));

  /// Un trophée vient d'être gagné : s'il s'agit d'un défi, il a son animation rare. Renvoie false sinon.
  bool celebrate(Achievement badge, {bool replay = false}) {
    final fx = challengeFx[badge.id];
    if (fx == null) return false;
    final text = _fireworksText(badge);
    final id = _push(RingShow(
      eyebrow: replay ? tr('Revoir') : (badge.count > 1 ? '${tr('Défi relevé')} · ×${badge.count}' : tr('Défi relevé')),
      title: badge.title,
      subtitle: badge.description,
      chipLabel: '${tr(fx.rarity)} · ${tr(fx.name)}',
      chipColors: fx.chip,
      chipDark: fx.dark,
      fx: challengeSpec(fx, text),
      tier: fx.tier,
      replay: replay,
      image: fx.image,
      medal: fx.medal ? (art: artOf(badge), halo: fx.stops.first.glow) : null,
    ));
    // Objectif de poids fêté avant que les objectifs soient chargés (Trophées, Vitrine) : on les charge, et la
    // scène repart avec le poids atteint, pendant sa pose d'ouverture.
    if (badge.id == 'weight-target' && text == null) {
      _tracking.loadGoals().then((_) {
        final later = _fireworksText(badge);
        if (later == null) return;
        queue = [for (final s in queue) s.id == id ? s.withId(id, fx: challengeSpec(fx, later)) : s];
        notifyListeners();
      }).catchError((_) {});
    }
    return true;
  }

  /// Ce qu'écrit le feu d'artifice d'un trophée de poids : les kilos perdus, ou le poids atteint pour l'objectif.
  String? _fireworksText(Achievement badge) {
    if (badge.id == 'weight-target') {
      final target = _tracking.goals?.targetWeightKg;
      return target == null ? null : '${n1(target)} kg';
    }
    final kg = RegExp(r'^weight-(\d+)$').firstMatch(badge.id)?.group(1);
    return kg == null ? null : '−$kg';
  }

  void dismiss() {
    if (queue.isEmpty) return;
    queue = queue.sublist(1);
    notifyListeners();
  }

  void reset() {
    queue = [];
    notifyListeners();
  }

  RingShow _classic(List<GoalKey> keys, bool replay) {
    final labels = keys.map((k) => tr(goalLabel[k]!).toLowerCase()).toList();
    final list = labels.length > 1 ? '${labels.sublist(0, labels.length - 1).join(', ')} ${tr('et')} ${labels.last}' : labels.first;
    return RingShow(
      eyebrow: replay ? tr('Revoir') : null,
      title: keys.length == 1 ? tr(_title[keys.first]!) : tr('{n} objectifs atteints', {'n': keys.length}),
      subtitle: keys.length == 1 ? tr(_subtitle[keys.first]!) : '${list[0].toUpperCase()}${list.substring(1)}.',
      fx: VfxSpec(VfxStyle.silk, keys.map((k) => classic[k]!).toList()),
      tier: 0,
      replay: replay,
    );
  }

  RingShow _stepsAward(DailyEntry entry, Goals goals, bool replay) => _stepsShow((entry.steps ?? 0).toDouble(), goals.stepsGoal, replay);

  RingShow _stepsShow(double value, double goal, bool replay) => RingShow(
        title: tr(_title[GoalKey.steps]!),
        subtitle: tr(_subtitle[GoalKey.steps]!),
        fx: VfxSpec(VfxStyle.sparkler, [classic[GoalKey.steps]!]),
        tier: 0,
        replay: replay,
        steps: (value: value, goal: goal),
      );

  /// La file garde l'animation en cours en tête ; derrière, les objectifs du jour passent avant les défis.
  int _push(RingShow show) {
    final item = show.withId(_nextId++);
    if (queue.isEmpty) {
      queue = [item];
    } else {
      final rest = [...queue.sublist(1), item]..sort((a, b) => a.tier.compareTo(b.tier));
      queue = [queue.first, ...rest];
    }
    notifyListeners();
    return item.id;
  }

  Map<String, List<String>> _readSeen(String? raw) {
    try {
      final j = jsonDecode(raw ?? '{}') as Map<String, dynamic>;
      return j.map((k, v) => MapEntry(k, (v as List).cast<String>()));
    } catch (_) {
      return {};
    }
  }
}

/// Trophées et records du suivi affiché. Sur son propre suivi, repère les trophées gagnés
/// depuis la dernière visite et les met en file pour la célébration.
class AchievementsStore extends ChangeNotifier {
  AchievementsStore(this._tracking, this._auth, this._rings) {
    // Titres et descriptions viennent de l'API dans la langue demandée : on recharge au changement de langue.
    I18n.instance.addListener(() {
      if (data != null) load();
    });
  }

  final TrackingStore _tracking;
  final AuthService _auth;
  final RingsStore _rings;

  Achievements? data;

  /// Trophées à célébrer, un par un.
  List<Celebrated> celebrations = [];

  Future<void> load() async {
    final owner = _tracking.viewed?.ownerId;
    try {
      final a = await _tracking.api.getAchievements(todayIso());
      // Réponse arrivée après un changement de suivi : on l'ignore.
      if (_tracking.viewed?.ownerId != owner) return;
      data = a;
      notifyListeners();
      if (owner == null) await _queueNewlyEarned(a);
    } on ApiException {
      // Silencieux : les trophées ne bloquent jamais l'écran.
    }
  }

  /// Rejoue la célébration d'un trophée gagné : animation rare des défis, mise en scène de sa famille sinon.
  void replay(Achievement badge) {
    if (!_rings.celebrate(badge, replay: true)) {
      celebrations = [...celebrations, Celebrated(badge, replay: true)];
      notifyListeners();
    }
  }

  void dismissCelebration() {
    if (celebrations.isEmpty) return;
    celebrations = celebrations.sublist(1);
    notifyListeners();
  }

  void reset() {
    data = null;
    celebrations = [];
    notifyListeners();
  }

  /// Compare aux trophées déjà vus. Un trophée regagné (count qui augmente) est célébré aussi.
  Future<void> _queueNewlyEarned(Achievements a) async {
    final userId = _auth.user?.id;
    if (userId == null) return;

    final key = 'ct.badges.$userId';
    final prefs = await SharedPreferences.getInstance();
    final earned = a.badges.where((b) => b.earned).toList();
    String sig(Achievement b) => '${b.id}:${b.count}';
    final stored = prefs.getStringList(key);
    await prefs.setStringList(key, earned.map(sig).toList());

    // Première visite : on mémorise l'existant sans tout célébrer d'un coup.
    if (stored == null) return;
    final seen = stored.toSet();
    var news = earned.where((b) => !seen.contains(sig(b))).toList();
    // Une Semaine étoilée compte aussi comme Semaine en marche : seule la plus rare est fêtée.
    if (news.any((b) => b.id == 'week-steps-10k')) news = news.where((b) => b.id != 'week-steps').toList();
    // Plusieurs paliers de poids d'un coup (première pesée après une pause) : seul le plus haut est fêté.
    final weights = news.where((b) => weightTiers.contains(b.id)).toList();
    if (weights.length > 1) {
      final top = weights.reduce((a, b) => weightTiers.indexOf(b.id) > weightTiers.indexOf(a.id) ? b : a);
      news = news.where((b) => !weightTiers.contains(b.id) || b == top).toList();
    }
    // Les défis ont leur animation d'anneaux rare ; les autres trophées, la médaille.
    final fresh = news.where((b) => !_rings.celebrate(b)).toList();
    if (fresh.isEmpty) return;
    celebrations = [
      ...celebrations,
      ...fresh.where((f) => !celebrations.any((x) => x.badge.id == f.id)).map(Celebrated.new),
    ];
    notifyListeners();
  }
}
