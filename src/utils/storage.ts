import type { AppSettings, Transaction } from '../types/finance';

const TX_KEY = 'dompetku_transactions_v1';
const SETTINGS_KEY = 'dompetku_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  lang: 'id',
  currency: null,
  theme: 'auto',
  monthlyBudget: 0,
  reminder: { on: false, time: '20:00' },
  consent: null,
  analytics: false,
  haptics: true,
};

function createSeedTransactions(): Transaction[] {
  const now = new Date();
  const mk = (day: number) => Date.UTC(now.getFullYear(), now.getMonth(), day, 12, 0, 0);
  return [
    {
      id: 1,
      type: 'income',
      amount: 8000000,
      category: 'salary',
      date: mk(1),
      note: 'Gaji Bulanan',
      createdAt: new Date(mk(1)).toISOString(),
    },
    {
      id: 2,
      type: 'expense',
      amount: 125000,
      category: 'food',
      date: mk(2),
      note: 'Makan siang',
      createdAt: new Date(mk(2)).toISOString(),
    },
    {
      id: 3,
      type: 'expense',
      amount: 60000,
      category: 'transport',
      date: mk(3),
      note: 'Transportasi harian',
      createdAt: new Date(mk(3)).toISOString(),
    },
  ];
}

export function loadTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(TX_KEY);
    if (raw === null) {
      const seed = createSeedTransactions();
      saveTransactions(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Transaction =>
        item &&
        typeof item.id === 'number' &&
        (item.type === 'income' || item.type === 'expense') &&
        typeof item.amount === 'number' &&
        typeof item.category === 'string' &&
        typeof item.date === 'number'
    );
  } catch {
    return createSeedTransactions();
  }
}

export function saveTransactions(txs: Transaction[]): void {
  try {
    localStorage.setItem(TX_KEY, JSON.stringify(txs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      reminder: {
        ...DEFAULT_SETTINGS.reminder,
        ...(parsed.reminder || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
