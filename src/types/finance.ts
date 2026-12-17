export type LanguageCode = 'id' | 'en' | 'ja' | 'de' | 'fr' | 'es' | 'pt-BR';

export type TransactionType = 'income' | 'expense';

export type ThemeMode = 'light' | 'dark' | 'auto';

export type PeriodMode = 'monthly' | 'yearly';

export type ActiveTab = 0 | 1 | 2;

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number; // stored in minor units (e.g., cents for USD, whole units for IDR/JPY)
  category: string;
  date: number; // UTC timestamp at 12:00:00
  note: string;
  createdAt: string;
}

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  cur: string;
  locale: string;
  dec: number;
}

export interface CurrencyMeta {
  code: string;
  sym: string;
  locale: string;
  dec: number;
}

export interface CategoryItem {
  k: string;
  n: string;
}

export interface ReminderSettings {
  on: boolean;
  time: string;
}

export interface AppSettings {
  lang: LanguageCode;
  currency: string | null;
  theme: ThemeMode;
  monthlyBudget: number; // minor units, 0 = disabled
  reminder: ReminderSettings;
  consent: boolean | null;
  analytics: boolean;
  haptics: boolean;
}
