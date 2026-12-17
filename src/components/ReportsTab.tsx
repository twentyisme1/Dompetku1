import React, { useState, useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Download, FileText, Share2, Calendar, TrendingUp, TrendingDown } from 'lucide-react';

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string;
  note?: string;
}

interface ReportsTabProps {
  transactions: Transaction[];
  currencySymbol?: string;
}

export const ReportsTab: React.FC&lt;ReportsTabProps&gt; = ({
  transactions,
  currencySymbol = 'Rp',
}) =&gt; {
  const [period, setPeriod] = useState&lt;'monthly' | 'yearly'&gt;('monthly');
  const [selectedMonth, setSelectedMonth] = useState&lt;string&gt;(() =&gt; {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedYear, setSelectedYear] = useState&lt;string&gt;(() =&gt;
    String(new Date().getFullYear())
  );
  const [isExporting, setIsExporting] = useState&lt;boolean&gt;(false);

  const filteredTransactions = useMemo(() =&gt; {
    return transactions.filter((tx) =&gt; {
      if (period === 'monthly') {
        return tx.date.startsWith(selectedMonth);
      }
      return tx.date.startsWith(selectedYear);
    });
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
      byCategory,
    };
  }, [filteredTransactions]);

  const formatMoney = (val: number) =&gt;
    `${currencySymbol} ${val.toLocaleString('id-ID')}`;

  const periodLabel = period === 'monthly' ? selectedMonth : selectedYear;

  /**
   * Export CSV using @capacitor/filesystem with UTF-8 BOM for Excel compatibility
   * and open the native Share dialog on Capacitor platforms.
   */
  const handleExportCSV = async () =&gt; {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const headers = ['Date', 'Type', 'Category', 'Amount', 'Note'];
      const rows = filteredTransactions.map((tx) =&gt; [
        tx.date,
        tx.type,
        `"${tx.category.replace(/"/g, '""')}"`,
        tx.amount,
        `"${(tx.note || '').replace(/"/g, '""')}"`,
      ]);

      const csvBody = [headers.join(','), ...rows.map((r) =&gt; r.join(','))].join('\n');
      // Prepend UTF-8 BOM (\uFEFF) so Excel opens special characters properly
      const csvWithBom = '\uFEFF' + csvBody;
      const fileName = `Dompetku_Report_${periodLabel}.csv`;

      if (Capacitor.isNativePlatform()) {
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: csvWithBom,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        });

        await Share.share({
          title: `Laporan Dompetku (${periodLabel})`,
          text: `Laporan transaksi Dompetku periode ${periodLabel}`,
          url: savedFile.uri,
          dialogTitle: 'Bagikan atau Simpan CSV',
        });
      } else {
        // Web fallback
        const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Failed to export CSV:', err);
      alert('Gagal mengekspor CSV. Pastikan izin penyimpanan aktif.');
    } finally {
      setIsExporting(false);
    }
  };

  /**
   * Capacitor-friendly PDF / Printable Report handler:
   * - On Web: triggers window.print()
   * - On Native Capacitor (Android/iOS WebView where window.print() is often unsupported):
   *   builds a standalone printable HTML report (or writes a generated base64 PDF via Filesystem.writeFile)
   *   to Directory.Documents / Directory.Cache and opens the native Share sheet so the user can
   *   save/print as PDF or send via email/WhatsApp.
   */
  const onPrintPDF = async (pdfBase64Data?: string) =&gt; {
    if (isExporting) return;
    setIsExporting(true);
    try {
      if (!Capacitor.isNativePlatform()) {
        window.print();
        return;
      }

      // If a base64 PDF string (e.g. from jsPDF or html2pdf) is provided, save directly as .pdf
      if (pdfBase64Data) {
        const cleanBase64 = pdfBase64Data.replace(/^data:application\/pdf;base64,/, '');
        const pdfFileName = `Dompetku_Report_${periodLabel}.pdf`;

        const savedPdf = await Filesystem.writeFile({
          path: pdfFileName,
          data: cleanBase64,
          directory: Directory.Documents,
        });

        await Share.share({
          title: `Laporan PDF Dompetku (${periodLabel})`,
          text: `Laporan keuangan Dompetku periode ${periodLabel}`,
          url: savedPdf.uri,
          dialogTitle: 'Simpan atau Kirim PDF',
        });
        return;
      }

      // Fallback when no PDF generator library is bundled:
      // Write a clean, self-contained HTML report to Cache/Documents and share it
      const rowsHtml = filteredTransactions
        .map(
          (tx, idx) =&gt; `
          &lt;tr&gt;
            &lt;td style="padding:6px;border-bottom:1px solid #e2e8f0;"&gt;${idx + 1}&lt;/td&gt;
            &lt;td style="padding:6px;border-bottom:1px solid #e2e8f0;"&gt;${tx.date}&lt;/td&gt;
            &lt;td style="padding:6px;border-bottom:1px solid #e2e8f0;"&gt;${tx.category}&lt;/td&gt;
            &lt;td style="padding:6px;border-bottom:1px solid #e2e8f0;"&gt;${tx.note || '-'}&lt;/td&gt;
            &lt;td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;color:${
              tx.type === 'income' ? '#059669' : '#e11d48'
            };font-weight:bold;"&gt;
              ${tx.type === 'income' ? '+' : '-'}${formatMoney(tx.amount)}
            &lt;/td&gt;
          &lt;/tr&gt;`
        )
        .join('');

      const reportHtml = `&lt;!DOCTYPE html&gt;
&lt;html&gt;
&lt;head&gt;&lt;meta charset="utf-8"&gt;&lt;title&gt;Dompetku Report ${periodLabel}&lt;/title&gt;&lt;/head&gt;
&lt;body style="font-family:sans-serif;padding:20px;color:#0f172a;"&gt;
  &lt;h2 style="color:#059669;margin-bottom:4px;"&gt;Dompetku — Laporan Keuangan&lt;/h2&gt;
  &lt;p style="color:#64748b;font-size:12px;margin-top:0;"&gt;Periode: ${periodLabel}&lt;/p&gt;
  &lt;div style="display:flex;gap:12px;margin:16px 0;"&gt;
    &lt;div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;flex:1;"&gt;
      &lt;div style="font-size:11px;color:#64748b;"&gt;PEMASUKAN&lt;/div&gt;
      &lt;div style="font-weight:bold;color:#059669;"&gt;${formatMoney(summary.income)}&lt;/div&gt;
    &lt;/div&gt;
    &lt;div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;flex:1;"&gt;
      &lt;div style="font-size:11px;color:#64748b;"&gt;PENGELUARAN&lt;/div&gt;
      &lt;div style="font-weight:bold;color:#e11d48;"&gt;${formatMoney(summary.expense)}&lt;/div&gt;
    &lt;/div&gt;
    &lt;div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;flex:1;"&gt;
      &lt;div style="font-size:11px;color:#64748b;"&gt;NET&lt;/div&gt;
      &lt;div style="font-weight:bold;"&gt;${formatMoney(summary.net)}&lt;/div&gt;
    &lt;/div&gt;
  &lt;/div&gt;
  &lt;table style="width:100%;border-collapse:collapse;font-size:12px;"&gt;
    &lt;thead&gt;
      &lt;tr style="background:#f1f5f9;text-align:left;"&gt;
        &lt;th style="padding:6px;"&gt;#&lt;/th&gt;
        &lt;th style="padding:6px;"&gt;Tanggal&lt;/th&gt;
        &lt;th style="padding:6px;"&gt;Kategori&lt;/th&gt;
        &lt;th style="padding:6px;"&gt;Catatan&lt;/th&gt;
        &lt;th style="padding:6px;text-align:right;"&gt;Nominal&lt;/th&gt;
      &lt;/tr&gt;
    &lt;/thead&gt;
    &lt;tbody&gt;${rowsHtml}&lt;/tbody&gt;
  &lt;/table&gt;
&lt;/body&gt;
&lt;/html&gt;`;

      const htmlFileName = `Dompetku_Report_${periodLabel}.html`;
      const savedHtml = await Filesystem.writeFile({
        path: htmlFileName,
        data: reportHtml,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });

      await Share.share({
        title: `Laporan Dompetku (${periodLabel})`,
        text: `Ringkasan Keuangan (${periodLabel}) - Masuk: ${formatMoney(
          summary.income
        )}, Keluar: ${formatMoney(summary.expense)}, Net: ${formatMoney(summary.net)}`,
        url: savedHtml.uri,
        dialogTitle: 'Bagikan / Cetak Laporan',
      });
    } catch (err) {
      console.error('Failed to export PDF/Report:', err);
      alert('Gagal membuat laporan PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    &lt;div className="space-y-4 p-4"&gt;
      {/* Period Selector */}
      &lt;div className="rounded-2xl bg-white dark:bg-slate-900 p-4 shadow-sm border border-slate-200 dark:border-slate-800 space-y-3"&gt;
        &lt;div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"&gt;
          &lt;button
            type="button"
            onClick={() =&gt; setPeriod('monthly')}
            className={`py-2 rounded-lg font-bold text-sm transition ${
              period === 'monthly'
                ? 'bg-emerald-500 text-white shadow'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          &gt;
            Bulanan
          &lt;/button&gt;
          &lt;button
            type="button"
            onClick={() =&gt; setPeriod('yearly')}
            className={`py-2 rounded-lg font-bold text-sm transition ${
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
