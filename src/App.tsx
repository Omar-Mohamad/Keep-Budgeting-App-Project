import { useState, useEffect, useCallback, useRef } from "react";
import { Layers, X, Trash2, Loader2 } from "lucide-react";
import { useMsal } from "@azure/msal-react";
import {
  InteractionRequiredAuthError,
  InteractionStatus,
} from "@azure/msal-browser";
import { graphScopes } from "./authConfig";
import {
  DEFAULT_YEAR,
  SUPPORTED_YEARS,
  cacheLedger,
  checkWorkbookExists,
  clearCachedLedger,
  createWorkbook,
  getCachedLedger,
  getPendingSyncCount,
  getWorkbookName,
  listWorkbooks,
  loadWorkbookData,
  saveWorkbookData,
  setPendingSyncCount,
} from "./services/graph";
import {
  clearOfflineSession,
  getOfflineSession,
  isNetworkAuthError,
  saveOfflineSession,
} from "./utils/offlineSession";
import { useI18n } from "./i18n";
import {
  CAT_STYLE,
  EMPTY_LEDGER,
  MONTHS,
  loadAppSettings,
  nextId,
  saveAppSettings,
  type AppSettings,
  type CatKey,
  type IncomeItem,
  type LedgerData,
  type Tx,
} from "./data";
import { Layout, type FocusedTx, type Page, type Sync } from "./Shell";
import {
  Login,
  Consent,
  Onboarding,
  CatchUp,
  Splash,
  type CatchUpPayload,
  type OnboardingPayload,
} from "./screens/Auth";
import {
  Dashboard,
  Transactions,
  Budgets,
  Savings,
  Insights,
  SettingsPage,
  WeeklyDigestSheet,
  getCurrentSundayKey,
  type DataState,
} from "./screens/Pages";
import { Btn, Sheet, cx } from "./ui";

type Phase =
  | "login"
  | "login-loading"
  | "login-error"
  | "login-declined"
  | "consent"
  | "onboarding"
  | "catchup"
  | "restoring"
  | "graph-error"
  | "offline-start"
  | "app";

function getInitialPhase(
  errorCode?: string | null,
  hasSessionOrRedirect = false,
): Phase {
  if (errorCode) {
    if (errorCode === "user_cancelled") return "login";
    if (errorCode === "access_denied" || errorCode.includes("consent")) {
      return "login-declined";
    }
    return "login-error";
  }
  if (hasSessionOrRedirect) return "restoring";
  return "login";
}

function normalizeLedgerIds(raw: LedgerData): LedgerData {
  const seen = new Set<number>();
  const uniqueId = (id: number) => {
    if (typeof id === "number" && id > 0 && !seen.has(id)) {
      seen.add(id);
      return id;
    }
    const fresh = nextId();
    seen.add(fresh);
    return fresh;
  };

  return {
    ...raw,
    transactions: (raw.transactions ?? []).map((t) => ({
      ...t,
      id: uniqueId(t.id),
    })),
    income: (raw.income ?? []).map((i) => ({
      ...i,
      id: uniqueId(i.id),
    })),
    goals: (raw.goals ?? []).map((g) => ({
      ...g,
      id: uniqueId(g.id),
    })),
  };
}

export interface DiscoveredWorkbook {
  fileName: string;
  year: number;
  currency: string;
  isLegacy?: boolean;
}

export function getScopedWorkbookName(year: number, currency: string): string {
  return `Budget_${year}_${currency.toUpperCase()}.xlsx`;
}

export function parseWorkbookFilename(
  fileName: string,
  fallbackCurrency = "EGP",
): DiscoveredWorkbook | null {
  const scoped = /^Budget_(\d{4})_([A-Z]{3})\.xlsx$/i.exec(fileName);
  if (scoped) {
    return {
      fileName,
      year: Number(scoped[1]),
      currency: scoped[2].toUpperCase(),
    };
  }

  const legacy = /^Budget_(\d{4})\.xlsx$/i.exec(fileName);
  if (legacy) {
    return {
      fileName,
      year: Number(legacy[1]),
      currency: fallbackCurrency.toUpperCase(),
      isLegacy: true,
    };
  }

  return null;
}

