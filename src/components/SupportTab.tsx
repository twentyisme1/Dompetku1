import React from 'react';
import { ExternalLink, Heart, Mail } from 'lucide-react';
import type { I18nDict } from '../data/i18n';

interface SupportTabProps {
  dict: I18nDict;
}

export const SupportTab: React.FC<SupportTabProps> = ({ dict }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <div className="rounded-2xl p-6 bg-gradient-to-br from-amber-400 via-yellow-400 to-amber-500 text-slate-900 shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-slate-900/10 flex items-center justify-center mb-4">
            <Heart className="w-6 h-6 fill-slate-900 text-slate-900" />
          </div>
          <h2 className="text-2xl font-extrabold leading-tight text-balance">{dict.supT}</h2>
          <p className="mt-2 text-sm font-medium text-slate-900/80 leading-relaxed">{dict.supD}</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5">
          <h3 className="font-bold text-base text-slate-900 dark:text-white">{dict.donate}</h3>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10 text-sm">
            <div className="flex justify-between gap-3 py-3">
              <span className="font-medium text-slate-500 dark:text-slate-400">{dict.bank}</span>
              <span className="font-bold text-slate-900 dark:text-white">Ardy Rizky</span>
            </div>
            <div className="flex justify-between gap-3 py-3">
              <span className="font-medium text-slate-500 dark:text-slate-400">{dict.insta}</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">@ar.biesch</span>
            </div>
            <div className="flex justify-between gap-3 py-3">
              <span className="font-medium text-slate-500 dark:text-slate-400">{dict.email}</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 break-all">
                ardirizky.biesch@gmail.com
              </span>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {dict.supNote}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-6 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-lg text-slate-900 dark:text-white">{dict.collab}</h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {dict.collabD}
          </p>
          <div className="mt-6 grid gap-3">
            <a
              href="mailto:ardirizky.biesch@gmail.com?subject=Dompetku%20-%20Kerja%20Sama"
              className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-sm"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{dict.btnEmail}</span>
            </a>
            <a
              href="mailto:ardirizky.biesch@gmail.com?subject=Dompetku%20-%20Endorse"
              className="min-h-[48px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{dict.btnEnd}</span>
            </a>
            <a
              href="https://instagram.com/ar.biesch"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>{dict.btnInsta}</span>
            </a>
          </div>
        </div>
        <p className="mt-6 pt-4 border-t border-slate-100 dark:border-white/10 text-center text-xs text-slate-400">
          Dompetku · App by Ardy Rizky
        </p>
      </div>
    </div>
  );
};
