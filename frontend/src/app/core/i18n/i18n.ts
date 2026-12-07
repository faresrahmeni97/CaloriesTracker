import { Pipe, PipeTransform, isDevMode, signal } from '@angular/core';
import { EN } from './en';

/**
 * Traduction de l'interface. Le texte source est le français : il sert de clé, et l'anglais
 * vient du dictionnaire EN (texte français renvoyé tel quel s'il manque une traduction).
 * La langue est un signal : templates et computed qui appellent tr() se mettent à jour seuls.
 */
export type Lang = 'fr' | 'en';
export type TrParams = Record<string, string | number | null | undefined>;

/** label = nom dans sa propre langue ; name = nom en français, à traduire pour la langue courante. */
export const LANGUAGES: { value: Lang; code: string; label: string; name: string }[] = [
  { value: 'fr', code: 'FR', label: 'Français', name: 'Français' },
  { value: 'en', code: 'EN', label: 'English', name: 'Anglais' },
];

const STORAGE_KEY = 'ct.lang';

function initialLang(): Lang {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'fr' || stored === 'en') return stored;
  return navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

const current = signal<Lang>(initialLang());
document.documentElement.lang = current();

export const lang = current.asReadonly();

export const isLang = (value: unknown): value is Lang => value === 'fr' || value === 'en';

export function setLang(value: Lang): void {
  localStorage.setItem(STORAGE_KEY, value);
  document.documentElement.lang = value;
  current.set(value);
}

/** Locale Intl de la langue courante (dates, nombres). */
export const locale = () => (current() === 'en' ? 'en-US' : 'fr-FR');

const missing = new Set<string>();

/** Traduit un texte français ; {nom} est remplacé par params.nom. */
export function tr(fr: string, params?: TrParams): string {
  let text = fr;
  if (current() === 'en') {
    const en = EN[fr];
    if (en !== undefined) text = en;
    else if (isDevMode() && !missing.has(fr)) {
      missing.add(fr);
      console.warn('[i18n] traduction manquante :', fr);
    }
  }
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] == null ? m : String(params[k]))) : text;
}

/** {{ 'Texte' | t }} ou {{ 'Bonjour {name}' | t: { name } }} — impur pour suivre le changement de langue. */
@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  transform(fr: string | null | undefined, params?: TrParams): string {
    return fr == null ? '' : tr(fr, params);
  }
}
