import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, Share2 } from 'lucide-react';
import type { I18nDict } from '../data/i18n';
import type { LanguageCode, PeriodMode, Transaction } from '../types/finance';
import {
  buildCSV,
  formatMoney,
  formatMonthLabel,
  formatShortMonth,
  getCategoryLabel,
} from '../utils/format';
import { CashFlowChart, CategoryDonutChart, getSliceColor } from './Charts';

interface ReportsTabProps {
  dict: I18nDict;
  lang: LanguageCode;
  currency: string | null;
  transactions: Transaction[];
  onPrintPDF: (periodLabel: string, filtered: Transaction[], totals: { inc: number; out: number; net: number }) => void;
  onNotifyToast: (msg: string) => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  dict,
  lang,
  currency,
  transactions,
  onPrintPDF,
  onNotifyToast,
}) => {
  const now = new Date();
  const [period, setPeriod] = useState<PeriodMode>('monthly');
  const [repMonth, setRepMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [repYear, setRepYear] = useState(now.getFullYear());

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    for (const t of transactions) {
      yrs.add(new Date(t.date).getUTCFullYear());
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [transactions]);

  const range = useMemo(() => {
    if (period === 'monthly') {
      const [yStr, mStr] = repMonth.split('-');
      const y = Number(yStr) || new Date().getFullYear();
      const m = mStr ? Number(mStr) - 1 : new Date().getMonth();
      return {
        y,
        m,
        start: Date.UTC(y, m, 1, 0, 0, 0),
        end: Date.UTC(y, m + 1, 1, 0, 0, 0),
        label: formatMonthLabel(y, m, lang),
      };
    }
    const y = repYear || new Date().getFullYear();
    return {
      y,
      m: null as number | null,
      start: Date.UTC(y, 0, 1, 0, 0, 0),
      end: Date.UTC(y + 1, 0, 1, 0, 0, 0),
      label: String(y),
    };
  }, [period, repMonth, repYear, lang]);

  const { filtered, inc, out, net, flowData, categoryItems } = useMemo(() => {
    const inRange = transactions
      .filter((t) => t.date >= range.start && t.date < range.end)
      .sort((a, b) => a.date - b.date);

    let totalIn = 0;
    let totalOut = 0;
    const byCat: Record<string, number> = {};

    for (const t of inRange) {
      if (t.type === 'income') {
        totalIn += t.amount;
      } else {
        totalOut += t.amount;
        byCat[t.category] = (byCat[t.category] || 0) + t.amount;
      }
    }

    const flow: { label: string; income: number; expense: number }[] = [];
    if (period === 'monthly' && range.m !== null) {
      const days = new Date(Date.UTC(range.y, range.m + 1, 0)).getUTCDate();
      for (let i = 1; i <= days; i++) {
        flow.push({ label: String(i), income: 0, expense: 0 });
      }
      for (const t of inRange) {
        const day = new Date(t.date).getUTCDate();
        if (day >= 1 && day <= days) {
          if (t.type === 'income') flow[day - 1].income += t.amount;
          else flow[day - 1].expense += t.amount;
        }
      }
    } else {
      for (let i = 0; i < 12; i++) {
        flow.push({ label: formatShortMonth(range.y, i, lang), income: 0, expense: 0 });
      }
      for (const t of inRange) {
        const mo = new Date(t.date).getUTCMonth();
        if (mo >= 0 && mo < 12) {
          if (t.type === 'income') flow[mo].income += t.amount;
          else flow[mo].expense += t.amount;
        }
      }
    }

    const cats = Object.entries(byCat)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([key, value], idx) => ({
        key,
        label: getCategoryLabel('expense', key, lang),
        value,
        color: getSliceColor(idx),
      }));

    return {
      filtered: inRange,
      inc: totalIn,
      out: totalOut,
      net: totalIn - totalOut,
      flowData: flow,
      categoryItems: cats,
    };
  }, [transactions, range, period, lang]);

  const handleExportCSV = () => {
    const csv = buildCSV(filtered, lang, currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dompetku-${range.label.replace(/\s+/g, '-').toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleShareSummary = async () => {
    const summaryText = [
      `Dompetku — ${dict.rep} (${range.label})`,
      `${dict.min}: ${formatMoney(inc, lang, currency)}`,
      `${dict.mout}: ${formatMoney(out, lang, currency)}`,
      `${dict.net}: ${formatMoney(net, lang, currency)}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Dompetku — ${range.label}`,
          text: summaryText,
        });
        return;
      } catch {
        // User cancelled or Web Share unsupported in current context; fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(summaryText);
      onNotifyToast(dict.shareCopied);
    } catch {
      onNotifyToast(summaryText);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 space-y-3">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/10">
          <button
            type="button"
            onClick={() => setPeriod('monthly')}
            className={`min-h-[44px] rounded-lg font-semibold text-sm transition ${
              period === 'monthly'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {dict.monthly}
          </button>
          <button
            type="button"
            onClick={() => setPeriod('yearly')}
            className={`min-h-[44px] rounded-lg font-semibold text-sm transition ${
              period === 'yearly'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {dict.yearly}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="rep-month"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {dict.month}
            </label>
            <input
              id="rep-month"
              type="month"
              value={repMonth}
              disabled={period === 'yearly'}
              onChange={(e) => setRepMonth(e.target.value)}
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-medium text-sm disabled:opacity-40"
            />
          </div>
          <div>
            <label
              htmlFor="rep-year"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {dict.year}
            </label>
            <select
              id="rep-year"
              value={repYear}
              disabled={period === 'monthly'}
              onChange={(e) => setRepYear(Number(e.target.value))}
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 font-medium text-sm disabled:opacity-40"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.min}</p>
          <p className="mt-1 font-mono-num font-bold text-emerald-600 dark:text-emerald-400 text-sm sm:text-base truncate">
            {formatMoney(inc, lang, currency)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.mout}</p>
          <p className="mt-1 font-mono-num font-bold text-rose-500 text-sm sm:text-base truncate">
            {formatMoney(out, lang, currency)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dict.net}</p>
          <p
            className={`mt-1 font-mono-num font-bold text-sm sm:text-base truncate ${
              net > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : net < 0
                ? 'text-rose-500'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {formatMoney(net, lang, currency)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 sm:p-5">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-3">{dict.flow}</h3>
          <CashFlowChart data={flowData} lang={lang} currency={currency} dict={dict} />
        </div>

        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 sm:p-5">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-3">{dict.byCat}</h3>
          <CategoryDonutChart
            items={categoryItems}
            total={out}
            lang={lang}
            currency={currency}
            emptyLabel={dict.emptyCat}
            totalLabel={dict.mout}
          />
        </div>
      </div>

      {/* Native-ready export & share actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onPrintPDF(range.label, filtered, { inc, out, net })}
          className="min-h-[48px] px-4 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-900 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition whitespace-nowrap"
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span>{dict.pdf}</span>
        </button>

        <button
          type="button"
          onClick={handleExportCSV}
          className="min-h-[48px] px-4 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition whitespace-nowrap"
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span>{dict.csv}</span>
        </button>

        <button
          type="button"
          onClick={handleShareSummary}
          className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition whitespace-nowrap"
        >
          <Share2 className="w-4 h-4 shrink-0" />
          <span>{dict.share}</span>
        </button>
      </div>
    </div>
  );
};
