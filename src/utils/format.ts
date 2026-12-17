import { CATS, CURRENCIES, I18N, LANGS } from '../data/i18n';
import type { CurrencyMeta, LanguageCode, LanguageMeta, Transaction, TransactionType } from '../types/finance';

export function getLangMeta(lang: LanguageCode): LanguageMeta {
  return LANGS.find((l) => l.code === lang) || LANGS[0];
}

export function getCurMeta(lang: LanguageCode, overrideCurrency: string | null): CurrencyMeta {
  if (overrideCurrency) {
    return CURRENCIES.find((c) => c.code === overrideCurrency) || CURRENCIES[0];
  }
  const lm = getLangMeta(lang);
  return CURRENCIES.find((c) => c.code === lm.cur) || CURRENCIES[0];
}

export function formatMoney(
  minor: number,
  lang: LanguageCode,
  overrideCurrency: string | null,
  withSymbol = true
): string {
  const cm = getCurMeta(lang, overrideCurrency);
  const n = minor / Math.pow(10, cm.dec);
  try {
    const nf = new Intl.NumberFormat(cm.locale, {
      minimumFractionDigits: cm.dec,
      maximumFractionDigits: cm.dec,
    });
    return withSymbol ? `${cm.sym} ${nf.format(n)}` : nf.format(n);
  } catch {
    const s = n.toFixed(cm.dec);
    return withSymbol ? `${cm.sym} ${s}` : s;
  }
}

export function parseAmountInput(
  raw: string,
  lang: LanguageCode,
  overrideCurrency: string | null
): { ok: true; minor: number } | { ok: false; msg: string } {
  const dict = I18N[lang] || I18N.en;
  if (!raw) return { ok: false, msg: dict.errAmt };
  let s = String(raw).trim().replace(/\s/g, '');
  const cm = getCurMeta(lang, overrideCurrency);
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (cm.dec === 0) {
    s = s.replace(/[.,]/g, '');
  } else {
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, msg: dict.errAmt2 };
  const f = parseFloat(s);
  if (!Number.isFinite(f) || f <= 0) return { ok: false, msg: dict.errAmt };
  const minor = Math.round(f * Math.pow(10, cm.dec));
  if (minor <= 0) return { ok: false, msg: dict.errAmt };
  if (minor > 9e13) return { ok: false, msg: dict.errBig };
  return { ok: true, minor };
}

export function amountToInputValue(
  minor: number,
  lang: LanguageCode,
  overrideCurrency: string | null
): string {
  if (minor <= 0) return '';
  const dec = getCurMeta(lang, overrideCurrency).dec;
  const v = minor / Math.pow(10, dec);
  return dec === 0 ? String(Math.round(v)) : String(v);
}

export function formatDateShort(ts: number, lang: LanguageCode): string {
  const d = new Date(ts);
  const loc = getLangMeta(lang).locale;
  try {
    return new Intl.DateTimeFormat(loc, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatDateLong(ts: number, lang: LanguageCode): string {
  const d = new Date(ts);
  const loc = getLangMeta(lang).locale;
  try {
    return new Intl.DateTimeFormat(loc, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatMonthLabel(year: number, monthIndex: number, lang: LanguageCode): string {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  const loc = getLangMeta(lang).locale;
  try {
    return new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  } catch {
    return `${year}-${monthIndex + 1}`;
  }
}

export function formatShortMonth(year: number, monthIndex: number, lang: LanguageCode): string {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  const loc = getLangMeta(lang).locale;
  try {
    return new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(d);
  } catch {
    return String(monthIndex + 1);
  }
}

export function todayUTCMidday(): number {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
}

export function toDateInputStr(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateInputStr(val: string): number | null {
  if (!val) return null;
  const parts = val.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (d.getFullYear() !== parts[0] || d.getMonth() !== parts[1] - 1 || d.getDate() !== parts[2]) {
    return null;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

export function getCategoryLabel(
  type: TransactionType,
  catKey: string,
  lang: LanguageCode
): string {
  const map = CATS[type] || CATS.expense;
  const found = (map[lang] || map.id).find((c) => c.k === catKey);
  if (found) return found.n;
  const enFound = map.en.find((c) => c.k === catKey);
  if (enFound) return enFound.n;
  const idFound = map.id.find((c) => c.k === catKey);
  return idFound ? idFound.n : catKey;
}

export function getCategoryList(type: TransactionType, lang: LanguageCode) {
  const map = CATS[type] || CATS.expense;
  return map[lang] || map.id;
}

export function buildCSV(
  rows: Transaction[],
  lang: LanguageCode,
  overrideCurrency: string | null
): string {
  const cm = getCurMeta(lang, overrideCurrency);
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const header = ['ID', 'Type', 'Date', 'Category', 'Amount', 'Currency', 'Note'];
  const lines = [header.join(',')];
  for (const t of rows) {
    const val = (t.amount / Math.pow(10, cm.dec)).toFixed(cm.dec);
    lines.push(
      [
        String(t.id),
        t.type,
        toDateInputStr(t.date),
        esc(getCategoryLabel(t.type, t.category, lang)),
        val,
        cm.code,
        esc(t.note || ''),
      ].join(',')
    );
  }
  return lines.join('\n');
}

export function triggerHaptic(enabled: boolean, duration = 10): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(duration);
    }
  } catch {
    // Ignore on platforms that block vibration
  }
}
