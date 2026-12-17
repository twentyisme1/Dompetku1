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
  transactions?: Transaction[];
  currencySymbol?: string;
  locale?: string;
  decimals?: number;
  onPrint?: () => void;
}

const ReportsTab: React.FC<ReportsTabProps> = ({
  transactions = [],
  currencySymbol = 'Rp',
  locale = 'id-ID',
  decimals = 0,
  onPrint,
}) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>([now.getFullYear()]);
    transactions.forEach((tx) => {
      const d = new Date(tx.date);
      if (!Number.isNaN(d.getTime())) {
        years.add(d.getFullYear());
      }
    });
    return Array.from(years).sort((a, b) => b - a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions]);

  const formatMoney = (minor: number): string => {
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

  const formatDate = (dateInput: string | number): string => {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    return d.toISOString().slice(0, 10);
  };

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        const d = new Date(tx.date);
        if (Number.isNaN(d.getTime())) return false;
        if (period === 'monthly') {
          const [y, m] = selectedMonth.split('-').map(Number);
          return d.getUTCFullYear() === y && d.getUTCMonth() + 1 === m;
        }
        return d.getUTCFullYear() === selectedYear;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [transactions, period, selectedMonth, selectedYear]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCategory: Record<string, number> = {};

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
      byCategory: Object.entries(byCategory).sort((a, b) => b[1] - a[1]),
    };
  }, [filteredTransactions]);

  const buildCSVContent = (): string => {
    const headers = ['No', 'Tanggal', 'Tipe', 'Kategori', 'Catatan', 'Nominal'];
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredTransactions.map((tx, idx) => [
      idx + 1,
      formatDate(tx.date),
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      tx.category,
      tx.note || '-',
      tx.type === 'income' ? tx.amount : -tx.amount,
    ]);

    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) => r.map(escapeCell).join(',')),
    ];

    // Prepend UTF-8 BOM so Microsoft Excel reads characters cleanly
    return '\uFEFF' + csvLines.join('\r\n');
  };

  const handleExportCSV = async () => {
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

  const handleExportPDF = async () => {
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
          `Laporan Dompetku - Periode ${periodLabel}`,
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
    <div className="space-y-4">
      {/* Period Selector */}
      <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-white/10">
          <button
            type="button"
            onClick={() => setPeriod('monthly')}
            className={`h-11 rounded-lg font-bold text-sm transition ${
              period === 'monthly'
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            Bulanan
          </button>
          <button
            type="button"
            onClick={() => setPeriod('yearly')}
            className={`h-11 rounded-lg font-bold text-sm transition ${
              period === 'yearly'
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            Tahunan
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Bulan
            </label>
            <input
              type="month"
              value={selectedMonth}
              disabled={period === 'yearly'}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className={`w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border-2 border-slate-200 dark:border-white/15 outline-none font-semibold text-sm ${
                period === 'yearly' ? 'opacity-40' : ''
              }`}
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Tahun
            </label>
            <select
              value={selectedYear}
              disabled={period === 'monthly'}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className={`w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border-2 border-slate-200 dark:border-white/15 outline-none font-semibold text-sm ${
                period === 'monthly' ? 'opacity-40' : ''
              }`}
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

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
            <span>Masuk</span>
          </div>
          <p className="mt-1 font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums text-sm">
            {formatMoney(summary.income)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
            <span>Keluar</span>
          </div>
          <p className="mt-1 font-extrabold text-rose-500 tabular-nums text-sm">
            {formatMoney(summary.expense)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 shadow-sm">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Wallet className="w-3.5 h-3.5 text-amber-500" />
            <span>Net</span>
          </div>
          <p
            className={`mt-1 font-extrabold tabular-nums text-sm ${
              summary.net >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500'
            }`}
          >
            {formatMoney(summary.net)}
          </p>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 shadow-sm">
        <h3 className="font-extrabold text-sm mb-3">Pengeluaran per Kategori</h3>
        {summary.byCategory.length === 0 ? (
          <p className="text-center text-sm font-semibold text-slate-400 dark:text-slate-500 py-6">
            Belum ada pengeluaran pada periode ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {summary.byCategory.map(([category, amount]) => {
              const pct = summary.expense > 0 ? Math.round((amount / summary.expense) * 100) : 0;
              return (
                <div key={category} className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span>{category}</span>
                    <span className="tabular-nums">
                      {formatMoney(amount)} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Export Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportCSV}
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-extrabold shadow-lg shadow-emerald-600/25 active:scale-[.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Download className="w-5 h-5" />
          <span>{isExporting ? 'Mengekspor...' : 'Ekspor CSV & Bagikan'}</span>
        </button>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportPDF}
          className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-900 font-extrabold shadow-lg shadow-amber-500/25 active:scale-[.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <FileText className="w-5 h-5" />
          <Share2 className="w-4 h-4" />
          <span>{isExporting ? 'Memproses...' : 'Ekspor PDF / Ringkasan'}</span>
        </button>
      </div>

      {exportStatus && (
        <p className="text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          {exportStatus}
        </p>
      )}
    </div>
  );
};

export default ReportsTab;