export default function App({
  initialAuthError,
}: {
  initialAuthError?: string | null;
}) {
  const { instance, accounts, inProgress } = useMsal();
  const activeAccount =
    instance.getActiveAccount() ??
    accounts[0] ??
    instance.getAllAccounts()[0] ??
    null;

  const [needsReauth, setNeedsReauth] = useState(false);

  useEffect(() => {
    if (activeAccount) {
      if (
        instance.getActiveAccount()?.homeAccountId !==
        activeAccount.homeAccountId
      ) {
        instance.setActiveAccount(activeAccount);
      }
      saveOfflineSession(activeAccount);
    }
  }, [activeAccount, instance]);

  const isAuthInteractionError = useCallback((error: unknown): boolean => {
    if (error instanceof InteractionRequiredAuthError) return true;
    if (!error || typeof error !== "object") return false;

    const err = error as {
      errorCode?: string;
      name?: string;
      message?: string;
    };
    const combined = `${err.name ?? ""} ${err.errorCode ?? ""} ${err.message ?? ""}`;
    return /no_account|interaction_required|login_required|consent_required|invalid_grant|token_renewal_error|monitor_window_timeout/i.test(
      combined,
    );
  }, []);

  const offlineSession = getOfflineSession();
  const hasExistingAccount = activeAccount !== null || offlineSession !== null;

  useEffect(() => {
    if (activeAccount) {
      saveOfflineSession(activeAccount);
    }
  }, [activeAccount]);

  const { isAr } = useI18n();

  const [phase, setPhase] = useState<Phase>(() =>
    getInitialPhase(initialAuthError, hasExistingAccount),
  );

  const [page, setPage] = useState<Page>("dashboard");

  const [year, setYear] = useState<number>(() => {
    const saved = Number(localStorage.getItem("keep_active_year_v1"));
    if (SUPPORTED_YEARS.includes(saved)) return saved;
    const current = new Date().getFullYear();
    return SUPPORTED_YEARS.includes(current) ? current : DEFAULT_YEAR;
  });

  const [currency, setCurrency] = useState<string>(
    () => localStorage.getItem("keep_active_currency_v1") || "EGP",
  );

  const [ledger, setLedger] = useState<LedgerData>(() => {
    const cached = getCachedLedger(year, currency);
    return cached ? normalizeLedgerIds(cached) : EMPTY_LEDGER;
  });
  const [queued, setQueued] = useState<number>(() =>
    getPendingSyncCount(year, currency),
  );

  const [workbooks, setWorkbooks] = useState<DiscoveredWorkbook[]>([]);
  const currencyRef = useRef<string>(currency);

  useEffect(() => {
    currencyRef.current = currency;
    localStorage.setItem("keep_active_currency_v1", currency);
  }, [currency]);

  // Distinct currencies across discovered workbooks (dropdown shows only when > 1)
  const availableCurrencies = Array.from(
    new Set(
      [
        ...workbooks.map((w) => w.currency.toUpperCase()),
        ledger.currency.toUpperCase(),
      ].filter(Boolean),
    ),
  );

  const [newYearPrompt, setNewYearPrompt] = useState<{
    targetYear: number;
    rollover: number;
    carryOver: boolean;
  } | null>(null);
  const yearRef = useRef<number>(year);

  useEffect(() => {
    yearRef.current = year;
    localStorage.setItem("keep_active_year_v1", String(year));
  }, [year]);

  const [focusedTx, setFocusedTx] = useState<FocusedTx | null>(null);

  const [settings, setSettings] = useState<AppSettings>(() =>
    loadAppSettings(),
  );

  const [weeklyDigestOpen, setWeeklyDigestOpen] = useState(false);

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveAppSettings(next);
    if (!next.offline) {
      clearCachedLedger(yearRef.current);
    } else {
      cacheLedger(ledgerRef.current, yearRef.current);
    }
  }, []);

  const [data, setData] = useState<DataState>("ready");
  const [sync, setSync] = useState<Sync>(() =>
    navigator.onLine ? "synced" : "offline",
  );

  useEffect(() => {
    if (phase !== "app" || data !== "ready" || !settings.weekly) return;
    const now = new Date();
    if (now.getDay() !== 0) return; // Only auto-open on Sundays

    const sundayKey = getCurrentSundayKey(now);
    if (localStorage.getItem("keep_weekly_digest_seen_v1") !== sundayKey) {
      localStorage.setItem("keep_weekly_digest_seen_v1", sundayKey);
      setWeeklyDigestOpen(true);
    }
  }, [phase, data, settings.weekly]);

  const [graphErrorMsg, setGraphErrorMsg] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [wipe, setWipe] = useState<"idle" | "confirm" | "wiping">("idle");

  const hasCheckedDrive = useRef(false);
  const isFlushing = useRef(false);
  const ledgerRef = useRef<LedgerData>(ledger);
  const queuedRef = useRef<number>(queued);

  useEffect(() => {
    ledgerRef.current = ledger;
  }, [ledger]);

  const updateQueued = useCallback((nextCount: number) => {
    const normalized = Math.max(0, nextCount);
    queuedRef.current = normalized;
    setQueued(normalized);
    setPendingSyncCount(normalized, yearRef.current, currencyRef.current);
  }, []);

  const flushPendingChanges = useCallback(async () => {
    const acct =
      instance.getActiveAccount() ??
      accounts[0] ??
      instance.getAllAccounts()[0] ??
      null;
    if (acct && !instance.getActiveAccount()) {
      instance.setActiveAccount(acct);
    }

    if (isFlushing.current || !navigator.onLine || queuedRef.current === 0) {
      return;
    }

    isFlushing.current = true;
    setSync("flushing");

    try {
      while (queuedRef.current > 0 && navigator.onLine) {
        const activeYear = yearRef.current;
        const activeCurrency = currencyRef.current;
        const snapshot = ledgerRef.current;
        const batchCount = queuedRef.current;
        const status = await saveWorkbookData(
          instance,
          snapshot,
          activeYear,
          activeCurrency,
        );

        setNeedsReauth(false);

        if (status.webUrl && !snapshot.webUrl) {
          const withUrl = { ...ledgerRef.current, webUrl: status.webUrl };
          ledgerRef.current = withUrl;
          setLedger(withUrl);
          cacheLedger(withUrl, activeYear, activeCurrency);
        }

        // Subtract only the batch we just flushed so edits made mid-flight stay queued
        updateQueued(queuedRef.current - batchCount);
      }

      setSync(navigator.onLine ? "synced" : "offline");
    } catch (error) {
      if (isAuthInteractionError(error)) {
        setNeedsReauth(true);
      }
      console.error("Failed to flush queued changes:", error);
      setSync(navigator.onLine ? "error" : "offline");
    } finally {
      isFlushing.current = false;
    }
  }, [instance, updateQueued]);

  const verifyOneDriveSetup = useCallback(async () => {
    const acct =
      instance.getActiveAccount() ??
      accounts[0] ??
      instance.getAllAccounts()[0] ??
      null;
    if (acct && !instance.getActiveAccount()) {
      instance.setActiveAccount(acct);
    }

    const activeYear = yearRef.current;
    const activeCurrency = currencyRef.current;
    const cached = getCachedLedger(activeYear, activeCurrency);
    const pendingCount = getPendingSyncCount(activeYear, activeCurrency);

    if (!navigator.onLine) {
      if (cached) {
        const normalized = normalizeLedgerIds(cached);
        setLedger(normalized);
        ledgerRef.current = normalized;
        setSync("offline");
        setPhase("app");
      } else if (offlineSession) {
        const fallbackLedger = { ...EMPTY_LEDGER, currency: activeCurrency };
        setLedger(fallbackLedger);
        ledgerRef.current = fallbackLedger;
        cacheLedger(fallbackLedger, activeYear, activeCurrency);
        setSync("offline");
        setPhase("app");
      } else {
        setPhase("offline-start");
      }
      return;
    }

    setGraphErrorMsg(null);
    setPhase("restoring");

    try {
      // 1. Discover all Budget_*.xlsx workbooks in OneDrive/Apps/Keep
      const files = await listWorkbooks(instance);
      const discovered = files
        .map((name) => parseWorkbookFilename(name, activeCurrency))
        .filter((w): w is DiscoveredWorkbook => w !== null);
      setWorkbooks(discovered);

      // 2. Push local offline changes first so they are not overwritten by OneDrive
      if (pendingCount > 0 && cached) {
        const normalized = normalizeLedgerIds(cached);
        setLedger(normalized);
        ledgerRef.current = normalized;
        setSync("flushing");
        const status = await saveWorkbookData(
          instance,
          normalized,
          activeYear,
          activeCurrency,
        );

        setNeedsReauth(false);

        const syncedLedger =
          status.webUrl && !normalized.webUrl
            ? { ...normalized, webUrl: status.webUrl }
            : normalized;
        setLedger(syncedLedger);
        cacheLedger(syncedLedger, activeYear, activeCurrency);
        updateQueued(0);
        setSync("synced");
        setPhase("app");
        return;
      }

      // 3. Load workbook for (activeYear, activeCurrency) — falls back to legacy Budget_YYYY.xlsx if present
      const status = await checkWorkbookExists(
        instance,
        activeYear,
        activeCurrency,
      );
      if (status.exists) {
        const loaded = normalizeLedgerIds(
          await loadWorkbookData(instance, activeYear, activeCurrency),
        );

        setNeedsReauth(false);

        const resolvedCode = (loaded.currency || activeCurrency).toUpperCase();
        setCurrency(resolvedCode);
        currencyRef.current = resolvedCode;

        // If a legacy Budget_YYYY.xlsx was loaded, align its resolved currency in state
        setWorkbooks(
          discovered.map((w) =>
            w.isLegacy && w.year === activeYear
              ? { ...w, currency: resolvedCode }
              : w,
          ),
        );

        setLedger(loaded);
        ledgerRef.current = loaded;
        cacheLedger(loaded, activeYear, resolvedCode);
        setSync("synced");
        setPhase("app");
      } else {
        // If another currency workbook already exists for this year, open it instead of restarting onboarding
        const fallbackForYear = discovered.find((w) => w.year === activeYear);
        if (fallbackForYear) {
          const loaded = normalizeLedgerIds(
            await loadWorkbookData(
              instance,
              activeYear,
              fallbackForYear.currency,
            ),
          );

          setNeedsReauth(false);

          setCurrency(fallbackForYear.currency);
          currencyRef.current = fallbackForYear.currency;
          setLedger(loaded);
          ledgerRef.current = loaded;
          cacheLedger(loaded, activeYear, fallbackForYear.currency);
          setSync("synced");
          setPhase("app");
        } else {
          setPhase("onboarding");
        }
      }
    } catch (error) {
      if (isAuthInteractionError(error)) {
        setNeedsReauth(true);
      }

      console.error("Failed to load OneDrive workbook:", error);
      const networkFail = isNetworkAuthError(error);
      if (cached || (networkFail && offlineSession)) {
        const normalized = cached
          ? normalizeLedgerIds(cached)
          : { ...EMPTY_LEDGER, currency: activeCurrency };
        setLedger(normalized);
        ledgerRef.current = normalized;
        setSync(networkFail ? "offline" : "error");
        setPhase("app");
        return;
      }
      setGraphErrorMsg(error instanceof Error ? error.message : String(error));
      setPhase("graph-error");
    }
  }, [instance, offlineSession, updateQueued]);

  const handleRetrySync = useCallback(async () => {
    const acct =
      instance.getActiveAccount() ??
      accounts[0] ??
      instance.getAllAccounts()[0] ??
      null;

    if (!acct || needsReauth) {
      const loginHint = acct?.username ?? offlineSession?.username;
      try {
        await instance.acquireTokenRedirect({
          ...graphScopes,
          loginHint,
        });
      } catch {
        await instance.loginRedirect({
          ...graphScopes,
          loginHint,
        });
      }
      return;
    }

    if (queuedRef.current > 0) {
      flushPendingChanges();
    } else {
      verifyOneDriveSetup();
    }
  }, [
    accounts,
    flushPendingChanges,
    instance,
    needsReauth,
    offlineSession?.username,
    verifyOneDriveSetup,
  ]);

  useEffect(() => {
    if (hasExistingAccount && !hasCheckedDrive.current) {
      hasCheckedDrive.current = true;
      verifyOneDriveSetup();
    } else if (
      !hasExistingAccount &&
      inProgress === InteractionStatus.None &&
      phase === "restoring"
    ) {
      setPhase("login");
    }
  }, [hasExistingAccount, inProgress, phase, verifyOneDriveSetup]);

  useEffect(() => {
    const handleOnline = async () => {
      if (!hasExistingAccount) return;
      if (phase === "offline-start") {
        verifyOneDriveSetup();
        return;
      }
      if (queuedRef.current > 0) {
        await flushPendingChanges();
      }
      if (workbooks.length === 0) {
        verifyOneDriveSetup();
      } else if (queuedRef.current === 0) {
        setSync("synced");
      }
    };

    const handleOffline = () => {
      setSync("offline");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [
    flushPendingChanges,
    hasExistingAccount,
    phase,
    verifyOneDriveSetup,
    workbooks.length,
  ]);

  const persistLedger = async (next: LedgerData) => {
    const activeYear = yearRef.current;
    const activeCurrency = currencyRef.current;
    ledgerRef.current = next;
    setLedger(next);
    if (settings.offline) {
      cacheLedger(next, activeYear, activeCurrency);
    }

    if (!navigator.onLine) {
      updateQueued(queuedRef.current + 1);
      setSync("offline");
      return;
    }

    if (isFlushing.current || queuedRef.current > 0) {
      updateQueued(queuedRef.current + 1);
      flushPendingChanges();
      return;
    }

    setSync("syncing");
    try {
      const status = await saveWorkbookData(
        instance,
        next,
        activeYear,
        activeCurrency,
      );

      setNeedsReauth(false);

      if (status.webUrl && !next.webUrl) {
        const withUrl = { ...ledgerRef.current, webUrl: status.webUrl };
        ledgerRef.current = withUrl;
        setLedger(withUrl);
        if (settings.offline) {
          cacheLedger(withUrl, activeYear, activeCurrency);
        }
      }
      setSync("synced");
    } catch (error) {
      console.error("Failed to sync workbook; queued for retry:", error);
      if (isAuthInteractionError(error)) {
        setNeedsReauth(true);
      }
      updateQueued(queuedRef.current + 1);
      setSync(navigator.onLine ? "error" : "offline");
    }
  };

  const handleAddTx = async (item: {
    type: "spend" | "income";
    desc: string;
    amount: number;
    cat: CatKey;
    date: string;
  }) => {
    if (item.type === "spend") {
      const cur = ledgerRef.current;
      const totalIncome = cur.income.reduce((sum, i) => sum + i.amount, 0);
      const totalSpent = cur.transactions.reduce((sum, t) => sum + t.amount, 0);
      const remaining = Math.max(0, totalIncome + cur.rollover - totalSpent);
      if (item.amount > remaining + 1e-9) {
        throw new Error(
          `Insufficient funds: only ${remaining.toFixed(2)} ${cur.currency} remaining.`,
        );
      }
    }

    const id = nextId();
    if (item.type === "income") {
      await persistLedger({
        ...ledgerRef.current,
        income: [
          ...ledgerRef.current.income,
          { id, src: item.desc, date: item.date, amount: item.amount },
        ],
      });
    } else {
      await persistLedger({
        ...ledgerRef.current,
        transactions: [
          ...ledgerRef.current.transactions,
          {
            id,
            date: item.date,
            cat: item.cat,
            amount: item.amount,
            desc: item.desc,
          },
        ],
      });
    }
  };

  const handleDeleteTx = async (id: number, type: "spend" | "income") => {
    if (type === "income") {
      await persistLedger({
        ...ledgerRef.current,
        income: ledgerRef.current.income.filter((i) => i.id !== id),
      });
    } else {
      await persistLedger({
        ...ledgerRef.current,
        transactions: ledgerRef.current.transactions.filter((t) => t.id !== id),
      });
    }
  };

  const handleSaveBudget = async (cat: CatKey, limit: number) => {
    const existing = ledgerRef.current.budgets.filter((b) => b.cat !== cat);
    await persistLedger({
      ...ledgerRef.current,
      budgets: [...existing, { cat, limit }],
    });
  };

  const handleDeleteBudget = async (cat: CatKey) => {
    await persistLedger({
      ...ledgerRef.current,
      budgets: ledgerRef.current.budgets.filter((b) => b.cat !== cat),
    });
  };

  const handleSaveGoal = async (
    name: string,
    target: number,
    saved: number,
  ) => {
    await persistLedger({
      ...ledgerRef.current,
      goals: [
        ...ledgerRef.current.goals,
        { id: nextId(), name, target, saved },
      ],
    });
  };

  const handleTopUpGoal = async (id: number, delta: number) => {
    if (!delta) return;
    await persistLedger({
      ...ledgerRef.current,
      goals: ledgerRef.current.goals.map((g) =>
        g.id === id ? { ...g, saved: Math.max(0, g.saved + delta) } : g,
      ),
    });
  };

  const handleDeleteGoal = async (id: number) => {
    await persistLedger({
      ...ledgerRef.current,
      goals: ledgerRef.current.goals.filter((g) => g.id !== id),
    });
  };

  const handleChangeCurrency = async (nextCurrency: string) => {
    const targetCode = nextCurrency.trim().toUpperCase();
    const activeYear = yearRef.current;
    if (
      targetCode === currencyRef.current &&
      ledgerRef.current.currency.toUpperCase() === targetCode
    ) {
      return;
    }

    if (!navigator.onLine) {
      const cachedTarget = getCachedLedger(activeYear, targetCode);
      if (cachedTarget) {
        const normalized = normalizeLedgerIds(cachedTarget);
        setCurrency(targetCode);
        currencyRef.current = targetCode;
        setLedger(normalized);
        ledgerRef.current = normalized;
        updateQueued(getPendingSyncCount(activeYear, targetCode));
        setSync("offline");
      }
      return;
    }

    setData("loading");
    setSync("syncing");
    try {
      const targetFile = getWorkbookName(activeYear, targetCode);
      const status = await checkWorkbookExists(
        instance,
        activeYear,
        targetCode,
      );

      if (status.exists) {
        const loaded = normalizeLedgerIds(
          await loadWorkbookData(instance, activeYear, targetCode),
        );

        setNeedsReauth(false);

        setCurrency(targetCode);
        currencyRef.current = targetCode;
        setLedger(loaded);
        ledgerRef.current = loaded;
        if (settings.offline) cacheLedger(loaded, activeYear, targetCode);
        updateQueued(getPendingSyncCount(activeYear, targetCode));
      } else {
        // Create an isolated workbook for the new currency; previous currency file stays untouched
        const created = await createWorkbook(instance, targetCode, activeYear, {
          rollover: 0,
          budgets: [],
          goals: [],
        });
        const freshLedger: LedgerData = {
          ...EMPTY_LEDGER,
          currency: targetCode,
          rollover: 0,
          webUrl: created.webUrl,
        };
        setCurrency(targetCode);
        currencyRef.current = targetCode;
        setLedger(freshLedger);
        ledgerRef.current = freshLedger;
        if (settings.offline) {
          cacheLedger(freshLedger, activeYear, targetCode);
        }
        updateQueued(0);
      }

      setWorkbooks((prev) =>
        prev.some((w) => w.year === activeYear && w.currency === targetCode)
          ? prev
          : [
              ...prev,
              { fileName: targetFile, year: activeYear, currency: targetCode },
            ],
      );
      setSync("synced");
      setData("ready");
    } catch (error) {
      console.error(`Failed to switch currency to ${targetCode}:`, error);
      setData("ready");
      setSync("error");
    }
  };

  const handleSwitchYear = async (nextYear: number) => {
    if (nextYear === yearRef.current) return;
    const activeCurrency = currencyRef.current;

    if (!navigator.onLine) {
      const cachedNext = getCachedLedger(nextYear, activeCurrency);
      if (cachedNext) {
        const normalized = normalizeLedgerIds(cachedNext);
        setYear(nextYear);
        yearRef.current = nextYear;
        setLedger(normalized);
        ledgerRef.current = normalized;
        updateQueued(getPendingSyncCount(nextYear, activeCurrency));
        setSync("offline");
      }
      return;
    }

    setData("loading");
    try {
      const status = await checkWorkbookExists(
        instance,
        nextYear,
        activeCurrency,
      );
      if (status.exists) {
        const loaded = normalizeLedgerIds(
          await loadWorkbookData(instance, nextYear, activeCurrency),
        );

        setNeedsReauth(false);

        setYear(nextYear);
        yearRef.current = nextYear;
        setLedger(loaded);
        ledgerRef.current = loaded;
        if (settings.offline) cacheLedger(loaded, nextYear, activeCurrency);
        updateQueued(getPendingSyncCount(nextYear, activeCurrency));
        setSync("synced");
        setData("ready");
      } else {
        const cur = ledgerRef.current;
        const inc = cur.income.reduce((s, i) => s + i.amount, 0);
        const spd = cur.transactions.reduce((s, t) => s + t.amount, 0);
        const endingBalance = Math.max(
          0,
          Math.round((cur.rollover + inc - spd) * 100) / 100,
        );
        setData("ready");
        setNewYearPrompt({
          targetYear: nextYear,
          rollover: endingBalance,
          carryOver: true,
        });
      }
    } catch (error) {
      console.error(`Failed to switch to ${nextYear}:`, error);
      setData("ready");
      setSync("error");
    }
  };

  const handleConfirmNewYear = async () => {
    if (!newYearPrompt) return;
    const { targetYear, rollover, carryOver } = newYearPrompt;
    const prev = ledgerRef.current;
    const code = prev.currency.toUpperCase();
    setNewYearPrompt(null);
    setPhase("restoring");

    try {
      const seed: Partial<LedgerData> = {
        rollover,
        budgets: carryOver ? prev.budgets : [],
        goals: carryOver ? prev.goals : [],
      };
      const status = await createWorkbook(instance, code, targetYear, seed);
      const nextLedger: LedgerData = {
        ...EMPTY_LEDGER,
        ...seed,
        currency: code,
        webUrl: status.webUrl,
      };
      const fileName = getWorkbookName(targetYear, code);
      setYear(targetYear);
      yearRef.current = targetYear;
      setLedger(nextLedger);
      ledgerRef.current = nextLedger;
      setWorkbooks((w) =>
        w.some((x) => x.year === targetYear && x.currency === code)
          ? w
          : [...w, { fileName, year: targetYear, currency: code }],
      );
      if (settings.offline) cacheLedger(nextLedger, targetYear, code);
      updateQueued(0);
      setSync("synced");
      setPhase("app");
    } catch (error) {
      console.error(
        `Failed to create ${getWorkbookName(targetYear, code)}:`,
        error,
      );
      setGraphErrorMsg(error instanceof Error ? error.message : String(error));
      setPhase("graph-error");
    }
  };

  const signIn = async () => {
    setPhase("login-loading");
    try {
      await instance.loginRedirect({
        ...graphScopes,
        prompt: "select_account",
      });
    } catch (error: unknown) {
      console.error("Login redirect failed:", error);
      setPhase("login-error");
    }
  };

  const enter = (p: Page, s: DataState = "ready", sy: Sync = "synced") => {
    setPhase("app");
    setPage(p);
    setData(s);
    setSync(sy);
  };

  const handleOnboardingDone = async (payload: OnboardingPayload) => {
    const { currency: selectedCurrency, rollover } = payload;
    const code = selectedCurrency.toUpperCase();
    const activeYear = yearRef.current;
    setPhase("restoring");
    try {
      const status = await createWorkbook(instance, code, activeYear);
      const fresh: LedgerData = {
        ...EMPTY_LEDGER,
        currency: code,
        rollover,
        webUrl: status.webUrl,
      };
      if (rollover > 0) {
        await saveWorkbookData(instance, fresh, activeYear, code);
      }
      const fileName = getWorkbookName(activeYear, code);
      setCurrency(code);
      currencyRef.current = code;
      ledgerRef.current = fresh;
      setLedger(fresh);
      setWorkbooks((w) =>
        w.some((x) => x.year === activeYear && x.currency === code)
          ? w
          : [...w, { fileName, year: activeYear, currency: code }],
      );
      if (settings.offline) {
        cacheLedger(fresh, activeYear, code);
      }
      updateQueued(0);
      setPhase("catchup");
    } catch (error) {
      console.error(
        `Failed to initialize ${getWorkbookName(activeYear, code)}:`,
        error,
      );
      setGraphErrorMsg(error instanceof Error ? error.message : String(error));
      setPhase("graph-error");
    }
  };

  const handleCatchUpDone = async (payload?: CatchUpPayload) => {
    const rollover = payload?.rollover ?? 0;
    const items = payload?.months ?? [];

    if (rollover === ledgerRef.current.rollover && items.length === 0) {
      enter("dashboard");
      return;
    }

    const fallbackCat = (
      "Groceries" in CAT_STYLE ? "Groceries" : Object.keys(CAT_STYLE)[0]
    ) as CatKey;

    const baseId = nextId();
    const activeYear = yearRef.current;
    const catchUpIncome: IncomeItem[] = [];
    const catchUpTx: Tx[] = [];

    items.forEach((item, idx) => {
      const mm = String(item.monthIndex + 1).padStart(2, "0");
      const date = `${activeYear}-${mm}-01`;
      const monthLabel = MONTHS[item.monthIndex] ?? `M${item.monthIndex + 1}`;

      if (item.income > 0) {
        catchUpIncome.push({
          id: baseId + idx * 2,
          src: `${monthLabel} Catch-Up Income`,
          date,
          amount: item.income,
        });
      }

      if (item.spend > 0) {
        catchUpTx.push({
          id: baseId + idx * 2 + 1,
          date,
          cat: fallbackCat,
          amount: item.spend,
          desc: `${monthLabel} Catch-Up Spendings`,
        });
      }
    });

    await persistLedger({
      ...ledgerRef.current,
      rollover,
      income: [...ledgerRef.current.income, ...catchUpIncome],
      transactions: [...ledgerRef.current.transactions, ...catchUpTx],
    });

    enter("dashboard");
  };

  const doWipe = async () => {
    setWipe("wiping");
    hasCheckedDrive.current = false;
    clearCachedLedger();
    clearOfflineSession();
    setNeedsReauth(false);
    localStorage.removeItem("keep_active_year_v1");
    localStorage.removeItem("keep_active_currency_v1");
    updateQueued(0);
    setWorkbooks([]);
    setCurrency("EGP");
    currencyRef.current = "EGP";
    setLedger(EMPTY_LEDGER);
    ledgerRef.current = EMPTY_LEDGER;

    const account =
      instance.getActiveAccount() ?? instance.getAllAccounts()[0] ?? null;
    instance.setActiveAccount(null);

    try {
      await instance.clearCache({ account });
    } catch (err) {
      console.error("Failed to clear MSAL cache:", err);
    } finally {
      setWipe("idle");
      setYear(DEFAULT_YEAR);
      setPhase("login");
    }
  };

  const groups: { t: string; items: [string, () => void][] }[] = [
    {
      t: "Authentication",
      items: [
        ["Sign in", () => setPhase("login")],
        ["Sign in · waiting", () => setPhase("login-loading")],
        ["Sign in · error", () => setPhase("login-error")],
        ["Sign in · declined", () => setPhase("login-declined")],
        ["Microsoft consent", () => setPhase("consent")],
        ["Restoring session", () => setPhase("restoring")],
        ["Graph API error", () => setPhase("graph-error")],
        ["Offline at start", () => setPhase("offline-start")],
      ],
    },
    {
      t: "Onboarding",
      items: [
        ["Onboarding wizard", () => setPhase("onboarding")],
        ["Skipped-month catch-up", () => setPhase("catchup")],
      ],
    },
    {
      t: "App pages",
      items: (
        [
          "dashboard",
          "transactions",
          "budgets",
          "savings",
          "insights",
          "settings",
        ] as Page[]
      ).map(
        (p) =>
          [p[0].toUpperCase() + p.slice(1), () => enter(p, data, sync)] as [
            string,
            () => void,
          ],
      ),
    },
    {
      t: "Data state",
      items: (["ready", "loading", "empty", "error"] as DataState[]).map(
        (d) =>
          [
            d,
            () => {
              setPhase("app");
              setData(d);
            },
          ] as [string, () => void],
      ),
    },
    {
      t: "Sync state",
      items: (
        ["synced", "syncing", "offline", "flushing", "error"] as Sync[]
      ).map(
        (s) =>
          [
            s,
            () => {
              setPhase("app");
              setSync(s);
            },
          ] as [string, () => void],
      ),
    },
    {
      t: "Overlays",
      items: [
        [
          "Sign-out wipe",
          () => {
            setPhase("app");
            setWipe("confirm");
          },
        ],
      ],
    },
  ];

  const userProfile = activeAccount
    ? { name: activeAccount.name, email: activeAccount.username }
    : offlineSession
      ? { name: offlineSession.name, email: offlineSession.username }
      : undefined;

  let view: React.ReactNode;
  if (phase.startsWith("login")) {
    view = (
      <Login
        onSignIn={signIn}
        state={
          phase === "login-loading"
            ? "loading"
            : phase === "login-error"
              ? "error"
              : phase === "login-declined"
                ? "declined"
                : "idle"
        }
      />
    );
  } else if (phase === "consent") {
    view = (
      <Consent
        user={userProfile}
        onAllow={() => setPhase("onboarding")}
        onDeny={() => setPhase("login-declined")}
      />
    );
  } else if (phase === "onboarding") {
    view = (
      <Onboarding
        user={userProfile}
        year={year}
        onDone={handleOnboardingDone}
      />
    );
  } else if (phase === "catchup") {
    view = (
      <CatchUp
        code={ledger.currency}
        initialRollover={ledger.rollover}
        year={year}
        onDone={handleCatchUpDone}
      />
    );
  } else if (phase === "restoring") {
    view = <Splash kind="restoring" />;
  } else if (phase === "graph-error") {
    view = (
      <div>
        <Splash kind="error" onRetry={() => verifyOneDriveSetup()} />
        {graphErrorMsg && (
          <div className="fixed inset-x-0 bottom-8 z-50 mx-auto max-w-md px-4 text-center">
            <div className="rounded-xl border border-spend/20 bg-white/95 px-4 py-2.5 text-xs text-spend shadow-lg backdrop-blur">
              {graphErrorMsg}
            </div>
          </div>
        )}
      </div>
    );
  } else if (phase === "offline-start") {
    view = (
      <div onClick={() => verifyOneDriveSetup()} className="cursor-pointer">
        <Splash kind="offline" />
      </div>
    );
  } else {
    const pageProps = {
      state: data,
      code: ledger.currency,
      year,
      ledger,
      onAddTx: handleAddTx,
      onDeleteTx: handleDeleteTx,
      onSaveBudget: handleSaveBudget,
      onDeleteBudget: handleDeleteBudget,
      onSaveGoal: handleSaveGoal,
      onTopUpGoal: handleTopUpGoal,
      onDeleteGoal: handleDeleteGoal,
    };
    view = (
      <Layout
        page={page}
        go={setPage}
        sync={sync}
        queued={queued}
        code={ledger.currency}
        year={year}
        availableYears={SUPPORTED_YEARS}
        onChangeYear={handleSwitchYear}
        availableCurrencies={availableCurrencies}
        onChangeCurrency={handleChangeCurrency}
        ledger={ledger}
        alertsEnabled={settings.alerts}
        onLogout={() => setWipe("confirm")}
        onRetrySync={handleRetrySync}
        onSelectSearchHit={setFocusedTx}
        user={userProfile}
      >
        {page === "dashboard" && <Dashboard {...pageProps} />}
        {page === "transactions" && (
          <Transactions {...pageProps} focusedTx={focusedTx} />
        )}
        {page === "budgets" && <Budgets {...pageProps} />}
        {page === "savings" && <Savings {...pageProps} />}
        {page === "insights" && <Insights {...pageProps} />}
        {page === "settings" && (
          <SettingsPage
            code={ledger.currency}
            year={year}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onChangeCurrency={handleChangeCurrency}
            onPreviewWeekly={() => setWeeklyDigestOpen(true)}
            onLogout={() => setWipe("confirm")}
            user={userProfile}
          />
        )}
      </Layout>
    );
  }

  return (
    <>
      {view}

      <Sheet
        open={wipe !== "idle"}
        onClose={() => {
          if (wipe !== "wiping") setWipe("idle");
        }}
      >
        <div className="grid size-12 place-items-center rounded-2xl bg-spend-bg text-spend">
          <Trash2 size={22} />
        </div>
        <h2 className="mt-4 text-start text-xl font-semibold tracking-tight">
          {isAr
            ? "تسجيل الخروج ومسح البيانات المحلية؟"
            : "Sign out & wipe local data?"}
        </h2>
        <p className="mt-1.5 text-start text-sm text-ink/55">
          {isAr ? (
            <>
              يؤدي هذا إلى مسح ملفات العمل المخزّنة مؤقتاً ورموز الجلسة من هذا
              المتصفح. تبقى ملفات Excel بأمان في{" "}
              <span dir="ltr">OneDrive/Apps/Keep</span>.
            </>
          ) : (
            <>
              This clears cached workbooks and session tokens from this browser.
              Your Excel files stay safe in{" "}
              <span dir="ltr">OneDrive/Apps/Keep</span>.
            </>
          )}
        </p>

        {queued > 0 && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-start text-xs text-amber-900">
            <div className="font-semibold">
              {isAr
                ? `يوجد ${queued} إدخال غير متزامن`
                : `${queued} unsynced offline ${queued === 1 ? "entry" : "entries"} pending`}
            </div>
            <p className="mt-1 text-amber-800">
              {isAr
                ? "مسح البيانات المحلية سيحذف هذه الإدخالات نهائياً. أعد تسجيل الدخول للمزامنة أولاً."
                : "Wiping local data will permanently delete these entries. Re-authenticate to sync them to OneDrive first."}
            </p>
            <button
              type="button"
              onClick={() => {
                setWipe("idle");
                handleRetrySync();
              }}
              className="mt-2 inline-flex cursor-pointer items-center rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white"
            >
              {isAr
                ? "إعادة المصادقة والمزامنة الآن"
                : "Re-authenticate & sync now"}
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Btn
            variant="ghost"
            disabled={wipe === "wiping"}
            onClick={() => setWipe("idle")}
          >
            {isAr ? "إلغاء" : "Cancel"}
          </Btn>
          <Btn variant="danger" disabled={wipe === "wiping"} onClick={doWipe}>
            {wipe === "wiping" ? (
              <>
                <Loader2 size={15} className="animate-spin" />{" "}
                {isAr ? "جارٍ تسجيل الخروج…" : "Signing out…"}
              </>
            ) : isAr ? (
              "تسجيل الخروج"
            ) : (
              "Sign out"
            )}
          </Btn>
        </div>
      </Sheet>

      <Sheet
        open={newYearPrompt !== null}
        onClose={() => setNewYearPrompt(null)}
      >
        {newYearPrompt && (
          <>
            <h2 className="text-xl font-semibold tracking-tight">
              Start {getWorkbookName(newYearPrompt.targetYear, ledger.currency)}
              ?
            </h2>
            <p className="mt-1.5 text-sm text-ink/55">
              This workbook doesn&apos;t exist in OneDrive/Apps/Keep yet. Create
              it now with your carried-over balance.
            </p>
            <label className="mt-4 block text-xs font-medium text-ink/60">
              Starting rollover ({ledger.currency})
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={newYearPrompt.rollover}
              onChange={(e) =>
                setNewYearPrompt({
                  ...newYearPrompt,
                  rollover: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="num mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-slate-bg px-3.5 text-base font-semibold outline-none focus:border-ink focus:bg-white"
            />
            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-ink/80">
              <input
                type="checkbox"
                checked={newYearPrompt.carryOver}
                onChange={(e) =>
                  setNewYearPrompt({
                    ...newYearPrompt,
                    carryOver: e.target.checked,
                  })
                }
                className="size-4 rounded accent-ink"
              />
              Carry over monthly budget limits &amp; savings goals
            </label>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Btn variant="ghost" onClick={() => setNewYearPrompt(null)}>
                Cancel
              </Btn>
              <Btn onClick={handleConfirmNewYear}>
                Create{" "}
                {getWorkbookName(newYearPrompt.targetYear, ledger.currency)}
              </Btn>
            </div>
          </>
        )}
      </Sheet>

      <WeeklyDigestSheet
        open={weeklyDigestOpen}
        onClose={() => setWeeklyDigestOpen(false)}
        ledger={ledger}
        code={ledger.currency}
      />

      {import.meta.env.DEV && (
        <div className="fixed bottom-24 left-3 z-[60] lg:bottom-4">
          {panel ? (
            <div className="max-h-[75vh] w-72 overflow-y-auto rounded-2xl border border-black/10 bg-white p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between px-1">
                <b className="text-sm">Screens & states</b>
                <button
                  onClick={() => setPanel(false)}
                  className="grid size-7 place-items-center rounded-lg hover:bg-slate-bg"
                >
                  <X size={15} />
                </button>
              </div>
              {groups.map((g) => (
                <div key={g.t} className="mb-3">
                  <div className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-ink/40">
                    {g.t}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.items.map(([l, fn]) => (
                      <button
                        key={l}
                        onClick={() => {
                          fn();
                          if (g.t !== "Data state" && g.t !== "Sync state") {
                            setPanel(false);
                          }
                        }}
                        className={cx(
                          "rounded-lg bg-slate-bg px-2.5 py-1.5 text-xs font-medium capitalize transition hover:bg-ink hover:text-white",
                          (g.t === "Data state" && l === data) ||
                            (g.t === "Sync state" && l === sync)
                            ? "!bg-ink text-white"
                            : "",
                        )}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <button
              onClick={() => setPanel(true)}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-xs font-medium text-white shadow-xl"
            >
              <Layers size={15} /> States
            </button>
          )}
        </div>
      )}
    </>
  );
}
