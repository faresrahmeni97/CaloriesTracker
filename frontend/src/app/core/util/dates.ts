/** Dates "métier" en yyyy-MM-dd, toujours dans le fuseau local de l'utilisateur. */

export function toIso(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): string {
  return toIso(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

export function addMonths(iso: string, months: number): string {
  const d = fromIso(iso);
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return toIso(target);
}

/** Lundi de la semaine contenant la date. */
export function startOfWeek(iso: string): string {
  const d = fromIso(iso);
  const shift = (d.getDay() + 6) % 7;
  return addDays(iso, -shift);
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', opts);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const formatLongDay = (iso: string) =>
  capitalize(fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(fromIso(iso)));
export const formatShortDay = (iso: string) => fmt({ day: 'numeric', month: 'short' }).format(fromIso(iso));
export const formatDayFull = (iso: string) =>
  fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(fromIso(iso));
export const formatWeekdayLetter = (iso: string) =>
  fmt({ weekday: 'narrow' }).format(fromIso(iso)).toUpperCase();
export const formatMonth = (iso: string) => capitalize(fmt({ month: 'long', year: 'numeric' }).format(fromIso(iso)));
export const formatMonthShort = (iso: string) => capitalize(fmt({ month: 'short' }).format(fromIso(iso)).replace('.', ''));
export const formatMonthLetter = (iso: string) => fmt({ month: 'narrow' }).format(fromIso(iso)).toUpperCase();

const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const n0 = (v: number | null | undefined) => (v == null ? '–' : nf0.format(v));
export const n1 = (v: number | null | undefined) => (v == null ? '–' : nf1.format(v));
export const signed1 = (v: number | null | undefined) =>
  v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf1.format(Math.abs(v))}`;
