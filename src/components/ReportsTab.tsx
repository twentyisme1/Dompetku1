import React, { useState, useMemo } from 'react';
import { Download, FileText, Share2, TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';

export interface Transaction {
  id: string | number;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string | number;
  note?: string;
}

interface ReportsTabProps {
  transactions: Transaction[];
  currencySymbol?: string;
  locale?: string;
  decimals?: number;
  onPrint?: () =&gt; void;
}

const ReportsTab: React.FC&lt;ReportsTabProps&gt; = ({
  transactions = [],
  currencySymbol = 'Rp',
  locale = 'id-ID',
  decimals = 0,
  onPrint,
}) =&gt; {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [period, setPeriod] = useState&lt;'monthly' | 'yearly'&gt;('monthly');
  const [selectedMonth, setSelectedMonth] = useState&lt;string&gt;(defaultMonth);
  const [selectedYear, setSelectedYear] = useState&lt;number&gt;(now.getFullYear());
  const [isExporting, setIsExporting] = useState&lt;boolean&gt;(false);
  const [exportStatus, setExportStatus] = useState&lt;string | null&gt;(null);

  const availableYears = useMemo(() =&gt; {
    const years = new Set&lt;number&gt;([now.getFullYear()]);
    transactions.forEach((tx) =&gt; {
      const d = new Date(tx.date);
      if (!Number.isNaN(d.getTime())) {
        years.add(d.getFullYear());
      }
    });
    return Array.from(years).sort((a, b) =&gt; b - a);
  }, [transactions]);

  const formatMoney = (minor: number): string =&gt; {
    const value = minor / Math.pow(10, decimals);
    try {
      const formatted = new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(value);
      return `${currencySymbol} ${formatted}`;
    } catch {
      return `${currencySymbol} ${value.toFixed(decimals)}`;
    }
  };

  const formatDate = (dateInput: string | number): string =&gt; {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    return d.toISOString().slice(0, 10);
  };

  const filteredTransactions = useMemo(() =&gt; {
    return transactions
      .filter((tx) =&gt; {
        const d = new Date(tx.date);
        if (Number.isNaN(d.getTime())) return false;
        if (period === 'monthly') {
          const [y, m] = selectedMonth.split('-').map(Number);
          return d.getUTCFullYear() === y &amp;&amp; d.getUTCMonth() + 1 === m;
        }
        return d.getUTCFullYear() === selectedYear;
      })
      .sort((a, b) =&gt; new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [transactions, period, selectedMonth, selectedYear]);

  const summary = useMemo(() =&gt; {
    let income = 0;
    let expense = 0;
    const byCategory: Record&lt;string, number&gt; = {};

    for (const tx of filteredTransactions) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        expense += tx.amount;
        byCategory[tx.category] = (byCategory[tx.category] || 0) + tx.amount;
      }
    }

    return {
      income,
      expense,
      net: income - expense,
      byCategory: Object.entries(byCategory).sort((a, b) =&gt; b[1] - a[1]),
    };
  }, [filteredTransactions]);

  const buildCSVContent = (): string =&gt; {
    const headers = ['No', 'Tanggal', 'Tipe', 'Kategori', 'Catatan', 'Nominal'];
    const escapeCell = (val: string | number) =&gt; {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredTransactions.map((tx, idx) =&gt; [
      idx + 1,
      formatDate(tx.date),
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      tx.category,
      tx.note || '-',
      tx.type === 'income' ? tx.amount : -tx.amount,
    ]);

    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) =&gt; r.map(escapeCell).join(',')),
    ];

    // Prepend UTF-8 BOM so Microsoft Excel reads characters cleanly
    return '\uFEFF' + csvLines.join('\r\n');
  };

  const handleExportCSV = async () =&gt; {
    if (isExporting) return;
    setIsExporting(true);
    setExportStatus(null);

    try {
      const periodLabel = period === 'monthly' ? selectedMonth : String(selectedYear);
      const fileName = `Dompetku_Laporan_${periodLabel}.csv`;
      const csvContent = buildCSVContent();

      if (Capacitor.isNativePlatform()) {
        const writeResult = await Filesystem.writeFile({
          path: fileName,
          data: csvContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });

        await Share.share({
          title: `Laporan Dompetku (${periodLabel})`,
          text: `Berikut laporan keuangan Dompetku periode ${periodLabel}.`,
          url: writeResult.uri,
          dialogTitle: 'Bagikan Laporan CSV',
        });

        setExportStatus('Laporan CSV berhasil dibuat dan siap dibagikan.');
      } else {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setExportStatus('Laporan CSV berhasil diunduh.');
      }
    } catch (err) {
      console.error('Export CSV failed:', err);
      setExportStatus('Gagal mengekspor CSV. Pastikan izin penyimpanan aktif.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPDF = async () =&gt; {
    if (isExporting) return;
    setIsExporting(true);
    setExportStatus(null);

    try {
      if (onPrint) {
        onPrint();
      } else if (!Capacitor.isNativePlatform()) {
        window.print();
      } else {
        const periodLabel = period === 'monthly' ? selectedMonth : String(selectedYear);
        const reportText = [
          `Laporan Dompetku — Periode ${periodLabel}`,
          `Pemasukan: ${formatMoney(summary.income)}`,
          `Pengeluaran: ${formatMoney(summary.expense)}`,
          `Saldo Bersih: ${formatMoney(summary.net)}`,
        ].join('\n');

        await Share.share({
          title: `Ringkasan Laporan Dompetku (${periodLabel})`,
          text: reportText,
          dialogTitle: 'Bagikan Ringkasan Laporan',
        });
      }
    } catch (err) {
      console.error('Export PDF/Share failed:', err);
      setExportStatus('Gagal membagikan laporan.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    &lt;div className="space-y-4"&gt;
      {/* Period Selector */}
      &lt;div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 shadow-sm space-y-3"&gt;
        &lt;div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-white/10"&gt;
          &lt;button
            type="button"
            onClick={() =&gt; setPeriod('monthly')}
            className={`h-11 rounded-lg font-bold text-sm transition ${
              period === 'monthly'
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          &gt;
            Bulanan
          &lt;/button&gt;
          &lt;button
            type="button"
            onClick={() =&gt; setPeriod('yearly')}
            className={`h-11 rounded-lg font-bold text-sm transition ${
              period === 'yearly'
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          &gt;
            Tahunan
          &lt;/button&gt;
        &lt;/div&gt;

        &lt;div className="grid grid-cols-2 gap-3"&gt;
          &lt;div&gt;
            &lt;label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"&gt;
              Bulan
            &lt;/label&gt;
            &lt;input
              type="month"
              value={selectedMonth}
              disabled={period === 'yearly'}
              onChange={(e) =&gt; setSelectedMonth(e.target.value)}
              className={`w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border-2 border-slate-200 dark:border-white/15 outline-none font-semibold text-sm ${
                period === 'yearly' ? 'opacity-40' : ''
              }`}
            /&gt;
          &lt;/div&gt;
          &lt;div&gt;
            &lt;label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"&gt;
              Tahun
            &lt;/label&gt;
            &lt;select
              value={selectedYear}
              disabled={period === 'monthly'}
              onChange={(e) =&gt; setSelectedYear(Number(e.target.value))}
              className={`w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border-2 border-slate-200 dark:border-white/15 outline-none font-semibold text-sm ${
                period === 'monthly' ? 'opacity-40' : ''
              }`}
            &gt;
              {availableYears.map((y) =&gt; (
                &lt;option key={y} value={y}&gt;
                  {y}
                &lt;/option&gt;
              ))}
            &lt;/select&gt;
          &lt;/div&gt;
        &lt;/div&gt;
      &lt;/div&gt;

      {/* Summary Cards */}
      &lt;div className="grid grid-cols-3 gap-2.5"&gt;
        &lt;div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm"&gt;
          &lt;div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"&gt;
            &lt;TrendingUp className="w-3.5 h-3.5 text-emerald-500" /&gt;
            &lt;span&gt;Masuk&lt;/span&gt;
          &lt;/div&gt;
          &lt;p className="mt-1 font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums text-sm"&gt;
            {formatMoney(summary.income)}
          &lt;/p&gt;
        &lt;/div&gt;

        &lt;div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm"&gt;
          &lt;div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"&gt;
            &lt;TrendingDown className="w-3.5 h-3.5 text-rose-500" /&gt;
            &lt;span&gt;Keluar&lt;/span&gt;
          &lt;/div&gt;
          &lt;p className="mt-1 font-extrabold text-rose-500 tabular-nums text-sm"&gt;
            {formatMoney(summary.expense)}
          &lt;/p&gt;
        &lt;/div&gt;

        &lt;div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm"&gt;
          &lt;div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"&gt;
            &lt;Wallet className="w-3.5 h-3.5 text-amber-500" /&gt;
            &lt;span&gt;Net&lt;/span&gt;
          &lt;/div&gt;
          &lt;p
            className={`mt-1 font-extrabold tabular-nums text-sm ${
              summary.net &gt;= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500'
            }`}
          &gt;
            {formatMoney(summary.net)}
          &lt;/p&gt;
        &lt;/div&gt;
      &lt;/div&gt;

      {/* Category Breakdown */}
      &lt;div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 shadow-sm"&gt;
        &lt;h3 className="font-extrabold text-sm mb-3"&gt;Pengeluaran per Kategori&lt;/h3&gt;
        {summary.byCategory.length === 0 ? (
          &lt;p className="text-center text-sm font-semibold text-slate-400 dark:text-slate-500 py-6"&gt;
            Belum ada pengeluaran pada periode ini.
          &lt;/p&gt;
        ) : (
          &lt;div className="space-y-2.5"&gt;
            {summary.byCategory.map(([category, amount]) =&gt; {
              const pct = summary.expense &gt; 0 ? Math.round((amount / summary.expense) * 100) : 0;
              return (
                &lt;div key={category} className="space-y-1"&gt;
                  &lt;div className="flex justify-between text-xs font-bold"&gt;
                    &lt;span&gt;{category}&lt;/span&gt;
                    &lt;span className="tabular-nums"&gt;
                      {formatMoney(amount)} ({pct}%)
                    &lt;/span&gt;
                  &lt;/div&gt;
                  &lt;div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden"&gt;
                    &lt;div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${pct}%` }}
                    /&gt;
                  &lt;/div&gt;
                &lt;/div&gt;
              );
            })}
          &lt;/div&gt;
        )}
      &lt;/div&gt;

      {/* Export Buttons */}
      &lt;div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"&gt;
        &lt;button
          type="button"
          disabled={isExporting}
          onClick={handleExportCSV}
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold shadow-lg shadow-emerald-600/25 active:scale-[.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        &gt;
          &lt;Download className="w-5 h-5" /&gt;
          &lt;span&gt;{isExporting ? 'Mengekspor...' : 'Ekspor CSV &amp; Bagikan'}&lt;/span&gt;
        &lt;/button&gt;

        &lt;button
          type="button"
          disabled={isExporting}
          onClick={handleExportPDF}
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-900 font-extrabold shadow-lg shadow-amber-500/25 active:scale-[.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        &gt;
          &lt;FileText className="w-5 h-5" /&gt;
          &lt;Share2 className="w-4 h-4" /&gt;
          &lt;span&gt;{isExporting ? 'Memproses...' : 'Ekspor PDF / Ringkasan'}&lt;/span&gt;
        &lt;/button&gt;
      &lt;/div&gt;

      {exportStatus &amp;&amp; (
        &lt;p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400"&gt;
          {exportStatus}
        &lt;/p&gt;
      )}
    &lt;/div&gt;
  );
};

export default ReportsTab;
t-bold text-sm transition ${
              period === 'yearly'
                ? 'bg-emerald-500 text-white shadow'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          &gt;
            Tahunan
          &lt;/button&gt;
        &lt;/div&gt;

        &lt;div className="flex items-center gap-2"&gt;
          &lt;Calendar className="w-4 h-4 text-emerald-500 shrink-0" /&gt;
          {period === 'monthly' ? (
            &lt;input
              type="month"
              value={selectedMonth}
              onChange={(e) =&gt; setSelectedMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            /&gt;
          ) : (
            &lt;input
              type="number"
              min="2000"
              max="2100"
              value={selectedYear}
              onChange={(e) =&gt; setSelectedYear(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            /&gt;
          )}
        &lt;/div&gt;
      &lt;/div&gt;

      {/* Summary Cards */}
      &lt;div className="grid grid-cols-3 gap-2.5"&gt;
        &lt;div className="rounded-2xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800"&gt;
          &lt;div className="flex items-center gap-1 text-xs font-bold text-slate-500"&gt;
            &lt;TrendingUp className="w-3.5 h-3.5 text-emerald-500" /&gt;
            &lt;span&gt;Masuk&lt;/span&gt;
          &lt;/div&gt;
          &lt;p className="mt-1 font-extrabold text-emerald-600 dark:text-emerald-400 text-sm truncate"&gt;
            {formatMoney(summary.income)}
          &lt;/p&gt;
        &lt;/div&gt;

        &lt;div className="rounded-2xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800"&gt;
          &lt;div className="flex items-center gap-1 text-xs font-bold text-slate-500"&gt;
            &lt;TrendingDown className="w-3.5 h-3.5 text-rose-500" /&gt;
            &lt;span&gt;Keluar&lt;/span&gt;
          &lt;/div&gt;
          &lt;p className="mt-1 font-extrabold text-rose-500 text-sm truncate"&gt;
            {formatMoney(summary.expense)}
          &lt;/p&gt;
        &lt;/div&gt;

        &lt;div className="rounded-2xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800"&gt;
          &lt;span className="text-xs font-bold text-slate-500"&gt;Net&lt;/span&gt;
          &lt;p
            className={`mt-1 font-extrabold text-sm truncate ${
              summary.net &gt;= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
            }`}
          &gt;
            {formatMoney(summary.net)}
          &lt;/p&gt;
        &lt;/div&gt;
      &lt;/div&gt;

      {/* Category Breakdown */}
      &lt;div className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800"&gt;
        &lt;h3 className="font-extrabold text-sm mb-3"&gt;Pengeluaran per Kategori&lt;/h3&gt;
        {Object.keys(summary.byCategory).length === 0 ? (
          &lt;p className="text-sm text-slate-400 text-center py-6"&gt;
            Belum ada pengeluaran pada periode ini.
          &lt;/p&gt;
        ) : (
          &lt;div className="space-y-2.5"&gt;
            {Object.entries(summary.byCategory)
              .sort(([, a], [, b]) =&gt; b - a)
              .map(([cat, amt]) =&gt; {
                const pct = summary.expense &gt; 0 ? Math.round((amt / summary.expense) * 100) : 0;
                return (
                  &lt;div key={cat} className="space-y-1"&gt;
                    &lt;div className="flex justify-between text-xs font-bold"&gt;
                      &lt;span&gt;{cat}&lt;/span&gt;
                      &lt;span&gt;
                        {formatMoney(amt)} ({pct}%)
                      &lt;/span&gt;
                    &lt;/div&gt;
                    &lt;div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"&gt;
                      &lt;div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      /&gt;
                    &lt;/div&gt;
                  &lt;/div&gt;
                );
              })}
          &lt;/div&gt;
        )}
      &lt;/div&gt;

      {/* Export Actions */}
      &lt;div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1"&gt;
        &lt;button
          type="button"
          disabled={isExporting}
          onClick={handleExportCSV}
          className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm shadow flex items-center justify-center gap-2 transition"
        &gt;
          &lt;Download className="w-4 h-4" /&gt;
          &lt;span&gt;{isExporting ? 'Memproses...' : 'Ekspor CSV'}&lt;/span&gt;
        &lt;/button&gt;

        &lt;button
          type="button"
          disabled={isExporting}
          onClick={() =&gt; onPrintPDF()}
          className="w-full py-3.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-slate-900 font-extrabold text-sm shadow flex items-center justify-center gap-2 transition"
        &gt;
          &lt;FileText className="w-4 h-4" /&gt;
          &lt;Share2 className="w-4 h-4" /&gt;
          &lt;span&gt;{isExporting ? 'Memproses...' : 'Ekspor PDF &amp; Bagikan'}&lt;/span&gt;
        &lt;/button&gt;
      &lt;/div&gt;
    &lt;/div&gt;
  );
};

export default ReportsTab;

ate-900 dark:text-white mb-3">{dict.byCat}</h3>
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
