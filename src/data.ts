import { CURRENCY_AR_SHORT, getSavedLang, type Lang } from "./i18n";

export type BuiltInCatKey =
  | "Groceries"
  | "Transport"
  | "Dining"
  | "Utilities"
  | "Bills"
  | "Health"
  | "Shopping"
  | "Entertainment"
  | "Rent";

export type CatKey = BuiltInCatKey | (string & {});

export type Currency = {
  code: string;
  name: string;
  symbol: string;
  flag: string;
};

export const CURRENCIES: Currency[] = [
  { code: "EGP", name: "Egyptian Pound", symbol: "E£", flag: "EG" },
  { code: "SAR", name: "Saudi Riyal", symbol: "SR", flag: "SA" },
  { code: "AED", name: "UAE Dirham", symbol: "AED", flag: "AE" },
  { code: "USD", name: "US Dollar", symbol: "$", flag: "US" },
  { code: "EUR", name: "Euro", symbol: "€", flag: "EU" },
];

export type CatBadgeStyle = { bg: string; fg: string; dot: string };

export const CAT_STYLE: Record<BuiltInCatKey, CatBadgeStyle> = {
  Groceries: { bg: "#E8F5E9", fg: "#1B5E20", dot: "#43A047" },
  Transport: { bg: "#E3F2FD", fg: "#0D47A1", dot: "#1E88E5" },
  Dining: { bg: "#FFF3E0", fg: "#E65100", dot: "#FB8C00" },
  Utilities: { bg: "#F3E5F5", fg: "#6A1B9A", dot: "#8E24AA" },
  Bills: { bg: "#E8EAF6", fg: "#283593", dot: "#3949AB" },
  Health: { bg: "#FFEBEE", fg: "#B71C1C", dot: "#E53935" },
  Shopping: { bg: "#E0F7FA", fg: "#006064", dot: "#00ACC1" },
  Entertainment: { bg: "#FCE4EC", fg: "#880E4F", dot: "#D81B60" },
  Rent: { bg: "#ECEFF1", fg: "#37474F", dot: "#607D8B" },
};

const CUSTOM_CAT_PALETTE: CatBadgeStyle[] = [
  { bg: "#E0F2F1", fg: "#004D40", dot: "#00897B" },
  { bg: "#FFF8E1", fg: "#FF6F00", dot: "#FFB300" },
  { bg: "#F1F8E9", fg: "#33691E", dot: "#7CB342" },
  { bg: "#EDE7F6", fg: "#4527A0", dot: "#5E35B1" },
  { bg: "#FBE9E7", fg: "#BF360C", dot: "#F4511E" },
  { bg: "#E1F5FE", fg: "#01579B", dot: "#039BE5" },
];

export function getCatStyle(cat: string): CatBadgeStyle {
  if (Object.prototype.hasOwnProperty.call(CAT_STYLE, cat)) {
    return CAT_STYLE[cat as BuiltInCatKey];
  }
  const normalized = cat.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_CAT_PALETTE[hash % CUSTOM_CAT_PALETTE.length];
}

export function normalizeCatName(
  raw: string,
  existingCats: readonly string[] = [],
): CatKey {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "Groceries";
  const lower = cleaned.toLowerCase();

  for (const builtIn of Object.keys(CAT_STYLE) as BuiltInCatKey[]) {
    if (builtIn.toLowerCase() === lower) return builtIn;
  }
  for (const existing of existingCats) {
    if (existing.trim().toLowerCase() === lower) return existing;
  }
  return cleaned;
}

export type Tx = {
  id: number;
  date: string;
  cat: CatKey;
  amount: number;
  desc: string;
  pending?: boolean;
};

export type IncomeItem = {
  id: number;
  src: string;
  date: string;
  amount: number;
};

export type BudgetItem = {
  cat: CatKey;
  limit: number;
};

export type SavingsGoal = {
  id: number;
  name: string;
  target: number;
  saved: number;
};

export type LedgerData = {
  currency: string;
  rollover: number;
  transactions: Tx[];
  income: IncomeItem[];
  budgets: BudgetItem[];
  goals: SavingsGoal[];
  webUrl?: string;
};

export const EMPTY_LEDGER: LedgerData = {
  currency: "EGP",
  rollover: 0,
  transactions: [],
  income: [],
  budgets: [],
  goals: [],
};

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export type AppSettings = {
  offline: boolean;
  alerts: boolean;
  weekly: boolean;
  round: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  offline: true,
  alerts: true,
  weekly: false,
  round: false,
};

const SETTINGS_STORAGE_KEY = "keep_settings_v1";

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      offline:
        typeof parsed.offline === "boolean"
          ? parsed.offline
          : DEFAULT_SETTINGS.offline,
      alerts:
        typeof parsed.alerts === "boolean"
          ? parsed.alerts
          : DEFAULT_SETTINGS.alerts,
      weekly:
        typeof parsed.weekly === "boolean"
          ? parsed.weekly
          : DEFAULT_SETTINGS.weekly,
      round:
        typeof parsed.round === "boolean"
          ? parsed.round
          : DEFAULT_SETTINGS.round,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveAppSettings(next: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export const fmt = (
  n: number,
  code = "EGP",
  dec?: boolean,
  lang: Lang = getSavedLang(),
) => {
  const useDecimals = dec ?? !loadAppSettings().round;
  const upper = code.toUpperCase();
  const v = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: useDecimals && n % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: useDecimals ? 2 : 0,
  });

  if (lang === "ar") {
    const unit = CURRENCY_AR_SHORT[upper] ?? upper;
    return upper === "USD" || upper === "EUR"
      ? `${unit}${v}`
      : `${v}\u202F${unit}`;
  }

  const c = CURRENCIES.find((x) => x.code === upper) ?? {
    code: upper,
    name: upper,
    symbol: upper,
    flag: "",
  };
  return `${c.symbol}${c.symbol.length > 1 ? "\u202F" : ""}${v}`;
};

export const dayLabel = (iso: string, lang: Lang = getSavedLang()) =>
  new Date(iso + "T00:00:00").toLocaleDateString(
    lang === "ar" ? "ar-EG-u-nu-latn" : "en-US",
    {
      weekday: "short",
      day: "numeric",
      month: "short",
    },
  );

let lastGeneratedId = 0;

export function nextId(): number {
  const now = Date.now();
  lastGeneratedId = now > lastGeneratedId ? now : lastGeneratedId + 1;
  return lastGeneratedId;
}