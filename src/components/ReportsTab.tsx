// src/components/ReportsTab.tsx
import React, { useMemo, useState } from "react";

export interface ReportTransaction {
  id: string;
  date: string; // ISO string
  type: "income" | "expense";
  category: string;
  amount: number;
  note?: string;
}

export interface ReportsTabProps {
  transactions?: ReportTransaction[];
}

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function ReportsTab({ transactions = [] }: ReportsTabProps) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const filtered = useMemo(
    () => transactions.filter((t) => !month || t.date.slice(0, 7) === month),
    [transactions, month]
  );

  const totalIncome = useMemo(
    () => filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0),
    [filtered]
  );

  const totalExpense = useMemo(
    () => filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0),
    [filtered]
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filtered) {
      if (t.type !== "expense") continue;
      map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const balance = totalIncome - totalExpense;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Laporan</h2>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="border rounded px-2 py-1 text-sm"
          aria-label="Pilih bulan"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Pemasukan</div>
          <div className="font-semibold text-green-600">{rupiah.format(totalIncome)}</div>
        </div>
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Pengeluaran</div>
          <div className="font-semibold text-red-600">{rupiah.format(totalExpense)}</div>
        </div>
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Saldo</div>
          <div className="font-semibold">{rupiah.format(balance)}</div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium mb-2">Pengeluaran per Kategori</h3>
        {byCategory.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada pengeluaran pada bulan ini.</p>
        ) : (
          <ul className="space-y-1">
            {byCategory.map(([category, amount]) => (
              <li key={category} className="flex justify-between text-sm border-b py-1">
                <span>{category}</span>
                <span>{rupiah.format(amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium mb-2">Transaksi ({filtered.length})</h3>
        {filtered.length === 0 ? (
          <p className="text-sm opacity-70">Tidak ada transaksi.</p>
        ) : (
          <ul className="space-y-1">
            {filtered.map((t) => (
              <li key={t.id} className="flex justify-between text-sm border-b py-1">
                <span>
                  {t.date.slice(0, 10)} · {t.category}
                  {t.note ? ` · ${t.note}` : ""}
                </span>
                <span className={t.type === "income" ? "text-green-600" : "text-red-600"}>
                  {t.type === "income" ? "+" : "-"}
                  {rupiah.format(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default ReportsTab;


// .github/workflows/build-apk.yml
name: Build Dompetku APK

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 21

      - name: Install dependencies
        run: npm install --legacy-peer-deps

      - name: Type check (optional, catches missing exports early)
        run: npx tsc --noEmit || true

      - name: Build web bundle
        run: npm run build

      - name: Sync Capacitor Android
        run: npx cap sync android

      - name: Build APK
        run: |
          cd android
          chmod +x ./gradlew
          ./gradlew assembleDebug

      - uses: actions/upload-artifact@v4
        with:
          name: dompetku-debug-apk
          path: android/app/build/outputs/apk/debug/*.apk
