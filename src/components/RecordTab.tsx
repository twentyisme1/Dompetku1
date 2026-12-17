import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Search, Trash2, X } from 'lucide-react';
import type { I18nDict } from '../data/i18n';
import type { LanguageCode, Transaction, TransactionType } from '../types/finance';
import {
  amountToInputValue,
  formatDateLong,
  formatMoney,
  fromDateInputStr,
  getCategoryLabel,
  getCategoryList,
  getCurMeta,
  parseAmountInput,
  toDateInputStr,
  todayUTCMidday,
} from '../utils/format';

interface RecordTabProps {
  dict: I18nDict;
  lang: LanguageCode;
  currency: string | null;
  monthlyBudget: number;
  transactions: Transaction[];
  editingTx: Transaction | null;
  onSaveTx: (payload: {
    id?: number;
    type: TransactionType;
    amount: number;
    category: string;
    date: number;
    note: string;
  }) => void;
  onStartEdit: (tx: Transaction) => void;
  onCancelEdit: () => void;
  onRequestDelete: (tx: Transaction) => void;
}

export const RecordTab: React.FC<RecordTabProps> = ({
  dict,
  lang,
  currency,
  monthlyBudget,
  transactions,
  editingTx,
  onSaveTx,
  onStartEdit,
  onCancelEdit,
  onRequestDelete,
}) => {
  const [txType, setTxType] = useState<TransactionType>('income');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState('salary');
  const [dateStr, setDateStr] = useState(() => toDateInputStr(todayUTCMidday()));
  const [note, setNote] = useState('');
  const [amountErr, setAmountErr] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');

  const amountInputRef = useRef<HTMLInputElement>(null);
  const categories = useMemo(() => getCategoryList(txType, lang), [txType, lang]);
  const curMeta = useMemo(() => getCurMeta(lang, currency), [lang, currency]);

  useEffect(() => {
    if (editingTx) {
      setTxType(editingTx.type);
      setAmountStr(amountToInputValue(editingTx.amount, lang, currency));
      setCategory(editingTx.category);
      setDateStr(toDateInputStr(editingTx.date));
      setNote(editingTx.note || '');
      setAmountErr('');
      amountInputRef.current?.focus();
    }
  }, [editingTx, lang, currency]);

  useEffect(() => {
    if (!categories.some((c) => c.k === category)) {
      setCategory(categories[0]?.k || '');
    }
  }, [categories, category]);

  const { totalIncome, totalExpense, netBalance, monthExpense } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let mExp = 0;
    const now = new Date();
    const curY = now.getUTCFullYear();
    const curM = now.getUTCMonth();

    for (const t of transactions) {
      if (t.type === 'income') {
        inc += t.amount;
      } else {
        exp += t.amount;
        const d = new Date(t.date);
        if (d.getUTCFullYear() === curY && d.getUTCMonth() === curM) {
          mExp += t.amount;
        }
      }
    }
    return {
      totalIncome: inc,
      totalExpense: exp,
      netBalance: inc - exp,
      monthExpense: mExp,
    };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (filterType !== 'all' && t.type !== filterType) return false;
        if (!q) return true;
        const catLabel = getCategoryLabel(t.type, t.category, lang).toLowerCase();
        const noteText = (t.note || '').toLowerCase();
        return catLabel.includes(q) || noteText.includes(q);
      })
      .sort((a, b) => b.date - a.date || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, filterType, searchQuery, lang]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAmountInput(amountStr, lang, currency);
    if (!parsed.ok) {
      setAmountErr(parsed.msg);
      amountInputRef.current?.focus();
      return;
    }
    setAmountErr('');
    const dateTs = fromDateInputStr(dateStr) ?? todayUTCMidday();
    onSaveTx({
      id: editingTx?.id,
      type: txType,
      amount: parsed.minor,
      category: category || categories[0]?.k || 'other_e',
      date: dateTs,
      note: note.trim(),
    });
    setAmountStr('');
    setNote('');
  };

  const handleCancel = () => {
    setAmountStr('');
    setNote('');
    setAmountErr('');
    onCancelEdit();
  };

  const budgetRatio = monthlyBudget > 0 ? Math.min(100, Math.round((monthExpense / monthlyBudget) * 100)) : 0;
  const isOverBudget = monthlyBudget > 0 && monthExpense > monthlyBudget;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Balance & Entry Form */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl p-5 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white shadow-lg">
          <p className="text-xs font-medium text-emerald-100/90">{dict.saldo}</p>
          <p className="font-mono-num text-3xl sm:text-4xl font-bold mt-1 tracking-tight">
            {formatMoney(netBalance, lang, currency)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 pt-4 border-t border-white/15">
            <div>
              <p className="text-xs text-emerald-100/80">{dict.in}</p>
              <p className="font-mono-num font-bold text-amber-300 text-sm mt-0.5">
                {formatMoney(totalIncome, lang, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-100/80">{dict.out}</p>
              <p className="font-mono-num font-bold text-rose-200 text-sm mt-0.5">
                {formatMoney(totalExpense, lang, currency)}
              </p>
            </div>
          </div>

          {monthlyBudget > 0 && (
            <div className="mt-4 pt-3 border-t border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-emerald-50/90">
                  {isOverBudget ? dict.budgetOver : dict.budgetOf}
                </span>
                <span className="font-mono-num font-semibold">
                  {formatMoney(monthExpense, lang, currency)} / {formatMoney(monthlyBudget, lang, currency)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-black/25 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isOverBudget ? 'bg-rose-400' : budgetRatio > 80 ? 'bg-amber-300' : 'bg-emerald-300'
                  }`}
                  style={{ width: `${budgetRatio}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/10">
            <button
              type="button"
              onClick={() => setTxType('income')}
              className={`min-h-[44px] rounded-lg font-semibold text-sm transition whitespace-nowrap ${
                txType === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {dict.in}
            </button>
            <button
              type="button"
              onClick={() => setTxType('expense')}
              className={`min-h-[44px] rounded-lg font-semibold text-sm transition whitespace-nowrap ${
                txType === 'expense'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {dict.out}
            </button>
          </div>

          <div>
            <label
              htmlFor="tx-amount"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {dict.amount}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 font-bold text-base pointer-events-none">
                {curMeta.sym}
              </span>
              <input
                ref={amountInputRef}
                id="tx-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  if (amountErr) setAmountErr('');
                }}
                className="w-full h-14 pl-14 pr-4 rounded-xl text-2xl font-bold font-mono-num bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/15 focus:border-emerald-500 focus:outline-none transition"
              />
            </div>
            {amountErr && <p className="mt-1.5 text-xs font-semibold text-rose-500">{amountErr}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tx-category"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {dict.cat}
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 focus:border-emerald-500 focus:outline-none font-medium text-sm"
              >
                {categories.map((c) => (
                  <option key={c.k} value={c.k}>
                    {c.n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {dict.date}
              </label>
              <input
                id="tx-date"
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/15 focus:border-emerald-500 focus:outline-none font-medium text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tx-note"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {dict.note}
            </label>
            <input
              id="tx-note"
              type="text"
              maxLength={80}
              placeholder="—"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full h-12 px-3 rounded-xl bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/15 focus:border-emerald-500 focus:outline-none text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm active:scale-[0.98] transition"
            >
              {editingTx ? dict.upd : dict.save}
            </button>
            {editingTx && (
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold text-sm active:scale-95 transition"
              >
                {dict.cancel}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Right column: Search, Filter & Transaction List */}
      <div className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-bold text-base text-slate-900 dark:text-white">{dict.history}</h2>
          <span className="font-mono-num text-xs font-medium text-slate-500 dark:text-slate-400">
            {filteredTransactions.length} {dict.txCountLabel}
          </span>
        </div>

        {/* Search + Filter bar */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={dict.searchPlaceholder}
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:outline-none text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={dict.cancel}
                className="w-8 h-8 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shrink-0">
            {(['all', 'income', 'expense'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterType(mode)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  filterType === mode
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'all' ? dict.filterAll : mode === 'income' ? dict.min : dict.mout}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        {filteredTransactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center text-sm font-medium text-slate-400 dark:text-slate-500">
            {transactions.length === 0 ? dict.empty : dict.emptyFiltered}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/10 overflow-hidden">
            {filteredTransactions.map((tx) => {
              const isIn = tx.type === 'income';
              const catLabel = getCategoryLabel(tx.type, tx.category, lang);
              return (
                <div
                  key={tx.id}
                  className="p-3.5 sm:px-4 flex items-center gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isIn
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                        : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                    }`}
                  >
                    {isIn ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {catLabel}
                      {tx.note ? (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          · {tx.note}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDateLong(tx.date, lang)}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono-num font-bold text-sm ${
                        isIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {isIn ? '+' : '−'}
                      {formatMoney(tx.amount, lang, currency)}
                    </p>
                    <div className="flex items-center justify-end gap-1 mt-1">
                      <button
                        type="button"
                        onClick={() => onStartEdit(tx)}
                        aria-label={dict.edit}
                        className="min-w-[36px] min-h-[36px] px-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center gap-1 text-xs font-medium transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{dict.edit}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(tx)}
                        aria-label={dict.del}
                        className="min-w-[36px] min-h-[36px] px-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center gap-1 text-xs font-medium transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{dict.del}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
