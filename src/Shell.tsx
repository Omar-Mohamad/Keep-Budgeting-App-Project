import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  PieChart,
  Wallet,
  Sparkles,
  Settings,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertCircle,
  LogOut,
  Search,
  Bell,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

import {
  CURRENCY_AR_NAME,
  MONTHS_AR,
  catLabel,
  currencyLabel,
  useI18n,
} from "./i18n";

import {
  EMPTY_LEDGER,
  MONTHS,
  dayLabel,
  fmt,
  getCatStyle,
  type CatKey,
  type LedgerData,
} from "./data";

import { Logo, cx } from "./ui";

export type Page =
  | "dashboard"
  | "transactions"
  | "budgets"
  | "savings"
  | "insights"
  | "settings";

export type Sync = "synced" | "syncing" | "offline" | "flushing" | "error";

export interface UserProfile {
  name?: string;
  email?: string;
}

export interface FocusedTx {
  kind: "spend" | "income";
  id: number;
  nonce: number;
}

interface LayoutProps {
  page: Page;
  go: (page: Page) => void;
  sync: Sync;
  queued?: number;
  code: string;
  year?: number;
  availableYears?: number[];
  onChangeYear?: (year: number) => void;
  availableCurrencies?: string[];
  onChangeCurrency?: (currency: string) => void;
  ledger?: LedgerData;
  alertsEnabled?: boolean;
  onLogout: () => void;
  onRetrySync?: () => void;
  onSelectSearchHit?: (target: FocusedTx) => void;
  user?: UserProfile;
  children: React.ReactNode;
}

interface SearchHit {
  id: string;
  rawId: number;
  kind: "spend" | "income";
  title: string;
  subtitle: string;
  date: string;
  amount: number;
  cat?: CatKey;
}

interface BudgetAlert {
  cat: CatKey;
  spent: number;
  limit: number;
  pct: number;
  exceeded: boolean;
}

const FULL_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const NAV_ITEMS: { id: Page; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "transactions", label: "Transactions", icon: ArrowLeftRight },
  { id: "budgets", label: "Budgets", icon: PieChart },
  { id: "savings", label: "Savings", icon: Wallet },
  { id: "insights", label: "Insights", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
];

const FALLBACK_CAT_STYLE = { bg: "#F1F3F4", fg: "#202124", dot: "#607D8B" };

