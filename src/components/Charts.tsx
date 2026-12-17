import React, { useState } from 'react';
import type { I18nDict } from '../data/i18n';
import type { LanguageCode } from '../types/finance';
import { formatMoney } from '../utils/format';

interface FlowDatum {
  label: string;
  income: number;
  expense: number;
}

interface CashFlowChartProps {
  data: FlowDatum[];
  lang: LanguageCode;
  currency: string | null;
  dict: I18nDict;
}

export const CashFlowChart: React.FC<CashFlowChartProps> = ({ data, lang, currency, dict }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.income, d.expense)));
  const activeItem = activeIdx !== null ? data[activeIdx] : null;

  // Show fewer X labels when showing 28-31 days so labels never collide
  const labelStep = data.length > 15 ? 5 : 1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
            {dict.in}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
            {dict.out}
          </span>
        </div>
        {activeItem && (
          <div className="font-mono-num text-xs text-slate-700 dark:text-slate-200">
            <span className="font-semibold">{activeItem.label}</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              +{formatMoney(activeItem.income, lang, currency)}
            </span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="text-rose-500">
              -{formatMoney(activeItem.expense, lang, currency)}
            </span>
          </div>
        )}
      </div>

      <div className="relative h-52 w-full select-none">
        <svg viewBox="0 0 640 200" className="w-full h-full overflow-visible" role="img" aria-label={dict.flow}>
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = 172 - ratio * 150;
            return (
              <line
                key={ratio}
                x1="0"
                y1={y}
                x2="640"
                y2={y}
                className="stroke-slate-200 dark:stroke-white/10"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}
          <line x1="0" y1="172" x2="640" y2="172" className="stroke-slate-300 dark:stroke-white/15" strokeWidth="1" />

          {data.map((item, idx) => {
            const slotW = 640 / Math.max(1, data.length);
            const barW = Math.max(3, Math.min(16, slotW * 0.34));
            const cx = idx * slotW + slotW / 2;
            const hIn = item.income > 0 ? Math.max(3, (item.income / maxVal) * 148) : 0;
            const hOut = item.expense > 0 ? Math.max(3, (item.expense / maxVal) * 148) : 0;
            const isSelected = activeIdx === idx;
            const showLabel = idx === 0 || idx === data.length - 1 || (idx + 1) % labelStep === 0;

            return (
              <g
                key={item.label + idx}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx(isSelected ? null : idx)}
              >
                <rect
                  x={idx * slotW}
                  y="10"
                  width={slotW}
                  height="175"
                  fill={isSelected ? 'rgba(16, 185, 129, 0.08)' : 'transparent'}
                  rx="4"
                />
                {hIn > 0 && (
                  <rect
                    x={cx - barW - 1}
                    y={172 - hIn}
                    width={barW}
                    height={hIn}
                    rx="3"
                    className="fill-emerald-500 transition-opacity"
                    opacity={activeIdx === null || isSelected ? 1 : 0.45}
                  />
                )}
                {hOut > 0 && (
                  <rect
                    x={cx + 1}
                    y={172 - hOut}
                    width={barW}
                    height={hOut}
                    rx="3"
                    className="fill-rose-500 transition-opacity"
                    opacity={activeIdx === null || isSelected ? 1 : 0.45}
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y="192"
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-medium"
                  >
                    {item.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface CategoryDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface CategoryDonutChartProps {
  items: CategoryDatum[];
  total: number;
  lang: LanguageCode;
  currency: string | null;
  emptyLabel: string;
  totalLabel: string;
}

const SLICE_PALETTE = [
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#f43f5e',
  '#8b5cf6',
  '#06b6d4',
  '#f97316',
  '#84cc16',
];

export function getSliceColor(idx: number): string {
  return SLICE_PALETTE[idx % SLICE_PALETTE.length];
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  items,
  total,
  lang,
  currency,
  emptyLabel,
  totalLabel,
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (!items.length || total <= 0) {
    return (
      <div className="h-56 flex items-center justify-center text-center text-sm font-medium text-slate-400 dark:text-slate-500 px-6">
        {emptyLabel}
      </div>
    );
  }

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  const selectedItem = items.find((i) => i.key === selectedKey) || null;
  const centerTitle = selectedItem ? selectedItem.label : totalLabel;
  const centerAmount = selectedItem ? selectedItem.value : total;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <svg viewBox="0 0 168 168" className="w-full h-full -rotate-90" role="img" aria-label={totalLabel}>
          <circle
            cx="84"
            cy="84"
            r={radius}
            fill="none"
            className="stroke-slate-100 dark:stroke-white/10"
            strokeWidth="22"
          />
          {items.map((item) => {
            const pct = item.value / total;
            const dash = pct * circumference;
            const gap = circumference - dash;
            const offset = -accumulated * circumference;
            accumulated += pct;
            const isActive = selectedKey === null || selectedKey === item.key;

            return (
              <circle
                key={item.key}
                cx="84"
                cy="84"
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={selectedKey === item.key ? 25 : 22}
                strokeDasharray={`${Math.max(0, dash - 1.5)} ${gap + 1.5}`}
                strokeDashoffset={offset}
                opacity={isActive ? 1 : 0.35}
                className="cursor-pointer transition-all duration-150"
                onClick={() => setSelectedKey(selectedKey === item.key ? null : item.key)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
            {centerTitle}
          </span>
          <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate max-w-full">
            {formatMoney(centerAmount, lang, currency)}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {items.map((item) => {
          const pct = Math.round((item.value / total) * 100);
          const isSelected = selectedKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedKey(isSelected ? null : item.key)}
              className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition ${
                isSelected
                  ? 'bg-slate-100 dark:bg-white/10'
                  : 'hover:bg-slate-50 dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono-num text-xs">
                <span className="text-slate-500 dark:text-slate-400">{pct}%</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatMoney(item.value, lang, currency)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
