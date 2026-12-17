import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Heart, PlusCircle, Settings, WifiOff } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecordTab } from './components/RecordTab';
import { ReportsTab } from './components/ReportsTab';
import { SettingsSheet } from './components/SettingsSheet';
import { SupportTab } from './components/SupportTab';
import { I18N } from './data/i18n';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { ActiveTab, AppSettings, Transaction, TransactionType } from './types/finance';
import { formatDateShort, formatMoney, getCategoryLabel, getLangMeta, triggerHaptic } from './utils/format';
import { loadSettings, loadTransactions, saveSettings, saveTransactions } from './utils/storage';

interface PrintPayload {
  periodLabel: string;
  rows: Transaction[];
  totals: { inc: number; out: number; net: number };
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadTransactions());
  const [activeTab, setActiveTab] = useState<ActiveTab>(0);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [showSplash, setShowSplash] = useState(true);
  const [splashFading, setSplashFading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notifMsg, setNotifMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [printData, setPrintData] = useState<PrintPayload | null>(null);

  const isOnline = useOnlineStatus();
  const dict = useMemo(() => I18N[settings.lang] || I18N.en, [settings.lang]);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Register Service Worker for offline PWA support
  useEffect(() => {
    try {
      registerSW({ immediate: true });
    } catch {
      // Ignore in non-SW environments
    }
  }, []);

  // Splash screen reveal
  useEffect(() => {
    const t1 = window.setTimeout(() => setSplashFading(true), 750);
    const t2 = window.setTimeout(() => setShowSplash(false), 1150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  // Persist transactions
  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  // Persist settings & sync <html lang>, dark class, and theme-color meta
  useEffect(() => {
    saveSettings(settings);
    document.documentElement.lang = settings.lang;

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const applyDark = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'auto' && Boolean(mq?.matches));
      document.documentElement.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#0b1220' : '#059669');
      }
    };

    applyDark();
    if (settings.theme === 'auto' && mq?.addEventListener) {
      mq.addEventListener('change', applyDark);
      return () => mq.removeEventListener('change', applyDark);
    }
  }, [settings]);

  // Reminder interval while app is active + SW notification support
  useEffect(() => {
    if (!settings.reminder.on) return;
    let lastFiredMinute = '';

    const checkReminder = async () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayMinuteKey = `${now.toDateString()}-${hhmm}`;
      if (hhmm === settings.reminder.time && lastFiredMinute !== dayMinuteKey) {
        lastFiredMinute = dayMinuteKey;
        const body =
          settings.lang === 'id'
            ? 'Jangan lupa catat pengeluaran hari ini.'
            : settings.lang === 'ja'
            ? '今日の支出を記録しましょう。'
            : 'Remember to record today’s transactions.';
        try {
          if ('Notification' in window && Notification.permission === 'granted') {
            if ('serviceWorker' in navigator) {
              const reg = await navigator.serviceWorker.getRegistration();
              if (reg) {
                await reg.showNotification('Dompetku', { body, icon: '/pwa-192x192.png' });
                return;
              }
            }
            new Notification('Dompetku', { body });
          }
        } catch {
          // Ignore notification errors
        }
      }
    };

    const id = window.setInterval(checkReminder, 25000);
    return () => window.clearInterval(id);
  }, [settings.reminder.on, settings.reminder.time, settings.lang]);

  // Toast auto-hide
  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 3000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Keyboard Escape + Android/History Back Button handling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteTx) setPendingDeleteTx(null);
        else if (confirmResetOpen) setConfirmResetOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingDeleteTx, confirmResetOpen, settingsOpen]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRequestNotif = useCallback(async () => {
    if (!('Notification' in window)) {
      setNotifMsg(dict.notifNo);
      return;
    }
    try {
      if (Notification.permission === 'granted') {
        setNotifMsg(dict.notifOk);
        return;
      }
      if (Notification.permission === 'denied') {
        setNotifMsg(dict.notifNo);
        return;
      }
      const res = await Notification.requestPermission();
      setNotifMsg(res === 'granted' ? dict.notifOk : dict.remOff);
    } catch {
      setNotifMsg(dict.notifNo);
    }
  }, [dict]);

  const handleSaveTx = useCallback(
    (payload: {
      id?: number;
      type: TransactionType;
      amount: number;
      category: string;
      date: number;
      note: string;
    }) => {
      triggerHaptic(settings.haptics, 12);
      if (payload.id) {
        setTransactions((prev) =>
          prev.map((t) =>
            t.id === payload.id
              ? {
                  ...t,
                  type: payload.type,
                  amount: payload.amount,
                  category: payload.category,
                  date: payload.date,
                  note: payload.note,
                }
              : t
          )
        );
        setEditingTx(null);
      } else {
        setTransactions((prev) => {
          const nextId = prev.reduce((max, t) => Math.max(max, t.id), 0) + 1;
          return [
            ...prev,
            {
              id: nextId,
              type: payload.type,
              amount: payload.amount,
              category: payload.category,
              date: payload.date,
              note: payload.note,
              createdAt: new Date().toISOString(),
            },
          ];
        });
      }
    },
    [settings.haptics]
  );

  const handleStartEdit = useCallback((tx: Transaction) => {
    setEditingTx(tx);
    setActiveTab(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDeleteTx) return;
    triggerHaptic(settings.haptics, 16);
    setTransactions((prev) => prev.filter((t) => t.id !== pendingDeleteTx.id));
    if (editingTx?.id === pendingDeleteTx.id) setEditingTx(null);
    setPendingDeleteTx(null);
  }, [pendingDeleteTx, editingTx, settings.haptics]);

  const handleConfirmResetAll = useCallback(() => {
    triggerHaptic(settings.haptics, 20);
    setTransactions([]);
    setEditingTx(null);
    setConfirmResetOpen(false);
    setSettingsOpen(false);
  }, [settings.haptics]);

  const handlePrintPDF = useCallback(
    (periodLabel: string, rows: Transaction[], totals: { inc: number; out: number; net: number }) => {
      setPrintData({ periodLabel, rows, totals });
      window.setTimeout(() => {
        try {
          window.print();
        } catch {
          // Ignore if print blocked
        }
      }, 150);
    },
    []
  );

  const switchTab = useCallback(
    (tab: ActiveTab) => {
      triggerHaptic(settings.haptics, 6);
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [settings.haptics]
  );

  // Touch swipe between tabs
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('input,select,textarea,button,a,svg')) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.8) {
      if (dx < 0 && activeTab < 2) switchTab((activeTab + 1) as ActiveTab);
      else if (dx > 0 && activeTab > 0) switchTab((activeTab - 1) as ActiveTab);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Splash Screen */}
      {showSplash && (
        <div
          onClick={() => setShowSplash(false)}
          className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900 text-white transition-opacity duration-300 ${
            splashFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="animate-pop-in flex flex-col items-center">
            <svg viewBox="0 0 120 120" className="w-24 h-24 drop-shadow-2xl" aria-hidden="true">
              <defs>
                <linearGradient id="splashWallet" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#0f766e" />
                </linearGradient>
              </defs>
              <rect
                x="10"
                y="30"
                width="100"
                height="68"
                rx="16"
                fill="url(#splashWallet)"
                stroke="#ffffff"
                strokeOpacity="0.35"
                strokeWidth="2"
              />
              <path d="M10 46a16 16 0 0 1 16-16h68a16 16 0 0 1 16 16v6H10z" fill="#ffffff" fillOpacity="0.16" />
              <rect x="70" y="56" width="42" height="28" rx="12" fill="#fbbf24" />
              <circle cx="86" cy="70" r="6" fill="#b45309" />
              <path d="M34 12l14 26h-9l-6-12-6 12h-9z" fill="#fbbf24" />
            </svg>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight">Dompetku</h1>
            <p className="mt-1.5 text-emerald-100/90 text-sm">{dict.tag}</p>
            <div className="mt-7 w-36 h-1.5 rounded-full bg-white/25 overflow-hidden">
              <div className="animate-loading-bar h-full w-1/3 rounded-full bg-amber-300" />
            </div>
          </div>
          <p className="absolute bottom-8 text-xs font-medium text-emerald-100/80 pb-safe">
            App by Ardy Rizky
          </p>
        </div>
      )}

      {/* Top App Bar (3-Zone Contract on desktop, compact bar on mobile) */}
      <header className="sticky top-0 z-40 no-print backdrop-blur-xl bg-white/85 dark:bg-[#0b1220]/85 border-b border-slate-200/80 dark:border-white/10 pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => switchTab(0)}
            className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-amber-300" fill="currentColor">
                <path d="M21 7H5a2 2 0 0 1 0-4h13a1 1 0 0 1 1 1v1h1.5A1.5 1.5 0 0 1 22 6.5v11A3.5 3.5 0 0 1 18.5 21H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3h0v5h16z" />
              </svg>
            </span>
            <span>Dompetku</span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {(
              [
                [0, dict.navCatat],
                [1, dict.navRep],
                [2, dict.navSup],
              ] as const
            ).map(([idx, label]) => (
              <button
                key={idx}
                type="button"
                onClick={() => switchTab(idx)}
                className={`py-1 whitespace-nowrap shrink-0 transition border-b-2 ${
                  activeTab === idx
                    ? 'text-emerald-600 dark:text-emerald-400 border-emerald-600 dark:border-emerald-400'
                    : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton dict={dict} variant="compact" />
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={dict.set}
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap"
            >
              <Settings className="w-5 h-5" />
              <span className="hidden md:inline text-sm font-semibold">{dict.set}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12 no-print"
      >
        {!isOnline && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{dict.offlineBanner}</span>
          </div>
        )}

        {activeTab === 0 && (
          <RecordTab
            dict={dict}
            lang={settings.lang}
            currency={settings.currency}
            monthlyBudget={settings.monthlyBudget}
            transactions={transactions}
            editingTx={editingTx}
            onSaveTx={handleSaveTx}
            onStartEdit={handleStartEdit}
            onCancelEdit={() => setEditingTx(null)}
            onRequestDelete={(tx) => setPendingDeleteTx(tx)}
          />
        )}

        {activeTab === 1 && (
          <ReportsTab
            dict={dict}
            lang={settings.lang}
            currency={settings.currency}
            transactions={transactions}
            onPrintPDF={handlePrintPDF}
            onNotifyToast={setToastMsg}
          />
        )}

        {activeTab === 2 && <SupportTab dict={dict} />}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 no-print backdrop-blur-xl bg-white/90 dark:bg-[#0b1220]/90 border-t border-slate-200/80 dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-3 h-16 px-2">
          {(
            [
              { idx: 0 as ActiveTab, label: dict.navCatat, Icon: PlusCircle },
              { idx: 1 as ActiveTab, label: dict.navRep, Icon: BarChart3 },
              { idx: 2 as ActiveTab, label: dict.navSup, Icon: Heart },
            ] as const
          ).map(({ idx, label, Icon }) => {
            const active = activeTab === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => switchTab(idx)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl font-semibold text-[11px] transition active:scale-95 ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Settings Bottom Sheet / Modal */}
      <SettingsSheet
        open={settingsOpen}
        dict={dict}
        settings={settings}
        transactions={transactions}
        notifMessage={notifMsg}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onRequestNotif={handleRequestNotif}
        onImportBackup={(imported) => setTransactions(imported)}
        onNotifyToast={setToastMsg}
        onRequestResetAll={() => setConfirmResetOpen(true)}
      />

      {/* Privacy Consent Sheet (only if never answered, shown after splash) */}
      {!showSplash && settings.consent === null && (
        <div className="fixed inset-0 z-[60] no-print flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-white/10 p-6 pb-8 shadow-2xl pb-safe">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{dict.pvT}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {dict.pvB}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => updateSettings({ consent: false, analytics: false })}
                className="min-h-[48px] rounded-xl bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 font-semibold text-sm active:scale-95 transition"
              >
                {dict.pvNo}
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ consent: true, analytics: true })}
                className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm active:scale-95 transition"
              >
                {dict.pvYes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs (never window.confirm) */}
      <ConfirmDialog
        open={Boolean(pendingDeleteTx)}
        title={dict.confirmDelTitle}
        body={dict.confirmDelBody}
        confirmLabel={dict.confirm}
        cancelLabel={dict.cancel}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteTx(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title={dict.confirmResetTitle}
        body={dict.confirmResetBody}
        confirmLabel={dict.confirm}
        cancelLabel={dict.cancel}
        onConfirm={handleConfirmResetAll}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-lg no-print">
          {toastMsg}
        </div>
      )}

      {/* Print / PDF Sheet */}
      {printData && (
        <div className="hidden print-only bg-white text-black p-6 text-xs leading-snug">
          <div className="flex items-center justify-between border-b-2 border-emerald-600 pb-3 mb-4">
            <div>
              <h1 className="text-xl font-extrabold">Dompetku</h1>
              <p className="text-[11px] text-slate-600">{dict.exported} · App by Ardy Rizky</p>
            </div>
            <div className="text-right">
              <p>
                <strong>{dict.period}:</strong> {printData.periodLabel}
              </p>
              <p className="text-slate-500">
                {new Intl.DateTimeFormat(getLangMeta(settings.lang).locale, {
                  dateStyle: 'long',
                }).format(new Date())}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="border border-slate-200 rounded-lg p-2.5">
              <p className="text-[10px] text-slate-500 uppercase font-bold">{dict.min}</p>
              <p className="font-bold text-emerald-700 font-mono-num">
                {formatMoney(printData.totals.inc, settings.lang, settings.currency)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <p className="text-[10px] text-slate-500 uppercase font-bold">{dict.mout}</p>
              <p className="font-bold text-rose-600 font-mono-num">
                {formatMoney(printData.totals.out, settings.lang, settings.currency)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <p className="text-[10px] text-slate-500 uppercase font-bold">{dict.net}</p>
              <p className="font-bold font-mono-num">
                {formatMoney(printData.totals.net, settings.lang, settings.currency)}
              </p>
            </div>
          </div>

          {printData.rows.length === 0 ? (
            <p className="p-6 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
              {dict.empty}
            </p>
          ) : (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="text-left p-2 border-b border-slate-300">#</th>
                  <th className="text-left p-2 border-b border-slate-300">{dict.date}</th>
                  <th className="text-left p-2 border-b border-slate-300">{dict.cat}</th>
                  <th className="text-left p-2 border-b border-slate-300">{dict.note}</th>
                  <th className="text-right p-2 border-b border-slate-300">{dict.amount}</th>
                </tr>
              </thead>
              <tbody>
                {printData.rows.map((t, i) => {
                  const isIn = t.type === 'income';
                  return (
                    <tr key={t.id} className={i % 2 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="p-2 border-b border-slate-200">{i + 1}</td>
                      <td className="p-2 border-b border-slate-200 whitespace-nowrap">
                        {formatDateShort(t.date, settings.lang)}
                      </td>
                      <td className="p-2 border-b border-slate-200 font-semibold">
                        {getCategoryLabel(t.type, t.category, settings.lang)}
                      </td>
                      <td className="p-2 border-b border-slate-200 text-slate-600">
                        {t.note || '—'}
                      </td>
                      <td
                        className={`p-2 border-b border-slate-200 text-right font-bold font-mono-num ${
                          isIn ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {isIn ? '+' : '−'}
                        {formatMoney(t.amount, settings.lang, settings.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
