import React, { useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { CURRENCIES, LANGS, type I18nDict } from '../data/i18n';
import type { AppSettings, LanguageCode, ThemeMode, Transaction } from '../types/finance';
import { amountToInputValue, getCurMeta, parseAmountInput } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsSheetProps {
  open: boolean;
  dict: I18nDict;
  settings: AppSettings;
  transactions: Transaction[];
  notifMessage: string;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRequestNotif: () => void;
  onImportBackup: (txs: Transaction[]) => void;
  onNotifyToast: (msg: string) => void;
  onRequestResetAll: () => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  dict,
  settings,
  transactions,
  notifMessage,
  onClose,
  onUpdateSettings,
  onRequestNotif,
  onImportBackup,
  onNotifyToast,
  onRequestResetAll,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [budgetInput, setBudgetInput] = useState(() =>
    amountToInputValue(settings.monthlyBudget, settings.lang, settings.currency)
  );

  if (!open) return null;

  const curMeta = getCurMeta(settings.lang, settings.currency);

  const handleBudgetBlur = () => {
    const trimmed = budgetInput.trim();
    if (!trimmed || trimmed === '0') {
      onUpdateSettings({ monthlyBudget: 0 });
      setBudgetInput('');
      return;
    }
    const parsed = parseAmountInput(trimmed, settings.lang, settings.currency);
    if (parsed.ok) {
      onUpdateSettings({ monthlyBudget: parsed.minor });
    }
  };

  const handleExportJSON = () => {
    const payload = {
      app: 'Dompetku',
      version: 1,
      exportedAt: new Date().toISOString(),
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dompetku-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const list = Array.isArray(parsed) ? parsed : parsed.transactions;
        if (!Array.isArray(list)) throw new Error('Invalid');
        const valid = list.filter(
          (item): item is Transaction =>
            item &&
            typeof item.id === 'number' &&
            (item.type === 'income' || item.type === 'expense') &&
            typeof item.amount === 'number' &&
            typeof item.category === 'string' &&
            typeof item.date === 'number'
        );
        if (valid.length === 0 && list.length > 0) throw new Error('Invalid');
        onImportBackup(valid);
        onNotifyToast(dict.backupSuccess);
      } catch {
        onNotifyToast(dict.backupError);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 no-print flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[88vh] overflow-y-auto no-sb rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-white/10 shadow-2xl pb-safe">
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-5 pt-3 pb-3 border-b border-slate-200 dark:border-white/10">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{dict.set}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={dict.close}
              className="w-11 h-11 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 active:scale-95 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Install App */}
          <PWAInstallButton dict={dict} variant="full" />

          {/* Language */}
          <div>
            <label
              htmlFor="set-lang"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {dict.lang}
            </label>
            <select
              id="set-lang"
              value={settings.lang}
              onChange={(e) =>
                onUpdateSettings({ lang: e.target.value as LanguageCode, currency: null })
              }
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-medium text-sm"
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{dict.langHint}</p>
          </div>

          {/* Currency */}
          <div>
            <label
              htmlFor="set-curr"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {dict.curr}
            </label>
            <select
              id="set-curr"
              value={curMeta.code}
              onChange={(e) => onUpdateSettings({ currency: e.target.value })}
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-medium text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.sym}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{dict.currHint}</p>
            {settings.currency && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ currency: null })}
                className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {dict.currReset}
              </button>
            )}
          </div>

          {/* Theme */}
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {dict.theme}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['light', 'dark', 'auto'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`min-h-[44px] rounded-xl font-semibold text-sm transition ${
                    settings.theme === mode
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'
                  }`}
                >
                  {dict[mode]}
                </button>
              ))}
            </div>
          </div>

          {/* Monthly Budget */}
          <div>
            <label
              htmlFor="set-budget"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {dict.budgetLbl} ({curMeta.sym})
            </label>
            <input
              id="set-budget"
              inputMode="decimal"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              onBlur={handleBudgetBlur}
              placeholder="0"
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/15 font-mono-num font-semibold text-sm"
            />
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{dict.budgetHint}</p>
          </div>

          {/* Daily Reminder */}
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{dict.rem}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{dict.remSub}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.reminder.on}
                onClick={() => {
                  const nextOn = !settings.reminder.on;
                  onUpdateSettings({
                    reminder: { ...settings.reminder, on: nextOn },
                  });
                  if (nextOn) onRequestNotif();
                }}
                className={`w-14 h-8 rounded-full relative transition shrink-0 ${
                  settings.reminder.on ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                    settings.reminder.on ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="time"
                value={settings.reminder.time}
                onChange={(e) =>
                  onUpdateSettings({
                    reminder: { ...settings.reminder, time: e.target.value || '20:00' },
                  })
                }
                className="flex-1 h-11 px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-medium text-sm"
              />
              <button
                type="button"
                onClick={onRequestNotif}
                className="min-h-[44px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm active:scale-95 transition"
              >
                {dict.allow}
              </button>
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {notifMessage ||
                (settings.reminder.on
                  ? `${dict.remOn} ${settings.reminder.time}`
                  : dict.remOff)}
            </p>
          </div>

          {/* Haptics */}
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">
                {dict.hapticsLbl}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{dict.hapticsSub}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.haptics}
              onClick={() => onUpdateSettings({ haptics: !settings.haptics })}
              className={`w-14 h-8 rounded-full relative transition shrink-0 ${
                settings.haptics ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  settings.haptics ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Backup & Restore */}
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 space-y-3">
            <p className="font-semibold text-sm text-slate-900 dark:text-white">
              {dict.backupTitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportJSON}
                className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{dict.backupExport}</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{dict.backupImport}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Analytics Toggle */}
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">
                {dict.analyticsLbl}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{dict.analyticsSub}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.analytics}
              onClick={() =>
                onUpdateSettings({
                  analytics: !settings.analytics,
                  consent: !settings.analytics,
                })
              }
              className={`w-14 h-8 rounded-full relative transition shrink-0 ${
                settings.analytics ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  settings.analytics ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Danger Zone */}
          <button
            type="button"
            onClick={onRequestResetAll}
            className="w-full min-h-[48px] rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 font-bold text-sm active:scale-[0.98] transition"
          >
            {dict.reset}
          </button>
        </div>
      </div>
    </div>
  );
};