export function Layout({
  page,
  go,
  sync,
  queued = 0,
  code,
  year = 2026,
  availableYears = [2026, 2027],
  onChangeYear,
  availableCurrencies = [code],
  onChangeCurrency,
  ledger = EMPTY_LEDGER,
  alertsEnabled = true,
  onLogout,
  onRetrySync,
  onSelectSearchHit,
  user,
  children,
}: LayoutProps) {
  const { lang, isAr } = useI18n();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const alertsContainerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const navLabels: Record<Page, string> = isAr
    ? {
        dashboard: "لوحة التحكم",
        transactions: "المعاملات",
        budgets: "الميزانيات",
        savings: "المدخرات",
        insights: "التحليلات",
        settings: "الإعدادات",
      }
    : {
        dashboard: "Dashboard",
        transactions: "Transactions",
        budgets: "Budgets",
        savings: "Savings",
        insights: "Insights",
        settings: "Settings",
      };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAlertsOpen(false);
        if (window.innerWidth < 768) {
          setMobileSearchOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 20);
        } else {
          setSearchOpen(true);
          desktopInputRef.current?.focus();
        }
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileSearchOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setSearchOpen(false);
      }
      if (
        alertsContainerRef.current &&
        !alertsContainerRef.current.contains(target)
      ) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const transactions = Array.isArray(ledger?.transactions)
    ? ledger.transactions
    : [];
  const incomeList = Array.isArray(ledger?.income) ? ledger.income : [];
  const budgetsList = Array.isArray(ledger?.budgets) ? ledger.budgets : [];

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { items: [] as SearchHit[], total: 0 };

    const hits: SearchHit[] = [];

    for (const t of transactions) {
      if (!t || typeof t.date !== "string") continue;
      const monthIdx = Math.max(0, (parseInt(t.date.slice(5, 7), 10) || 1) - 1);
      const haystack = [
        t.desc,
        t.cat,
        catLabel(t.cat, "ar"),
        t.date,
        dayLabel(t.date, "en"),
        dayLabel(t.date, "ar"),
        MONTHS[monthIdx] ?? "",
        FULL_MONTHS[monthIdx] ?? "",
        MONTHS_AR[monthIdx] ?? "",
        String(t.amount),
      ]
        .join(" ")
        .toLowerCase();

      if (haystack.includes(q)) {
        hits.push({
          id: `spend-${t.id}`,
          rawId: t.id,
          kind: "spend",
          title: t.desc,
          subtitle: `${catLabel(t.cat, lang)} · ${dayLabel(t.date, lang)}`,
          date: t.date,
          amount: t.amount,
          cat: t.cat,
        });
      }
    }

    for (const inc of incomeList) {
      if (!inc || typeof inc.date !== "string") continue;
      const monthIdx = Math.max(
        0,
        (parseInt(inc.date.slice(5, 7), 10) || 1) - 1,
      );
      const haystack = [
        inc.src,
        "income",
        "دخل",
        inc.date,
        dayLabel(inc.date, "en"),
        dayLabel(inc.date, "ar"),
        MONTHS[monthIdx] ?? "",
        FULL_MONTHS[monthIdx] ?? "",
        MONTHS_AR[monthIdx] ?? "",
        String(inc.amount),
      ]
        .join(" ")
        .toLowerCase();

      if (haystack.includes(q)) {
        hits.push({
          id: `income-${inc.id}`,
          rawId: inc.id,
          kind: "income",
          title: inc.src,
          subtitle: `${isAr ? "دخل" : "Income"} · ${dayLabel(inc.date, lang)}`,
          date: inc.date,
          amount: inc.amount,
        });
      }
    }

    hits.sort((a, b) => b.date.localeCompare(a.date));
    return { items: hits.slice(0, 10), total: hits.length };
  }, [incomeList, transactions, query, lang, isAr]);

  const budgetAlerts = useMemo<BudgetAlert[]>(() => {
    if (!alertsEnabled) return [];
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const spentByCat: Partial<Record<CatKey, number>> = {};

    for (const tx of transactions) {
      if (typeof tx?.date === "string" && tx.date.startsWith(monthPrefix)) {
        spentByCat[tx.cat] =
          (spentByCat[tx.cat] ?? 0) + (Number(tx.amount) || 0);
      }
    }

    return budgetsList
      .filter((b) => b && Number(b.limit) > 0)
      .map((b) => {
        const limit = Number(b.limit) || 0;
        const spent = spentByCat[b.cat] ?? 0;
        const pct = Math.round((spent / limit) * 100);
        return {
          cat: b.cat,
          spent,
          limit,
          pct,
          exceeded: spent > limit,
        };
      })
      .filter((item) => item.pct >= 80)
      .sort((a, b) => {
        if (a.exceeded !== b.exceeded) return a.exceeded ? -1 : 1;
        return b.pct - a.pct;
      });
  }, [alertsEnabled, budgetsList, transactions]);

  const hasExceededAlert = budgetAlerts.some((a) => a.exceeded);

  const handleSelectHit = (hit: SearchHit) => {
    setSearchOpen(false);
    setMobileSearchOpen(false);
    onSelectSearchHit?.({
      kind: hit.kind,
      id: hit.rawId,
      nonce: Date.now(),
    });
    go("transactions");
  };

  const renderSearchDropdown = () => {
    if (!query.trim()) return null;
    return (
      <div className="mt-2 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-slate-50/80 px-3.5 py-2 text-[11px] font-medium text-ink/55">
          <span>
            {searchResults.total === 0
              ? isAr
                ? "لا توجد نتائج مطابقة"
                : "No matching entries"
              : isAr
                ? `${searchResults.total} ${searchResults.total === 1 ? "نتيجة" : "نتائج"} في سجل ${year}`
                : `${searchResults.total} ${searchResults.total === 1 ? "match" : "matches"} in ${year} ledger`}
          </span>
        </div>

        {searchResults.items.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-ink/50">
            {isAr
              ? `لم تطابق أي معاملات أو دخل "${query.trim()}".`
              : `No transactions or income matched “${query.trim()}”.`}
          </div>
        ) : (
          <div className="max-h-80 divide-y divide-black/[0.05] overflow-y-auto">
            {searchResults.items.map((hit) => {
              const style = hit.cat ? getCatStyle(hit.cat) : null;
              return (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => handleSelectHit(hit)}
                  className="flex w-full items-center gap-3 px-3.5 py-2.5 text-start transition hover:bg-slate-bg/70 cursor-pointer"
                >
                  <div
                    style={
                      style
                        ? { backgroundColor: style.bg, color: style.fg }
                        : undefined
                    }
                    className={cx(
                      "grid size-8 shrink-0 place-items-center rounded-xl",
                      !style && "bg-income-bg text-income",
                    )}
                  >
                    {hit.kind === "income" ? (
                      <ArrowDownLeft size={15} />
                    ) : (
                      <ArrowUpRight size={15} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-ink">
                      {hit.title}
                    </div>
                    <div className="truncate text-[11px] text-ink/50">
                      {hit.subtitle}
                    </div>
                  </div>

                  <span
                    className={cx(
                      "num shrink-0 text-xs font-semibold",
                      hit.kind === "income" ? "text-income" : "text-spend",
                    )}
                  >
                    {hit.kind === "income" ? "+" : "−"}
                    {fmt(hit.amount, code, undefined, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderSyncBadge = () => {
    switch (sync) {
      case "synced":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            <Cloud size={13} />
            <span className="hidden sm:inline">
              {isAr ? "متزامن مع OneDrive" : "OneDrive Synced"}
            </span>
            <span className="sm:hidden">{isAr ? "متزامن" : "Synced"}</span>
          </span>
        );
      case "syncing":
      case "flushing":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
            <RefreshCw size={13} className="animate-spin" />
            {sync === "flushing"
              ? isAr
                ? `جارٍ المزامنة (${queued})…`
                : `Syncing (${queued})…`
              : isAr
                ? "جارٍ المزامنة…"
                : "Syncing…"}
          </span>
        );
      case "offline":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
            <CloudOff size={13} />{" "}
            {isAr ? `غير متصل (${queued})` : `Offline (${queued})`}
          </span>
        );
      case "error":
        return (
          <button
            type="button"
            onClick={onRetrySync}
            title={
              isAr
                ? "انقر لإعادة محاولة المزامنة مع OneDrive"
                : "Click to retry syncing with OneDrive"
            }
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.98]"
          >
            <AlertCircle size={13} />
            <span>{isAr ? "إعادة المحاولة" : "Retry"}</span>
          </button>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-e border-slate-200 bg-white px-4 py-6">
        <button
          type="button"
          onClick={() => go("dashboard")}
          aria-label={isAr ? "الانتقال إلى لوحة التحكم" : "Go to Dashboard"}
          className="group flex items-center gap-3 rounded-xl text-start transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 cursor-pointer"
        >
          <div className="px-2 mb-8">
            <Logo
              size={36}
              subtitle={isAr ? "دفتر OneDrive" : "OneDrive Ledger"}
            />
          </div>
        </button>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                onClick={() => go(id)}
                className={cx(
                  "w-full cursor-pointer flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon size={18} />
                {navLabels[id] ?? label}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-100 space-y-3">
          {user && (
            <div className="px-2">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.name || (isAr ? "حساب Microsoft" : "Microsoft Account")}
              </div>
              {user.email && (
                <div className="text-[11px] text-slate-400 truncate">
                  {user.email}
                </div>
              )}
            </div>
          )}
          <button
            onClick={onLogout}
            className="w-full cursor-pointer flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-600 transition"
          >
            <LogOut size={15} />
            {isAr ? "تسجيل الخروج" : "Sign out"}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:ps-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => go("dashboard")}
                aria-label={
                  isAr ? "الانتقال إلى لوحة التحكم" : "Go to Dashboard"
                }
                className="group flex items-center gap-3 rounded-xl text-start transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 cursor-pointer"
              >
                <div className="lg:hidden">
                  <Logo size={28} />
                </div>
              </button>

              <div className="hidden lg:block text-sm font-medium text-slate-500">
                {navLabels[page]}
              </div>
            </div>

            {/* Desktop Global Search */}
            <div
              ref={searchContainerRef}
              className="relative hidden flex-1 max-w-md md:block"
            >
              <div className="flex h-9 items-center gap-2 rounded-xl border border-black/[0.08] bg-slate-bg/80 px-3 transition focus-within:border-ink focus-within:bg-white">
                <Search size={14} className="shrink-0 text-ink/45" />
                <input
                  ref={desktopInputRef}
                  type="text"
                  value={query}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder={
                    isAr
                      ? "ابحث في المعاملات أو الفئات أو الأشهر…"
                      : "Search transactions, categories, months…"
                  }
                  className="w-full bg-transparent text-xs text-ink placeholder:text-ink/45 outline-none"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={isAr ? "مسح البحث" : "Clear search"}
                    className="grid size-5 place-items-center rounded-md text-ink/45 hover:bg-black/5 hover:text-ink"
                  >
                    <X size={12} />
                  </button>
                ) : (
                  <kbd
                    dir="ltr"
                    className="hidden rounded border border-black/10 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink/45 xl:inline"
                  >
                    Ctrl+K
                  </kbd>
                )}
              </div>

              {searchOpen && query.trim().length > 0 && (
                <div className="absolute inset-x-0 top-full z-50">
                  {renderSearchDropdown()}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Mobile Search Trigger */}
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen(false);
                  setMobileSearchOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setTimeout(() => mobileInputRef.current?.focus(), 20);
                    }
                    return next;
                  });
                }}
                aria-label={isAr ? "البحث في المعاملات" : "Search transactions"}
                className={cx(
                  "grid size-8 place-items-center rounded-xl transition md:hidden cursor-pointer",
                  mobileSearchOpen
                    ? "bg-ink text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200",
                )}
              >
                {mobileSearchOpen ? <X size={15} /> : <Search size={15} />}
              </button>

              {/* Budget Alert Bell */}
              <div ref={alertsContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setAlertsOpen((prev) => !prev);
                  }}
                  aria-label={isAr ? "تنبيهات الميزانية" : "Budget alerts"}
                  className={cx(
                    "relative grid size-8 place-items-center rounded-xl transition cursor-pointer",
                    alertsOpen
                      ? "bg-ink text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200",
                  )}
                >
                  <Bell size={15} />
                  {budgetAlerts.length > 0 && (
                    <span
                      className={cx(
                        "num absolute -end-1 -top-1 grid min-w-[16px] h-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-white",
                        hasExceededAlert ? "bg-spend" : "bg-amber-500",
                      )}
                    >
                      {budgetAlerts.length}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div className="absolute end-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3">
                      <div>
                        <div className="text-xs font-semibold text-ink">
                          {isAr ? "تنبيهات الميزانية" : "Budget Alerts"}
                        </div>
                        <div className="text-[11px] text-ink/50">
                          {isAr
                            ? "عتبات 80% و100% من الحد الشهري"
                            : "80% & 100% monthly cap thresholds"}
                        </div>
                      </div>
                      {budgetAlerts.length > 0 && (
                        <span
                          className={cx(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            hasExceededAlert
                              ? "bg-spend-bg text-spend"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          {isAr
                            ? `${budgetAlerts.length} نشط`
                            : `${budgetAlerts.length} active`}
                        </span>
                      )}
                    </div>

                    {budgetAlerts.length === 0 ? (
                      <div className="px-4 py-7 text-center">
                        <div className="mx-auto grid size-9 place-items-center rounded-xl bg-income-bg text-income">
                          <CheckCircle2 size={18} />
                        </div>
                        <div className="mt-2.5 text-xs font-semibold text-ink">
                          {alertsEnabled
                            ? isAr
                              ? "جميع الميزانيات ضمن الحد"
                              : "All budgets on track"
                            : isAr
                              ? "تنبيهات الميزانية متوقفة"
                              : "Budget alerts are paused"}
                        </div>
                        <p className="mt-1 text-[11px] text-ink/50">
                          {alertsEnabled
                            ? isAr
                              ? "لم تصل أي فئة إلى 80% من حدها الشهري."
                              : "No categories have reached 80% of their monthly limit."
                            : isAr
                              ? "فعّل تنبيهات الميزانية من الإعدادات لتلقي إشعارات عند 80% و100%."
                              : "Enable Budget alerts in Settings to get 80% and 100% limit warnings."}
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-72 divide-y divide-black/[0.05] overflow-y-auto">
                        {budgetAlerts.map((alert) => {
                          const style = getCatStyle(alert.cat);
                          const diff = Math.abs(alert.limit - alert.spent);
                          return (
                            <button
                              key={alert.cat}
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false);
                                go("budgets");
                              }}
                              className="cursor-pointer block w-full px-4 py-3 text-start transition hover:bg-slate-bg/60"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  style={{
                                    backgroundColor: style.bg,
                                    color: style.fg,
                                  }}
                                  className="rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                                >
                                  {catLabel(alert.cat, lang)}
                                </span>
                                <span
                                  className={cx(
                                    "num inline-flex items-center gap-1 text-[11px] font-semibold",
                                    alert.exceeded
                                      ? "text-spend"
                                      : "text-amber-700",
                                  )}
                                >
                                  <AlertTriangle size={11} />
                                  {alert.exceeded
                                    ? isAr
                                      ? `تجاوز بمقدار ${fmt(diff, code, undefined, lang)}`
                                      : `Over by ${fmt(diff, code, undefined, lang)}`
                                    : isAr
                                      ? `تم استخدام ${alert.pct}%`
                                      : `${alert.pct}% used`}
                                </span>
                              </div>

                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-bg">
                                <div
                                  style={{
                                    width: `${Math.min(100, alert.pct)}%`,
                                  }}
                                  className={cx(
                                    "h-full rounded-full",
                                    alert.exceeded
                                      ? "bg-spend"
                                      : "bg-amber-500",
                                  )}
                                />
                              </div>

                              <div className="num mt-1.5 flex justify-between text-[11px] text-ink/55">
                                <span>
                                  {isAr
                                    ? `المصروف ${fmt(alert.spent, code, undefined, lang)}`
                                    : `${fmt(alert.spent, code, undefined, lang)} spent`}
                                </span>
                                <span>
                                  {isAr
                                    ? `الحد ${fmt(alert.limit, code, undefined, lang)}`
                                    : `Limit ${fmt(alert.limit, code, undefined, lang)}`}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="border-t border-black/[0.06] bg-slate-50/80 p-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          go("budgets");
                        }}
                        className="w-full cursor-pointer rounded-xl py-1.5 text-center text-xs font-medium text-ink/75 transition hover:bg-white hover:text-ink"
                      >
                        {isAr ? "إدارة حدود الميزانية" : "Manage budget limits"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {onChangeYear && (
                <select
                  aria-label={isAr ? "سنة ملف العمل" : "Active workbook year"}
                  value={year}
                  onChange={(e) => onChangeYear(Number(e.target.value))}
                  className="num h-8 cursor-pointer rounded-xl bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 outline-none transition hover:bg-slate-200"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}

              {availableCurrencies.length > 1 && onChangeCurrency ? (
                <select
                  aria-label={
                    isAr ? "عملة ملف العمل" : "Active workbook currency"
                  }
                  value={code}
                  onChange={(e) => onChangeCurrency(e.target.value)}
                  className="h-8 cursor-pointer rounded-xl bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 outline-none transition hover:bg-slate-200"
                >
                  {availableCurrencies.map((c) => (
                    <option key={c} value={c}>
                      {currencyLabel(c, lang)}
                    </option>
                  ))}
                </select>
              ) : (
                <span
                  title={isAr ? CURRENCY_AR_NAME[code] : code}
                  className="inline-flex h-8 items-center rounded-xl bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                >
                  {currencyLabel(code, lang)}
                </span>
              )}
              {renderSyncBadge()}
            </div>
          </div>

          {/* Mobile Expandable Search Bar */}
          {mobileSearchOpen && (
            <div className="border-t border-slate-200/80 bg-white px-4 py-2.5 md:hidden">
              <div className="flex h-9 items-center gap-2 rounded-xl border border-black/15 bg-slate-bg px-3 focus-within:border-ink focus-within:bg-white">
                <Search size={14} className="shrink-0 text-ink/45" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? "ابحث في المعاملات أو الفئات أو الأشهر…"
                      : "Search transactions, categories, months…"
                  }
                  className="w-full bg-transparent text-xs text-ink placeholder:text-ink/45 outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={isAr ? "مسح البحث" : "Clear search"}
                    className="grid size-5 place-items-center rounded-md text-ink/45"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              {renderSearchDropdown()}
            </div>
          )}
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white py-2 px-1 lg:hidden">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = page === id;
          return (
            <button
              key={id}
              onClick={() => go(id)}
              className={cx(
                "flex flex-col items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-medium transition cursor-pointer",
                active
                  ? "text-slate-900"
                  : "text-slate-400 hover:text-slate-600",
              )}
            >
              <Icon size={17} />
              <span>{navLabels[id] ?? label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
