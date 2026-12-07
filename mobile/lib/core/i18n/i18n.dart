import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'en.dart';

/// Traduction de l'interface, comme sur le web : le texte source est le français et sert de clé,
/// l'anglais vient du dictionnaire [en] (texte français renvoyé tel quel s'il manque une traduction).
/// Changer de langue reconstruit toute l'app (voir main.dart).

const _storageKey = 'ct.lang';

class LanguageOption {
  const LanguageOption(this.value, this.code, this.label, this.name);

  /// « fr » ou « en ».
  final String value;
  final String code;

  /// Nom dans sa propre langue.
  final String label;

  /// Nom en français, traduit pour la langue courante.
  final String name;
}

const languages = [
  LanguageOption('fr', 'FR', 'Français', 'Français'),
  LanguageOption('en', 'EN', 'English', 'Anglais'),
];

bool isLang(String? value) => value == 'fr' || value == 'en';

class I18n extends ChangeNotifier {
  I18n._();

  static final I18n instance = I18n._();

  String _lang = 'fr';
  String get lang => _lang;
  bool get isEnglish => _lang == 'en';

  /// Locale intl des dates et des nombres.
  String get locale => isEnglish ? 'en_US' : 'fr_FR';
  Locale get flutterLocale => isEnglish ? const Locale('en', 'US') : const Locale('fr', 'FR');

  /// Langue enregistrée, sinon celle du téléphone.
  Future<void> load() async {
    String? stored;
    try {
      stored = (await SharedPreferences.getInstance()).getString(_storageKey);
    } catch (_) {}
    _lang = isLang(stored) ? stored! : (PlatformDispatcher.instance.locale.languageCode == 'fr' ? 'fr' : 'en');
  }

  Future<void> set(String value) async {
    if (!isLang(value) || value == _lang) return;
    _lang = value;
    notifyListeners();
    try {
      await (await SharedPreferences.getInstance()).setString(_storageKey, value);
    } catch (_) {}
  }
}

final _missing = <String>{};

/// Traduit un texte français ; {nom} est remplacé par params['nom'].
String tr(String fr, [Map<String, Object?>? params]) {
  var text = fr;
  if (I18n.instance.isEnglish) {
    final t = en[fr];
    if (t != null) {
      text = t;
    } else if (kDebugMode && _missing.add(fr)) {
      debugPrint('[i18n] traduction manquante : $fr');
    }
  }
  if (params == null) return text;
  return text.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) {
    final v = params[m[1]];
    return v == null ? m[0]! : '$v';
  });
}

/// Reconstruit tous les widgets sous [context] : les textes passés par tr() suivent la nouvelle langue.
void rebuildAll(BuildContext context) {
  void mark(Element e) {
    e.markNeedsBuild();
    e.visitChildren(mark);
  }

  (context as Element).visitChildren(mark);
}
