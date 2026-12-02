import React, { createContext, useContext, useEffect, useState } from "react";
import type { BuiltInCatKey, CatKey } from "./data";

export type Lang = "en" | "ar";

const LANG_STORAGE_KEY = "keep_lang_v1";

export function getSavedLang(): Lang {
  return localStorage.getItem(LANG_STORAGE_KEY) === "ar" ? "ar" : "en";
}

export const CURRENCY_AR_SHORT: Record<string, string> = {
  EGP: "ج.م",
  SAR: "ر.س",
  AED: "د.إ",
  USD: "$",
  EUR: "€",
};

export const CURRENCY_AR_NAME: Record<string, string> = {
  EGP: "جنيه مصري",
  SAR: "ريال سعودي",
  AED: "درهم إماراتي",
  USD: "دولار أمريكي",
  EUR: "يورو",
};

export function currencyLabel(code: string, lang: Lang): string {
  const upper = code.toUpperCase();
  if (lang === "ar") {
    return CURRENCY_AR_SHORT[upper] ?? upper;
  }
  return upper;
}

export const CAT_AR: Record<BuiltInCatKey, string> = {
  Groceries: "البقالة",
  Transport: "المواصلات",
  Dining: "المطاعم",
  Utilities: "المرافق",
  Bills: "الفواتير",
  Health: "الصحة",
  Shopping: "التسوق",
  Entertainment: "الترفيه",
  Rent: "الإيجار",
};

export function catLabel(cat: CatKey, lang: Lang): string {
  if (lang !== "ar") return cat;
  return Object.prototype.hasOwnProperty.call(CAT_AR, cat)
    ? CAT_AR[cat as BuiltInCatKey]
    : cat;
}

export const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

interface I18nContextValue {
  lang: Lang;
  isAr: boolean;
  setLang: (next: Lang) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  isAr: false,
  setLang: () => {},
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(getSavedLang);

  const setLang = (next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_STORAGE_KEY, next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, isAr: lang === "ar", setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
