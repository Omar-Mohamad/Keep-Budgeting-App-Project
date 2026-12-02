import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  Clock,
  CloudOff,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Lock,
  Plus,
  Pencil,
  Receipt,
  RefreshCw,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Btn, Card, CatBadge, Empty, Sheet, Skeleton, Toggle, cx } from "../ui";
import {
  CAT_STYLE,
  CURRENCIES,
  MONTHS,
  dayLabel,
  fmt,
  getCatStyle,
  normalizeCatName,
  type AppSettings,
  type BuiltInCatKey,
  type CatKey,
  type LedgerData,
  type Tx,
} from "../data";
import type { FocusedTx, UserProfile } from "../Shell";
import {
  CURRENCY_AR_NAME,
  MONTHS_AR,
  catLabel,
  currencyLabel,
  useI18n,
  type Lang,
} from "../i18n";

export type DataState = "ready" | "loading" | "empty" | "error";

export type PageProps = {
  state: DataState;
  code: string;
  year?: number;
  ledger: LedgerData;
  onAddTx: (item: {
    type: "spend" | "income";
    desc: string;
    amount: number;
    cat: CatKey;
    date: string;
  }) => Promise<void>;
  onDeleteTx: (id: number, type: "spend" | "income") => Promise<void>;
  onSaveBudget: (cat: CatKey, limit: number) => Promise<void>;
  onDeleteBudget: (cat: CatKey) => Promise<void>;
  onSaveGoal: (name: string, target: number, saved: number) => Promise<void>;
  onTopUpGoal: (id: number, delta: number) => Promise<void>;
  onDeleteGoal: (id: number) => Promise<void>;
};

const BUILT_IN_CATS = Object.keys(CAT_STYLE) as BuiltInCatKey[];
const CUSTOM_CAT_OPTION = "__custom__";

function getAvailableCategories(ledger?: LedgerData): CatKey[] {
  const seen = new Set<string>(BUILT_IN_CATS.map((c) => c.toLowerCase()));
  const result: CatKey[] = [...BUILT_IN_CATS];

  const extras = [
    ...(ledger?.transactions ?? []).map((t) => t.cat),
    ...(ledger?.budgets ?? []).map((b) => b.cat),
  ];

  for (const raw of extras) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

const Title = ({
  t,
  s,
  right,
}: {
  t: string;
  s: React.ReactNode;
  right?: React.ReactNode;
}) => (
  <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
    <div className="min-w-0">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
        {t}
      </h1>
      <p className="mt-1 text-sm text-ink/55">{s}</p>
    </div>
    {right && (
      <div className="shrink-0 self-start sm:self-auto [&_button]:whitespace-nowrap">
        {right}
      </div>
    )}
  </div>
);

function ErrorBlock({ onRetry }: { onRetry?: () => void }) {
  const { isAr } = useI18n();
  return (
    <Card>
      <Empty
        icon={<AlertTriangle size={26} className="text-spend" />}
        title={
          isAr ? "تعذّر تحميل ملف العمل هذا" : "We couldn't load this workbook"
        }
        body={
          isAr
            ? "لم يستجب Microsoft Graph. ملف Excel الخاص بك لم يتأثر. تحقق من اتصالك وحاول مرة أخرى."
            : "Microsoft Graph didn't respond. Your Excel file is untouched. Check your connection and try again."
        }
        action={
          <Btn onClick={onRetry}>
            <RefreshCw size={15} /> {isAr ? "إعادة المحاولة" : "Retry"}
          </Btn>
        }
      />
    </Card>
  );
}

function Stat({
  label,
  value,
  delta,
  tone,
  icon: I,
  up,
}: {
  label: string;
  value: string;
  delta: string;
  tone: "income" | "spend" | "save";
  icon: typeof Wallet;
  up?: boolean;
}) {
  const t = {
    income: "bg-income-bg text-income",
    spend: "bg-spend-bg text-spend",
    save: "bg-save-bg text-save",
  }[tone];
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-ink/60">
          {label}
        </span>
        <span className={cx("grid size-8 place-items-center rounded-lg", t)}>
          <I size={16} />
        </span>
      </div>
      <div className="num mt-3 truncate text-xl font-semibold tracking-tight sm:text-[26px]">
        {value}
      </div>
      <div
        className={cx(
          "mt-1 inline-flex items-center gap-1 text-xs font-medium",
          t.split(" ")[1],
        )}
      >
        {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
        {delta}
      </div>
    </Card>
  );
}

function AddTxSheet({
  open,
  onClose,
  onSave,
  year = 2026,
  code = "EGP",
  remaining = 0,
  categories = BUILT_IN_CATS,
}: {
  open: boolean;
  onClose: () => void;
  onSave: PageProps["onAddTx"];
  year?: number;
  code?: string;
  remaining?: number;
  categories?: CatKey[];
}) {
  const { lang, isAr } = useI18n();
  const [type, setType] = useState<"spend" | "income">("spend");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState<CatKey>("Groceries");
  const [isCustomCat, setIsCustomCat] = useState(false);
  const [customCat, setCustomCat] = useState("");
  const [date, setDate] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return today.startsWith(String(year)) ? today : `${year}-01-01`;
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    setDate(today.startsWith(String(year)) ? today : `${year}-01-01`);
  }, [open, year]);

  const safeRemaining = Math.max(0, remaining);
  const parsedAmount = parseFloat(amount);
  const noFundsAvailable = type === "spend" && safeRemaining <= 0;
  const exceedsRemaining =
    type === "spend" &&
    !noFundsAvailable &&
    !isNaN(parsedAmount) &&
    parsedAmount > safeRemaining + 1e-9;
  const missingCustomCat = type === "spend" && isCustomCat && !customCat.trim();
  const isBlocked = noFundsAvailable || exceedsRemaining || missingCustomCat;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!desc.trim() || isNaN(num) || num <= 0 || isBlocked) return;

    const finalCat: CatKey =
      type === "spend" && isCustomCat
        ? normalizeCatName(customCat, categories)
        : cat;

    setSaving(true);
    try {
      await onSave({
        type,
        desc: desc.trim(),
        amount: num,
        cat: finalCat,
        date,
      });
      setDesc("");
      setAmount("");
      setCustomCat("");
      setIsCustomCat(false);
      setCat(finalCat);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose}>
      <h2 className="text-xl font-semibold tracking-tight">
        {isAr ? "إضافة معاملة" : "Add entry"}
      </h2>
      <p className="mt-1 text-sm text-ink/55">
        {isAr ? (
          <>
            تُحفظ مباشرة في{" "}
            <span dir="ltr" className="font-mono">
              Budget_{year}_{code}.xlsx
            </span>{" "}
            على OneDrive.
          </>
        ) : (
          <>
            Writes directly to Budget_{year}_{code}.xlsx on OneDrive.
          </>
        )}
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3.5">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-bg p-1">
          {(["spend", "income"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => setType(k)}
              className={cx(
                "h-9 rounded-lg text-xs font-semibold transition cursor-pointer",
                type === k ? "bg-ink text-white" : "text-ink/60",
              )}
            >
              {k === "spend"
                ? isAr
                  ? "مصروف"
                  : "Spending"
                : isAr
                  ? "دخل"
                  : "Income"}
            </button>
          ))}
        </div>

        <div>
          <label className="text-xs font-medium text-ink/60">
            {isAr ? "الوصف" : "Description"}
          </label>
          <input
            required
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder={
              type === "spend"
                ? isAr
                  ? "مثال: مشتريات كارفور"
                  : "e.g. Carrefour groceries"
                : isAr
                  ? "مثال: الراتب الشهري"
                  : "e.g. Monthly salary"
            }
            className="mt-1 h-10 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-ink"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between gap-1">
              <label className="text-xs font-medium text-ink/60">
                {isAr ? "المبلغ" : "Amount"}
              </label>
              {type === "spend" && (
                <span className="num text-[11px] font-medium text-ink/50">
                  {isAr ? "المتاح:" : "Avail:"}{" "}
                  {fmt(safeRemaining, code, undefined, lang)}
                </span>
              )}
            </div>
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              max={
                type === "spend" && safeRemaining > 0
                  ? safeRemaining
                  : undefined
              }
              disabled={noFundsAvailable}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className={cx(
                "mt-1 h-10 w-full rounded-xl border px-3 text-sm outline-none disabled:cursor-not-allowed disabled:bg-slate-bg disabled:text-ink/40",
                exceedsRemaining || noFundsAvailable
                  ? "border-spend text-spend focus:border-spend"
                  : "border-black/10 focus:border-ink",
              )}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-ink/60">
              {isAr ? "التاريخ" : "Date"}
            </label>
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-ink"
            />
          </div>
        </div>

        {noFundsAvailable && (
          <div className="rounded-xl border border-spend/20 bg-spend-bg/70 p-3 text-xs text-spend">
            <div className="font-semibold">
              {isAr
                ? `لا يوجد رصيد متبقٍ (${fmt(0, code, undefined, lang)})`
                : `No funds remaining (${fmt(0, code, undefined, lang)})`}
            </div>
            <p className="mt-0.5 text-ink/70">
              {isAr
                ? "لم يتبقَّ لديك دخل متاح لتغطية مصروفات جديدة. سجّل دخلاً أولاً."
                : "You don't have any available income left to cover new spendings. Record an income entry first."}
            </p>
            <button
              type="button"
              onClick={() => setType("income")}
              className="mt-2 inline-flex cursor-pointer items-center rounded-lg bg-ink px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
            >
              {isAr ? "التبديل إلى الدخل" : "Switch to Income"}
            </button>
          </div>
        )}

        {exceedsRemaining && (
          <div className="rounded-xl border border-spend/20 bg-spend-bg/70 p-3 text-xs text-spend">
            <div className="font-semibold">
              {isAr ? "يتجاوز الرصيد المتبقي" : "Exceeds remaining balance"}
            </div>
            <p className="mt-0.5 text-ink/70">
              {isAr ? (
                <>
                  المتاح هو{" "}
                  <span className="font-semibold text-ink">
                    {fmt(safeRemaining, code, undefined, lang)}
                  </span>{" "}
                  فقط (ينقصك{" "}
                  <span className="font-semibold text-spend">
                    {fmt(parsedAmount - safeRemaining, code, undefined, lang)}
                  </span>
                  ). قلّل المبلغ أو أضف دخلاً أولاً.
                </>
              ) : (
                <>
                  Only{" "}
                  <span className="font-semibold text-ink">
                    {fmt(safeRemaining, code, undefined, lang)}
                  </span>{" "}
                  is available (short by{" "}
                  <span className="font-semibold text-spend">
                    {fmt(parsedAmount - safeRemaining, code, undefined, lang)}
                  </span>
                  ). Lower the amount or add income first.
                </>
              )}
            </p>
          </div>
        )}

        {type === "spend" && (
          <div className="space-y-2.5">
            <div>
              <label className="text-xs font-medium text-ink/60">
                {isAr ? "الفئة" : "Category"}
              </label>
              <select
                value={isCustomCat ? CUSTOM_CAT_OPTION : cat}
                disabled={noFundsAvailable}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_CAT_OPTION) {
                    setIsCustomCat(true);
                  } else {
                    setIsCustomCat(false);
                    setCat(val);
                  }
                }}
                className="mt-1 h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-ink cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-bg disabled:text-ink/40"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {catLabel(c, lang)}
                  </option>
                ))}
                <option value={CUSTOM_CAT_OPTION}>
                  {isAr ? "+ فئة مخصصة…" : "+ Custom category…"}
                </option>
              </select>
            </div>

            {isCustomCat && (
              <div>
                <label className="text-xs font-medium text-ink/60">
                  {isAr ? "اسم الفئة الجديدة" : "Custom category name"}
                </label>
                <input
                  required
                  autoFocus
                  maxLength={32}
                  disabled={noFundsAvailable}
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                  placeholder={
                    isAr
                      ? "مثال: الاشتراكات، الهدايا، التعليم"
                      : "e.g. Subscriptions, Gifts, Education"
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-ink"
                />
              </div>
            )}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 pt-2">
          <Btn type="button" variant="ghost" onClick={onClose}>
            {isAr ? "إلغاء" : "Cancel"}
          </Btn>
          <Btn type="submit" disabled={saving || isBlocked}>
            {saving
              ? isAr
                ? "جارٍ الحفظ في Excel…"
                : "Saving to Excel…"
              : isAr
                ? "حفظ في OneDrive"
                : "Save to OneDrive"}
          </Btn>
        </div>
      </form>
    </Sheet>
  );
}

function Bars({ ledger }: { ledger: LedgerData }) {
  const { isAr } = useI18n();
  const monthly = MONTHS.map((_, idx) => {
    const mStr = `-${String(idx + 1).padStart(2, "0")}-`;
    const inc = ledger.income
      .filter((i) => i.date.includes(mStr))
      .reduce((a, b) => a + b.amount, 0);
    const spd = ledger.transactions
      .filter((t) => t.date.includes(mStr))
      .reduce((a, b) => a + b.amount, 0);
    return inc > 0 || spd > 0 ? { i: inc, s: spd } : null;
  });

  const max = Math.max(1, ...monthly.flatMap((d) => (d ? [d.i, d.s] : [0])));
  const currentMonth = new Date().getMonth();

  return (
    <div className="flex h-44 items-end gap-0.5 sm:gap-3">
      {MONTHS.map((m, i) => {
        const d = monthly[i];
        return (
          <div key={m} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-36 w-full items-end justify-center gap-[3px]">
              {d ? (
                <>
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(4, (d.i / max) * 100)}%` }}
                    transition={{
                      delay: i * 0.03,
                      type: "spring",
                      damping: 20,
                    }}
                    className="w-full max-w-[14px] flex-1 rounded-t-md bg-[#A5D6A7]"
                  />
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(4, (d.s / max) * 100)}%` }}
                    transition={{
                      delay: i * 0.03 + 0.04,
                      type: "spring",
                      damping: 20,
                    }}
                    className="w-full max-w-[14px] flex-1 rounded-t-md bg-[#EF9A9A]"
                  />
                </>
              ) : (
                <div className="h-1 w-full max-w-[14px] rounded-full bg-black/[0.06]" />
              )}
            </div>
            <span
              className={cx(
                "text-[10px] sm:text-[11px]",
                i === currentMonth ? "font-semibold" : "text-ink/45",
              )}
            >
              {isAr ? MONTHS_AR[i] : m}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Donut({ transactions }: { transactions: Tx[] }) {
  const { lang, isAr } = useI18n();
  const totalSpent = transactions.reduce((a, b) => a + b.amount, 0);

  const byMap = new Map<CatKey, number>();
  for (const t of transactions) {
    byMap.set(t.cat, (byMap.get(t.cat) ?? 0) + t.amount);
  }
  const by = Array.from(byMap.entries())
    .map(([c, v]) => ({ c, v }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);

  const R = 52;
  const C = 2 * Math.PI * R;
  let off = 0;

  if (!by.length || totalSpent <= 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-ink/45">
        {isAr ? "لا توجد مصروفات مسجلة بعد" : "No spendings recorded yet"}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 140 140" className="-rotate-90">
          <circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke="#F1F3F4"
            strokeWidth="16"
          />
          {by.map((x) => {
            const l = (x.v / totalSpent) * C;
            const style = getCatStyle(x.c);
            const el = (
              <circle
                key={x.c}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={style.dot}
                strokeWidth="16"
                strokeDasharray={`${Math.max(l - 2, 0)} ${C}`}
                strokeDashoffset={-off}
              />
            );
            off += l;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[11px] text-ink/50">
              {isAr ? "المصروف" : "Spent"}
            </div>
            <div className="num text-lg font-semibold">
              {Math.round(totalSpent).toLocaleString("en-US")}
            </div>
          </div>
        </div>
      </div>
      <div className="w-full space-y-2">
        {by.slice(0, 5).map((x) => {
          const style = getCatStyle(x.c);
          return (
            <div key={x.c} className="flex items-center gap-2.5 text-sm">
              <span
                style={{ background: style.dot }}
                className="size-2.5 rounded-full"
              />
              <span className="flex-1 truncate">{catLabel(x.c, lang)}</span>
              <span className="num text-ink/60">
                {Math.round((x.v / totalSpent) * 100)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TxRow({
  t,
  code,
  onDelete,
  rowId,
  highlighted = false,
}: {
  t: Tx;
  code: string;
  onDelete?: (id: number) => void;
  rowId?: string;
  highlighted?: boolean;
}) {
  const { lang, isAr } = useI18n();
  const catStyle = getCatStyle(t.cat);
  return (
    <div
      id={rowId}
      className={cx(
        "group flex scroll-mt-28 items-center gap-3 px-3.5 py-3.5 transition-colors duration-500 sm:px-5",
        highlighted
          ? "bg-save-bg/80 ring-2 ring-inset ring-save/35"
          : "hover:bg-slate-bg/50",
      )}
    >
      <div
        style={{ background: catStyle.bg, color: catStyle.fg }}
        className="grid size-10 shrink-0 place-items-center rounded-xl"
      >
        <ArrowUpRight size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{t.desc}</span>
          {t.pending && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3E0] px-2 py-0.5 text-[10px] font-medium text-[#E65100]">
              <CloudOff size={10} />
              {isAr ? "قيد الانتظار" : "Queued"}
            </span>
          )}
        </div>
        <div className="mt-0.5 text-xs text-ink/50 sm:hidden">
          {dayLabel(t.date, lang)}
        </div>
      </div>
      <span className="hidden w-28 text-sm text-ink/55 sm:block">
        {dayLabel(t.date, lang)}
      </span>
      <span className="hidden w-32 sm:block">
        <CatBadge cat={t.cat} />
      </span>
      <div className="flex flex-col items-end gap-1 sm:block">
        <span className="num block whitespace-nowrap text-end text-sm font-semibold text-spend sm:min-w-24">
          −{fmt(t.amount, code, undefined, lang)}
        </span>
        <span className="sm:hidden">
          <CatBadge cat={t.cat} />
        </span>
      </div>
      {onDelete && (
        <div className="flex gap-1 lg:opacity-0 lg:transition lg:group-hover:opacity-100">
          <button
            onClick={() => onDelete(t.id)}
            title={isAr ? "حذف المعاملة" : "Delete transaction"}
            className="cursor-pointer grid size-8 place-items-center rounded-lg text-spend hover:bg-white"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function RowsSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="divide-y divide-black/[0.05]">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <Skeleton className="size-10 !rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

export function Dashboard({
  state,
  code,
  year = 2026,
  ledger,
  onAddTx,
  onDeleteTx,
}: PageProps) {
  const { lang, isAr } = useI18n();
  const [addOpen, setAddOpen] = useState(false);

  const categories = getAvailableCategories(ledger);
  const totalSpent = ledger.transactions.reduce((a, b) => a + b.amount, 0);
  const totalIncome = ledger.income.reduce((a, b) => a + b.amount, 0);
  const available = totalIncome + ledger.rollover;
  const net = Math.max(0, available - totalSpent);
  const pctUsed =
    available > 0
      ? Math.min(100, Math.round((totalSpent / available) * 100))
      : totalSpent > 0
        ? 100
        : 0;

  const isEmpty =
    state === "empty" ||
    (state === "ready" &&
      ledger.transactions.length === 0 &&
      ledger.income.length === 0);

  const openExcel = () => {
    window.open(
      ledger.webUrl || "https://onedrive.live.com",
      "_blank",
      "noopener",
    );
  };

  if (state === "error") {
    return (
      <>
        <Title
          t={isAr ? "لوحة التحكم" : "Dashboard"}
          s={
            <span dir="ltr">
              OneDrive / Apps / Keep / Budget_{year}_{code}.xlsx
            </span>
          }
        />
        <ErrorBlock />
      </>
    );
  }

  if (state === "loading") {
    return (
      <>
        <Title
          t={isAr ? "لوحة التحكم" : "Dashboard"}
          s={
            isAr
              ? "جارٍ تحميل ملف العمل من OneDrive…"
              : "Loading OneDrive workbook…"
          }
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Skeleton className="col-span-2 h-44" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Card className="mt-4">
          <RowsSkeleton />
        </Card>
      </>
    );
  }

  if (isEmpty) {
    return (
      <>
        <Title
          t={isAr ? "لوحة التحكم" : "Dashboard"}
          s={
            isAr ? (
              <>
                <span dir="ltr">
                  Budget_{year}_{code}.xlsx
                </span>{" "}
                · جاهز
              </>
            ) : (
              `Budget_${year}_${code}.xlsx · Ready`
            )
          }
          right={
            <div className="flex gap-2">
              <Btn variant="ghost" onClick={openExcel}>
                <FileSpreadsheet size={16} />{" "}
                {isAr ? "فتح في Excel" : "Open in Excel"}{" "}
                <ExternalLink size={13} />
              </Btn>
              <Btn onClick={() => setAddOpen(true)}>
                <Plus size={16} /> {isAr ? "إضافة" : "Add"}
              </Btn>
            </div>
          }
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="col-span-2 bg-slate-bg p-5 sm:p-6">
            <div className="text-sm font-medium text-ink/60">
              {isAr ? "صافي المبلغ المتبقي" : "Net Amount Remaining"}
            </div>
            <div className="num mt-3 text-4xl font-semibold sm:text-5xl">
              {fmt(ledger.rollover, code, undefined, lang)}
            </div>
            <div className="mt-2 text-sm text-ink/50">
              {isAr ? (
                <>
                  متصل بـ{" "}
                  <span dir="ltr">
                    OneDrive/Apps/Keep/Budget_{year}_{code}.xlsx
                  </span>
                </>
              ) : (
                `Connected to OneDrive/Apps/Keep/Budget_${year}_${code}.xlsx`
              )}
            </div>
          </Card>
          <Stat
            label={isAr ? "الدخل" : "Income"}
            value={fmt(0, code, undefined, lang)}
            delta={isAr ? "لا توجد إدخالات بعد" : "No entries yet"}
            tone="income"
            icon={ArrowDownLeft}
            up
          />
          <Stat
            label={isAr ? "المصروفات" : "Spendings"}
            value={fmt(0, code, undefined, lang)}
            delta={isAr ? "لا توجد إدخالات بعد" : "No entries yet"}
            tone="spend"
            icon={ArrowUpRight}
          />
        </div>
        <Card className="mt-4">
          <Empty
            icon={<Receipt size={26} />}
            title={
              isAr
                ? `ملف Excel لعام ${year} جاهز`
                : `Your ${year} Excel sheet is ready`
            }
            body={
              isAr
                ? "أضف أول دخل أو مصروف ليظهر هنا وفي ملف OneDrive الخاص بك فوراً."
                : "Add your first income or spending and it will appear here and in your OneDrive workbook instantly."
            }
            action={
              <Btn onClick={() => setAddOpen(true)}>
                <Plus size={16} />{" "}
                {isAr ? "إضافة أول معاملة" : "Add first transaction"}
              </Btn>
            }
          />
        </Card>
        <AddTxSheet
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onSave={onAddTx}
          year={year}
          code={code}
          remaining={net}
          categories={categories}
        />
      </>
    );
  }

  const recent = [...ledger.transactions].reverse().slice(0, 6);

  return (
    <>
      <Title
        t={isAr ? "لوحة التحكم" : "Dashboard"}
        s={
          isAr ? (
            <>
              <span dir="ltr">
                Budget_{year}_{code}.xlsx
              </span>{" "}
              · مزامنة مباشرة مع OneDrive
            </>
          ) : (
            `Budget_${year}_${code}.xlsx · Live OneDrive Sync`
          )
        }
        right={
          <div className="flex gap-2">
            <Btn
              variant="ghost"
              onClick={openExcel}
              className="h-9 px-3.5 sm:h-10 sm:px-4"
            >
              <FileSpreadsheet size={16} />{" "}
              {isAr ? "فتح في Excel" : "Open in Excel"}{" "}
              <ExternalLink size={13} />
            </Btn>
            <Btn
              onClick={() => setAddOpen(true)}
              className="h-9 px-3.5 sm:h-10 sm:px-4"
            >
              <Plus size={16} /> {isAr ? "إضافة" : "Add"}
            </Btn>
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative col-span-2 overflow-hidden rounded-2xl border border-black/[0.06] bg-slate-bg p-5 sm:p-7"
        >
          <div className="relative">
            <div className="flex items-center gap-2 text-sm font-medium text-ink/60">
              <Wallet size={16} />{" "}
              {isAr ? "صافي المبلغ المتبقي" : "Net Amount Remaining"}
            </div>
            <div className="num mt-4 text-[clamp(2rem,10vw,2.75rem)] font-semibold leading-none tracking-tight sm:text-6xl">
              {fmt(net, code, undefined, lang)}
            </div>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
              <span className="rounded-full bg-income-bg px-2.5 py-1 text-income">
                +{fmt(totalIncome, code, undefined, lang)}{" "}
                {isAr ? "دخل" : "income"}
              </span>
              <span className="rounded-full bg-save-bg px-2.5 py-1 text-save">
                +{fmt(ledger.rollover, code, undefined, lang)}{" "}
                {isAr ? "رصيد مرحّل" : "rollover"}
              </span>
              <span className="rounded-full bg-spend-bg px-2.5 py-1 text-spend">
                −{fmt(totalSpent, code, undefined, lang)}{" "}
                {isAr ? "مصروف" : "spent"}
              </span>
            </div>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-white">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pctUsed}%` }}
                transition={{ duration: 0.9 }}
                className="h-full rounded-full bg-[#EF9A9A]"
              />
            </div>
            <div className="mt-2 text-xs text-ink/50">
              {isAr
                ? `تم استخدام ${pctUsed}% من الرصيد المتاح`
                : `${pctUsed}% of available funds used`}
            </div>
          </div>
        </motion.div>
        <Stat
          label={isAr ? "الدخل" : "Income"}
          value={fmt(totalIncome, code, undefined, lang)}
          delta={
            isAr
              ? `${ledger.income.length} ${ledger.income.length === 1 ? "مصدر" : "مصادر"}`
              : `${ledger.income.length} ${ledger.income.length === 1 ? "source" : "sources"}`
          }
          tone="income"
          icon={ArrowDownLeft}
          up
        />
        <Stat
          label={isAr ? "المصروفات" : "Spendings"}
          value={fmt(totalSpent, code, undefined, lang)}
          delta={
            isAr
              ? `${ledger.transactions.length} ${ledger.transactions.length === 1 ? "معاملة" : "معاملات"}`
              : `${ledger.transactions.length} ${ledger.transactions.length === 1 ? "entry" : "entries"}`
          }
          tone="spend"
          icon={ArrowUpRight}
        />
        <Card className="col-span-2 p-4 sm:p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">
                {isAr ? "نظرة عامة سنوية" : "Yearly overview"}
              </h3>
              <p className="text-xs text-ink/50">
                {isAr ? `ورقة Master · ${year}` : `Master sheet · ${year}`}
              </p>
            </div>
            <div className="flex gap-3 text-xs text-ink/55">
              <span className="flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-[#A5D6A7]" />
                {isAr ? "الدخل" : "Income"}
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-[#EF9A9A]" />
                {isAr ? "المصروف" : "Spent"}
              </span>
            </div>
          </div>
          <Bars ledger={ledger} />
        </Card>
        <Card className="col-span-2 p-4 sm:p-5">
          <h3 className="mb-5 font-semibold">
            {isAr ? "أين ذهبت أموالك" : "Where it went"}
          </h3>
          <Donut transactions={ledger.transactions} />
        </Card>
        <Card className="col-span-2 lg:col-span-4">
          <div className="flex items-center justify-between px-4 pb-1 pt-5 sm:px-5">
            <h3 className="font-semibold">
              {isAr ? "أحدث المصروفات" : "Recent spendings"}
            </h3>
            <span className="text-xs text-ink/45">
              {isAr ? "متزامن مع Excel" : "Synced with Excel"}
            </span>
          </div>
          <div className="divide-y divide-black/[0.05]">
            {recent.map((t, idx) => (
              <TxRow
                key={`${t.id}-${idx}`}
                t={t}
                code={code}
                onDelete={(id) => onDeleteTx(id, "spend")}
              />
            ))}
          </div>
        </Card>
      </div>
      <AddTxSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={onAddTx}
        year={year}
        code={code}
        remaining={net}
        categories={categories}
      />
    </>
  );
}

export function Transactions({
  state,
  code,
  year = 2026,
  ledger,
  onAddTx,
  onDeleteTx,
  focusedTx,
}: PageProps & { focusedTx?: FocusedTx | null }) {
  const { lang, isAr } = useI18n();
  const [f, setF] = useState<"All" | CatKey>("All");
  const [tab, setTab] = useState<"spend" | "income">("spend");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const categories = getAvailableCategories(ledger);

  useEffect(() => {
    if (f !== "All" && !categories.includes(f)) {
      setF("All");
    }
  }, [categories, f]);

  useEffect(() => {
    if (!focusedTx) return;
    setTab(focusedTx.kind);
    setF("All");
    setMonthFilter("ALL");

    const key = `${focusedTx.kind}-${focusedTx.id}`;
    setHighlightedKey(key);

    const scrollTimer = window.setTimeout(() => {
      document
        .getElementById(`tx-row-${key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);

    const clearTimer = window.setTimeout(() => {
      setHighlightedKey((prev) => (prev === key ? null : prev));
    }, 2400);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusedTx]);

  const totalSpent = ledger.transactions.reduce((a, b) => a + b.amount, 0);
  const totalIncome = ledger.income.reduce((a, b) => a + b.amount, 0);
  const net = Math.max(0, totalIncome + ledger.rollover - totalSpent);

  const filteredSpend = ledger.transactions.filter((t) => {
    const catOk = f === "All" || t.cat === f;
    const monthOk = monthFilter === "ALL" || t.date.slice(5, 7) === monthFilter;
    return catOk && monthOk;
  });

  const filteredIncome = ledger.income.filter(
    (i) => monthFilter === "ALL" || i.date.slice(5, 7) === monthFilter,
  );

  const weeks = [1, 2, 3, 4].map((w) => {
    const startDay = (w - 1) * 7 + 1;
    const endDay = w === 4 ? 31 : w * 7;
    const rows = filteredSpend.filter((t) => {
      const day = parseInt(t.date.slice(8, 10), 10) || 1;
      return day >= startDay && day <= endDay;
    });
    return {
      label: isAr ? `الأسبوع ${w}` : `Week ${w}`,
      range: isAr
        ? `الأيام ${startDay} – ${endDay}`
        : `Days ${startDay} – ${endDay}`,
      rows,
    };
  });

  const openExcel = () => {
    window.open(
      ledger.webUrl || "https://onedrive.live.com",
      "_blank",
      "noopener",
    );
  };

  return (
    <>
      <Title
        t={isAr ? "المعاملات" : "Transactions"}
        s={isAr ? `سجل OneDrive لعام ${year}` : `${year} OneDrive ledger`}
        right={
          <div className="flex gap-2">
            <Btn
              variant="ghost"
              onClick={openExcel}
              className="h-9 px-3.5 sm:h-10 sm:px-4"
            >
              <FileSpreadsheet size={16} />{" "}
              {isAr ? "فتح في Excel" : "Open in Excel"}{" "}
              <ExternalLink size={13} />
            </Btn>
            <Btn
              onClick={() => setAddOpen(true)}
              className="h-9 px-3.5 sm:h-10 sm:px-4"
            >
              <Plus size={16} /> {isAr ? "إضافة معاملة" : "Add Entry"}
            </Btn>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-black/[0.06]">
          {(["spend", "income"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cx(
                "h-8 rounded-lg px-4 text-sm font-medium transition cursor-pointer",
                tab === k ? "bg-ink text-white" : "text-ink/55",
              )}
            >
              {k === "spend"
                ? isAr
                  ? "المصروفات"
                  : "Spendings"
                : isAr
                  ? "الدخل"
                  : "Income"}
            </button>
          ))}
        </div>
        <div className="flex h-10 items-center gap-2 rounded-xl bg-white px-3 text-sm ring-1 ring-black/[0.06]">
          <Filter size={14} />
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="bg-transparent text-sm outline-none cursor-pointer"
          >
            <option value="ALL">{isAr ? `كل ${year}` : `All ${year}`}</option>
            {MONTHS.map((m, idx) => (
              <option key={m} value={String(idx + 1).padStart(2, "0")}>
                {isAr ? MONTHS_AR[idx] : m} {year}
              </option>
            ))}
          </select>
        </div>
      </div>
      {tab === "spend" && state === "ready" && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
          {(["All", ...categories] as ("All" | CatKey)[]).map((c) => (
            <button
              key={c}
              onClick={() => setF(c)}
              className={cx(
                "h-8 shrink-0 rounded-full px-3.5 text-xs font-medium transition cursor-pointer",
                f === c
                  ? "bg-ink text-white"
                  : "bg-white text-ink/65 ring-1 ring-black/[0.08]",
              )}
            >
              {c === "All" ? (isAr ? "الكل" : "All") : catLabel(c, lang)}
            </button>
          ))}
        </div>
      )}
      {state === "loading" && (
        <Card>
          <RowsSkeleton n={8} />
        </Card>
      )}
      {state === "error" && <ErrorBlock />}
      {state === "ready" && tab === "income" && (
        <>
          {filteredIncome.length === 0 && ledger.rollover === 0 ? (
            <Card>
              <Empty
                icon={<ArrowDownLeft size={26} />}
                title={
                  isAr ? "لا توجد إدخالات دخل بعد" : "No income entries yet"
                }
                body={
                  isAr
                    ? "سجّل راتبك أو أرباحك المستقلة لمتابعة الرصيد المتاح."
                    : "Record your salary, freelance payouts, or gifts to track available funds."
                }
                action={
                  <Btn onClick={() => setAddOpen(true)}>
                    <Plus size={16} /> {isAr ? "إضافة دخل" : "Add Income"}
                  </Btn>
                }
              />
            </Card>
          ) : (
            <Card>
              <div className="flex items-center justify-between rounded-t-2xl bg-income-bg px-5 py-4 text-income">
                <b className="text-sm">
                  {isAr ? "سجل الدخل" : "Income Ledger"}
                </b>
                <span className="num text-sm font-semibold">
                  +{fmt(totalIncome, code, undefined, lang)}
                </span>
              </div>
              <div className="divide-y divide-black/[0.05]">
                {filteredIncome.map((i, idx) => (
                  <div
                    key={`${i.id}-${idx}`}
                    id={`tx-row-income-${i.id}`}
                    className={cx(
                      "flex scroll-mt-28 items-center gap-3 px-5 py-4 transition-colors duration-500",
                      highlightedKey === `income-${i.id}` &&
                        "bg-save-bg/80 ring-2 ring-inset ring-save/35",
                    )}
                  >
                    <div className="grid size-10 place-items-center rounded-xl bg-income-bg text-income">
                      <ArrowDownLeft size={17} />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium">{i.src}</div>
                      <div className="text-xs text-ink/50">
                        {dayLabel(i.date, lang)}
                      </div>
                    </div>
                    <span className="num text-sm font-semibold text-income">
                      +{fmt(i.amount, code, undefined, lang)}
                    </span>
                    <button
                      onClick={() => onDeleteTx(i.id, "income")}
                      title={isAr ? "حذف الدخل" : "Delete income"}
                      className="cursor-pointer grid size-8 place-items-center rounded-lg text-spend hover:bg-slate-bg"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {ledger.rollover > 0 && (
                  <div className="flex items-center gap-3 px-5 py-4">
                    <div className="grid size-10 place-items-center rounded-xl bg-save-bg text-save">
                      <Wallet size={17} />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium">
                        {isAr ? "الرصيد المرحّل" : "Rollover savings"}
                      </div>
                      <div className="text-xs text-ink/50">
                        {isAr ? "مرحّل من السابق" : "Carried forward"}
                      </div>
                    </div>
                    <span className="num text-sm font-semibold text-save">
                      +{fmt(ledger.rollover, code, undefined, lang)}
                    </span>
                  </div>
                )}
              </div>
            </Card>
          )}
        </>
      )}
      {state === "ready" && tab === "spend" && (
        <>
          {filteredSpend.length === 0 ? (
            <Card>
              <Empty
                icon={<Receipt size={26} />}
                title={isAr ? "لا توجد مصروفات مسجلة" : "No spendings recorded"}
                body={
                  isAr ? (
                    <>
                      تُجمّع المصروفات في كتل أسبوعية وتُحفظ تلقائياً في{" "}
                      <span dir="ltr" className="font-mono">
                        Budget_{year}_{code}.xlsx
                      </span>
                      .
                    </>
                  ) : (
                    `Spendings are grouped into weekly blocks and saved automatically to Budget_${year}_${code}.xlsx.`
                  )
                }
                action={
                  <Btn onClick={() => setAddOpen(true)}>
                    <Plus size={16} />{" "}
                    {isAr ? "إضافة معاملة" : "Add Transaction"}
                  </Btn>
                }
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {weeks.map((w) => {
                if (!w.rows.length) return null;
                const tot = w.rows.reduce((a, b) => a + b.amount, 0);
                return (
                  <Card key={w.label} className="overflow-hidden">
                    <div className="flex items-center justify-between bg-spend-bg/60 px-5 py-3">
                      <div>
                        <b className="text-sm">{w.label}</b>
                        <span className="ms-2 text-xs text-ink/50">
                          {w.range}
                        </span>
                      </div>
                      <span className="num text-sm font-semibold text-spend">
                        −{fmt(tot, code, undefined, lang)}
                      </span>
                    </div>
                    <div className="hidden border-b border-black/[0.05] px-5 py-2 text-[11px] font-medium uppercase tracking-wider text-ink/40 sm:flex">
                      <span className="flex-1 ps-[52px]">
                        {isAr ? "الوصف" : "Description"}
                      </span>
                      <span className="w-28">{isAr ? "التاريخ" : "Date"}</span>
                      <span className="w-32">
                        {isAr ? "الفئة" : "Category"}
                      </span>
                      <span className="w-24 text-end">
                        {isAr ? "المبلغ" : "Price"}
                      </span>
                      <span className="w-[44px]" />
                    </div>
                    <div className="divide-y divide-black/[0.05]">
                      {w.rows.map((t, idx) => (
                        <TxRow
                          key={`${t.id}-${idx}`}
                          rowId={`tx-row-spend-${t.id}`}
                          highlighted={highlightedKey === `spend-${t.id}`}
                          t={t}
                          code={code}
                          onDelete={(id) => onDeleteTx(id, "spend")}
                        />
                      ))}
                    </div>
                  </Card>
                );
              })}
              <Card className="grid grid-cols-2 gap-px overflow-hidden bg-black/[0.06] sm:grid-cols-4">
                {[
                  [
                    isAr ? "إجمالي المصروفات" : "Total spent",
                    fmt(totalSpent, code, undefined, lang),
                  ],
                  [
                    isAr ? "المتوسط / أسبوع" : "Avg / week",
                    fmt(totalSpent / 4, code, undefined, lang),
                  ],
                  [
                    isAr ? "الأكبر" : "Largest",
                    fmt(
                      Math.max(0, ...filteredSpend.map((x) => x.amount)),
                      code,
                      undefined,
                      lang,
                    ),
                  ],
                  [
                    isAr ? "المعاملات" : "Transactions",
                    String(filteredSpend.length),
                  ],
                ].map(([l, v]) => (
                  <div key={l} className="bg-white p-5">
                    <div className="text-xs text-ink/50">{l}</div>
                    <div className="num mt-1 text-xl font-semibold">{v}</div>
                  </div>
                ))}
              </Card>
            </div>
          )}
        </>
      )}
      <AddTxSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={onAddTx}
        year={year}
        code={code}
        remaining={net}
        categories={categories}
      />
    </>
  );
}

function formatMoney(amount: number, code: string, lang: Lang = "en"): string {
  return fmt(amount, code, undefined, lang);
}

export interface PageActionProps {
  state: DataState;
  code: string;
  year?: number;
  ledger: LedgerData;
  onSaveBudget?: (cat: CatKey, limit: number) => void | Promise<void>;
  onDeleteBudget?: (cat: CatKey) => void | Promise<void>;
  onSaveGoal?: (
    name: string,
    target: number,
    saved: number,
  ) => void | Promise<void>;
  onTopUpGoal?: (id: number, delta: number) => void | Promise<void>;
  onDeleteGoal?: (id: number) => void | Promise<void>;
}

export function Budgets({
  state,
  code,
  year = 2026,
  ledger,
  onSaveBudget,
  onDeleteBudget,
}: PageActionProps) {
  const { lang, isAr } = useI18n();
  const catKeys = getAvailableCategories(ledger);
  const defaultCat = (catKeys[0] ?? "Groceries") as CatKey;

  const [open, setOpen] = useState(false);
  const [selectedCat, setSelectedCat] = useState<CatKey>(defaultCat);
  const [isCustomCat, setIsCustomCat] = useState(false);
  const [customCat, setCustomCat] = useState("");
  const [limitInput, setLimitInput] = useState("");
  const [removingCat, setRemovingCat] = useState<CatKey | null>(null);

  const transactions = Array.isArray(ledger?.transactions)
    ? ledger.transactions
    : [];
  const rawBudgets = Array.isArray(ledger?.budgets) ? ledger.budgets : [];

  const monthPrefix = new Date().toISOString().slice(0, 7);
  const spentByCat = transactions.reduce<Record<string, number>>((acc, tx) => {
    if (tx?.date?.startsWith(monthPrefix)) {
      acc[tx.cat] = (acc[tx.cat] ?? 0) + (Number(tx.amount) || 0);
    }
    return acc;
  }, {});

  const openEditor = (cat?: CatKey) => {
    const targetCat = cat ?? defaultCat;
    const existing = rawBudgets.find((b) => b.cat === targetCat);
    setIsCustomCat(false);
    setCustomCat("");
    setSelectedCat(targetCat);
    setLimitInput(existing ? String(existing.limit) : "");
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(limitInput);
    const finalCat: CatKey = isCustomCat
      ? normalizeCatName(customCat, catKeys)
      : selectedCat;

    if (!limit || limit <= 0 || !onSaveBudget) return;
    if (isCustomCat && !customCat.trim()) return;

    await onSaveBudget(finalCat, limit);
    setOpen(false);
    setLimitInput("");
    setCustomCat("");
    setIsCustomCat(false);
  };

  const handleConfirmDelete = async () => {
    if (!removingCat || !onDeleteBudget) return;
    await onDeleteBudget(removingCat);
    setRemovingCat(null);
  };

  if (state === "loading") {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-white" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-36 animate-pulse rounded-3xl bg-white" />
          <div className="h-36 animate-pulse rounded-3xl bg-white" />
        </div>
      </div>
    );
  }

  const budgets = state === "empty" ? [] : rawBudgets;
  const totalLimit = budgets.reduce(
    (sum, b) => sum + (Number(b.limit) || 0),
    0,
  );
  const totalSpent = budgets.reduce(
    (sum, b) => sum + (spentByCat[b.cat] ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/5 bg-white p-6 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-ink/45">
            {isAr ? "الحدود الشهرية للفئات" : "Monthly Category Caps"}
          </div>
          <div className="num mt-1 text-2xl font-semibold tracking-tight text-ink">
            {formatMoney(totalSpent, code, lang)}{" "}
            <span className="text-base font-normal text-ink/45">
              / {formatMoney(totalLimit, code, lang)}
            </span>
          </div>
        </div>
        <Btn onClick={() => openEditor()}>
          <Plus size={16} /> {isAr ? "تعيين ميزانية" : "Set budget"}
        </Btn>
      </div>

      {budgets.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-black/10 bg-white p-10 text-center">
          <p className="text-sm font-medium text-ink">
            {isAr
              ? "لم يتم تحديد حدود شهرية للفئات بعد"
              : "No monthly budget caps set yet"}
          </p>
          <p className="mt-1 text-xs text-ink/55">
            {isAr ? (
              <>
                حدّد سقفاً للإنفاق لأي فئة لمتابعتها هنا وفي ورقة{" "}
                <span dir="ltr" className="font-mono">
                  Budgets
                </span>
                .
              </>
            ) : (
              <>
                Set a spending limit for any category to track it here and in{" "}
                <span className="font-mono">Budgets</span>.
              </>
            )}
          </p>
          <div className="mt-4 inline-block">
            <Btn onClick={() => openEditor()}>
              <Plus size={16} />{" "}
              {isAr ? "إنشاء أول ميزانية" : "Create first budget"}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {budgets.map((b, idx) => {
            const limit = Number(b.limit) || 0;
            const spent = spentByCat[b.cat] ?? 0;
            const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
            const over = spent > limit;
            const close = !over && spent >= limit * 0.8;
            const style = getCatStyle(b.cat);

            return (
              <div
                key={`${b.cat}-${idx}`}
                className="rounded-3xl border border-black/5 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="rounded-xl px-2.5 py-1 text-xs font-semibold"
                      style={{ backgroundColor: style.bg, color: style.fg }}
                    >
                      {catLabel(b.cat, lang)}
                    </span>
                    <span
                      className={cx(
                        "text-xs font-medium",
                        over
                          ? "text-spend"
                          : close
                            ? "text-amber-600"
                            : "text-emerald-700",
                      )}
                    >
                      {over
                        ? isAr
                          ? "تجاوز الحد"
                          : "Over limit"
                        : close
                          ? isAr
                            ? "قريب من الحد"
                            : "Close to limit"
                          : isAr
                            ? "ضمن الحد"
                            : "On track"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditor(b.cat)}
                      title={isAr ? "تعديل الحد" : "Edit limit"}
                      className="grid size-8 place-items-center rounded-xl text-ink/50 transition hover:bg-slate-bg hover:text-ink cursor-pointer"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemovingCat(b.cat)}
                      title={
                        isAr ? "إزالة حد الميزانية" : "Remove budget limit"
                      }
                      className="grid size-8 place-items-center rounded-xl text-ink/50 transition hover:bg-spend-bg hover:text-spend cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between">
                  <span className="num text-lg font-semibold text-ink">
                    {formatMoney(spent, code, lang)}
                  </span>
                  <span className="num text-xs text-ink/50">
                    {isAr ? "من" : "of"} {formatMoney(limit, code, lang)}
                  </span>
                </div>

                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-bg">
                  <div
                    className={cx(
                      "h-full rounded-full transition-all",
                      over ? "bg-spend" : close ? "bg-amber-500" : "bg-ink",
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)}>
        <form onSubmit={handleSave}>
          <h2 className="text-xl font-semibold tracking-tight">
            {isAr ? "تعيين الميزانية الشهرية" : "Set monthly budget"}
          </h2>
          <p className="mt-1 text-sm text-ink/55">
            {isAr ? (
              <>
                يُحدّث الحد الشهري في ورقة{" "}
                <span dir="ltr" className="font-mono">
                  Budgets
                </span>{" "}
                على OneDrive.
              </>
            ) : (
              <>
                Updates the monthly cap in{" "}
                <span className="font-mono">Budgets</span> on OneDrive.
              </>
            )}
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                {isAr ? "الفئة" : "Category"}
              </label>
              <select
                value={isCustomCat ? CUSTOM_CAT_OPTION : selectedCat}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  if (nextVal === CUSTOM_CAT_OPTION) {
                    setIsCustomCat(true);
                    setLimitInput("");
                  } else {
                    setIsCustomCat(false);
                    setSelectedCat(nextVal);
                    const existing = rawBudgets.find((b) => b.cat === nextVal);
                    setLimitInput(existing ? String(existing.limit) : "");
                  }
                }}
                className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink cursor-pointer"
              >
                {catKeys.map((cat) => (
                  <option key={cat} value={cat}>
                    {catLabel(cat, lang)}
                  </option>
                ))}
                <option value={CUSTOM_CAT_OPTION}>
                  {isAr ? "+ فئة مخصصة…" : "+ Custom category…"}
                </option>
              </select>
            </div>

            {isCustomCat && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                  {isAr ? "اسم الفئة الجديدة" : "Custom category name"}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={32}
                  placeholder={
                    isAr
                      ? "مثال: الاشتراكات، الهدايا، التعليم"
                      : "e.g. Subscriptions, Gifts, Education"
                  }
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                {isAr
                  ? `الحد الشهري (${currencyLabel(code, lang)})`
                  : `Monthly Limit (${code})`}
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                placeholder="0.00"
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base font-medium text-ink outline-none focus:border-ink"
              />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Btn type="button" variant="ghost" onClick={() => setOpen(false)}>
              {isAr ? "إلغاء" : "Cancel"}
            </Btn>
            <Btn type="submit" disabled={isCustomCat && !customCat.trim()}>
              {isAr ? "حفظ الميزانية" : "Save budget"}
            </Btn>
          </div>
        </form>
      </Sheet>

      <Sheet open={removingCat !== null} onClose={() => setRemovingCat(null)}>
        <div className="grid size-12 place-items-center rounded-2xl bg-spend-bg text-spend">
          <Trash2 size={22} />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">
          {removingCat
            ? isAr
              ? `حذف ميزانية ${catLabel(removingCat, lang)}؟`
              : `Remove ${removingCat} budget?`
            : ""}
        </h2>
        <p className="mt-1.5 text-sm text-ink/55">
          {removingCat &&
            (isAr ? (
              <>
                تبقى معاملاتك المسجلة كما هي، وسيتم مسح الحد الشهري لفئة{" "}
                <span className="font-medium text-ink">
                  {catLabel(removingCat, lang)}
                </span>{" "}
                في{" "}
                <span dir="ltr" className="font-mono">
                  Budget_{year}_{code}.xlsx
                </span>
                .
              </>
            ) : (
              <>
                Your recorded transactions are kept, and the monthly limit for{" "}
                <span className="font-medium text-ink">{removingCat}</span> will
                be cleared in{" "}
                <span className="font-mono">
                  Budget_{year}_{code}.xlsx
                </span>
                .
              </>
            ))}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Btn variant="ghost" onClick={() => setRemovingCat(null)}>
            {isAr ? "إبقاء الحد" : "Keep limit"}
          </Btn>
          <Btn variant="danger" onClick={handleConfirmDelete}>
            {isAr ? "حذف الحد" : "Remove limit"}
          </Btn>
        </div>
      </Sheet>
    </div>
  );
}

export function Savings({
  state,
  code,
  year = 2026,
  ledger,
  onSaveGoal,
  onTopUpGoal,
  onDeleteGoal,
}: PageActionProps) {
  const { lang, isAr } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [initialSavedInput, setInitialSavedInput] = useState("");

  const [topUpGoalId, setTopUpGoalId] = useState<number | null>(null);
  const [topUpAmount, setTopUpAmount] = useState("");
  const [deletingGoalId, setDeletingGoalId] = useState<number | null>(null);

  if (state === "loading") {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-white" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-40 animate-pulse rounded-3xl bg-white" />
          <div className="h-40 animate-pulse rounded-3xl bg-white" />
        </div>
      </div>
    );
  }

  const goals = state === "empty" ? [] : ledger.goals;
  const totalSaved = goals.reduce((sum, g) => sum + g.saved, 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.target, 0);

  const activeTopUpGoal = goals.find((g) => g.id === topUpGoalId) ?? null;
  const activeDeleteGoal = goals.find((g) => g.id === deletingGoalId) ?? null;

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetInput);
    const saved = Math.max(0, Number(initialSavedInput) || 0);
    if (!name.trim() || !target || target <= 0 || !onSaveGoal) return;
    await onSaveGoal(name.trim(), target, saved);
    setName("");
    setTargetInput("");
    setInitialSavedInput("");
    setCreateOpen(false);
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = Number(topUpAmount);
    if (!activeTopUpGoal || !delta || delta <= 0 || !onTopUpGoal) return;
    await onTopUpGoal(activeTopUpGoal.id, delta);
    setTopUpAmount("");
    setTopUpGoalId(null);
  };

  const handleConfirmDeleteGoal = async () => {
    if (!activeDeleteGoal || !onDeleteGoal) return;
    await onDeleteGoal(activeDeleteGoal.id);
    setDeletingGoalId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/5 bg-white p-6 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-ink/45">
            {isAr ? "المخصص للأهداف" : "Allocated to Goals"}
          </div>
          <div className="num mt-1 text-2xl font-semibold tracking-tight text-ink">
            {formatMoney(totalSaved, code, lang)}{" "}
            {totalTarget > 0 && (
              <span className="text-base font-normal text-ink/45">
                / {formatMoney(totalTarget, code, lang)}
              </span>
            )}
          </div>
          {ledger.rollover > 0 && (
            <div className="mt-1 text-xs text-ink/55">
              {isAr
                ? `الرصيد المرحّل لبداية ${year}: ${formatMoney(ledger.rollover, code, lang)}`
                : `Starting ${year} rollover: ${formatMoney(ledger.rollover, code, lang)}`}
            </div>
          )}
        </div>
        <Btn onClick={() => setCreateOpen(true)}>
          <Plus size={16} /> {isAr ? "هدف جديد" : "New goal"}
        </Btn>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-black/10 bg-white p-10 text-center">
          <div className="mx-auto grid size-11 place-items-center rounded-2xl bg-slate-bg text-ink/70">
            <Wallet size={20} />
          </div>
          <p className="mt-3 text-sm font-medium text-ink">
            {isAr ? "لا توجد أهداف ادخار بعد" : "No savings goals yet"}
          </p>
          <p className="mt-1 text-xs text-ink/55">
            {isAr ? (
              <>
                أنشئ هدفاً مالياً وأضف إليه في أي وقت—يُحفظ مباشرة في ورقة{" "}
                <span dir="ltr" className="font-mono">
                  Savings
                </span>
                .
              </>
            ) : (
              <>
                Create a target bucket and top it up anytime—saved directly to
                the <span className="font-mono">Savings</span> tab.
              </>
            )}
          </p>
          <div className="mt-4 inline-block">
            <Btn onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> {isAr ? "إضافة هدف ادخار" : "Add savings goal"}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const pct =
              g.target > 0 ? Math.min(100, (g.saved / g.target) * 100) : 0;
            const remaining = Math.max(0, g.target - g.saved);
            const completed = g.saved >= g.target;

            return (
              <div
                key={g.id}
                className="flex flex-col justify-between rounded-3xl border border-black/5 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-700">
                        <Target size={16} />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-ink">
                          {g.name}
                        </h3>
                        <p className="text-xs text-ink/50">
                          {completed
                            ? isAr
                              ? "تم تحقيق الهدف"
                              : "Target reached"
                            : isAr
                              ? `المتبقي ${formatMoney(remaining, code, lang)}`
                              : `${formatMoney(remaining, code, lang)} remaining`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeletingGoalId(g.id)}
                      title={isAr ? "حذف الهدف" : "Delete goal"}
                      className="grid size-8 place-items-center rounded-xl text-ink/45 transition hover:bg-spend-bg hover:text-spend cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="num text-lg font-semibold text-ink">
                      {formatMoney(g.saved, code, lang)}
                    </span>
                    <span className="num text-xs font-medium text-ink/55">
                      {pct.toFixed(0)}% {isAr ? "من" : "of"}{" "}
                      {formatMoney(g.target, code, lang)}
                    </span>
                  </div>

                  <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-bg">
                    <div
                      className={cx(
                        "h-full rounded-full transition-all",
                        completed ? "bg-emerald-600" : "bg-blue-600",
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTopUpGoalId(g.id);
                      setTopUpAmount("");
                    }}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-bg px-3 text-xs font-semibold text-ink transition hover:bg-ink hover:text-white cursor-pointer"
                  >
                    <ArrowUpRight size={14} /> {isAr ? "إيداع" : "Top up"}
                  </button>
                  {[100, 500].map((quickAmt) => (
                    <button
                      key={quickAmt}
                      type="button"
                      onClick={() => onTopUpGoal?.(g.id, quickAmt)}
                      className="num h-9 rounded-xl border border-black/10 px-2.5 text-xs font-medium text-ink/75 transition hover:border-ink hover:text-ink cursor-pointer"
                    >
                      +{quickAmt}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Goal Sheet */}
      <Sheet open={createOpen} onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateGoal}>
          <h2 className="text-xl font-semibold tracking-tight">
            {isAr ? "هدف ادخار جديد" : "New savings goal"}
          </h2>
          <p className="mt-1 text-sm text-ink/55">
            {isAr ? (
              <>
                يُضيف صفاً جديداً إلى ورقة{" "}
                <span dir="ltr" className="font-mono">
                  Savings
                </span>{" "}
                في OneDrive.
              </>
            ) : (
              <>
                Adds a row to the <span className="font-mono">Savings</span>{" "}
                sheet in OneDrive.
              </>
            )}
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                {isAr ? "اسم الهدف" : "Goal Name"}
              </label>
              <input
                type="text"
                required
                placeholder={
                  isAr ? "مثال: صندوق الطوارئ" : "e.g. Emergency Fund"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                  {isAr
                    ? `المستهدف (${currencyLabel(code, lang)})`
                    : `Target (${code})`}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  placeholder="10000"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                  {isAr ? "الرصيد المبدئي" : "Starting Saved"}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={initialSavedInput}
                  onChange={(e) => setInitialSavedInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Btn
              type="button"
              variant="ghost"
              onClick={() => setCreateOpen(false)}
            >
              {isAr ? "إلغاء" : "Cancel"}
            </Btn>
            <Btn type="submit">{isAr ? "إنشاء الهدف" : "Create goal"}</Btn>
          </div>
        </form>
      </Sheet>

      {/* Top Up Goal Sheet */}
      <Sheet
        open={activeTopUpGoal !== null}
        onClose={() => setTopUpGoalId(null)}
      >
        {activeTopUpGoal && (
          <form onSubmit={handleTopUpSubmit}>
            <h2 className="text-xl font-semibold tracking-tight">
              {isAr
                ? `إيداع في ${activeTopUpGoal.name}`
                : `Top up ${activeTopUpGoal.name}`}
            </h2>
            <p className="mt-1 text-sm text-ink/55">
              {isAr ? "الرصيد الحالي:" : "Current balance:"}{" "}
              <span className="font-medium text-ink">
                {formatMoney(activeTopUpGoal.saved, code, lang)}
              </span>{" "}
              {isAr ? "من" : "of"}{" "}
              {formatMoney(activeTopUpGoal.target, code, lang)}
            </p>

            <div className="mt-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-ink/55">
                {isAr
                  ? `مبلغ الإيداع (${currencyLabel(code, lang)})`
                  : `Contribution Amount (${code})`}
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                autoFocus
                placeholder="0.00"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base font-medium text-ink outline-none focus:border-ink"
              />

              <div className="mt-3 flex flex-wrap gap-2">
                {[100, 250, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTopUpAmount(String(preset))}
                    className="num rounded-lg bg-slate-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-ink hover:text-white cursor-pointer"
                  >
                    +{formatMoney(preset, code, lang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <Btn
                type="button"
                variant="ghost"
                onClick={() => setTopUpGoalId(null)}
              >
                {isAr ? "إلغاء" : "Cancel"}
              </Btn>
              <Btn type="submit">{isAr ? "إضافة الرصيد" : "Add funds"}</Btn>
            </div>
          </form>
        )}
      </Sheet>

      {/* Delete Goal Confirmation Sheet */}
      <Sheet
        open={activeDeleteGoal !== null}
        onClose={() => setDeletingGoalId(null)}
      >
        {activeDeleteGoal && (
          <>
            <div className="grid size-12 place-items-center rounded-2xl bg-spend-bg text-spend">
              <Trash2 size={22} />
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight">
              {isAr
                ? `حذف "${activeDeleteGoal.name}"؟`
                : `Delete “${activeDeleteGoal.name}”?`}
            </h2>
            <p className="mt-1.5 text-sm text-ink/55">
              {isAr ? (
                <>
                  يؤدي هذا إلى إزالة الهدف من ورقة{" "}
                  <span dir="ltr" className="font-mono">
                    Savings
                  </span>{" "}
                  في OneDrive.
                </>
              ) : (
                <>
                  This removes the goal from your{" "}
                  <span className="font-mono">Savings</span> sheet in OneDrive.
                </>
              )}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Btn variant="ghost" onClick={() => setDeletingGoalId(null)}>
                {isAr ? "إبقاء الهدف" : "Keep goal"}
              </Btn>
              <Btn variant="danger" onClick={handleConfirmDeleteGoal}>
                {isAr ? "حذف الهدف" : "Delete goal"}
              </Btn>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

export function Insights({ state, code, year = 2026, ledger }: PageProps) {
  const { lang, isAr } = useI18n();

  if (state === "loading") {
    return (
      <>
        <Title
          t={isAr ? "التحليلات" : "Insights"}
          s={isAr ? "الأنماط المالية" : "Patterns"}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </>
    );
  }
  if (state === "error") {
    return (
      <>
        <Title
          t={isAr ? "التحليلات" : "Insights"}
          s={isAr ? "الأنماط المالية" : "Patterns"}
        />
        <ErrorBlock />
      </>
    );
  }
  if (state === "empty" || ledger.transactions.length === 0) {
    return (
      <>
        <Title
          t={isAr ? "التحليلات" : "Insights"}
          s={isAr ? "الأنماط المالية" : "Patterns"}
        />
        <Card>
          <Empty
            icon={<TrendingUp size={26} />}
            title={isAr ? "لا توجد بيانات كافية بعد" : "Not enough data yet"}
            body={
              isAr
                ? "أضف بعض المعاملات لعرض اتجاهات الإنفاق وأعلى الفئات ومعدلات الادخار."
                : "Add a few transactions to see spending trends, top categories, and savings rates."
            }
          />
        </Card>
      </>
    );
  }

  const totalSpent = ledger.transactions.reduce((a, b) => a + b.amount, 0);
  const totalIncome = ledger.income.reduce((a, b) => a + b.amount, 0);

  const byCatMap = new Map<CatKey, number>();
  for (const t of ledger.transactions) {
    byCatMap.set(t.cat, (byCatMap.get(t.cat) ?? 0) + t.amount);
  }
  const topCat = Array.from(byCatMap.entries())
    .map(([c, v]) => ({ c, v }))
    .sort((a, b) => b.v - a.v)[0] ?? { c: "Groceries", v: 0 };

  const days = Array.from({ length: 31 }, (_, i) =>
    ledger.transactions
      .filter((t) => parseInt(t.date.slice(8, 10), 10) === i + 1)
      .reduce((a, b) => a + b.amount, 0),
  );
  const mx = Math.max(1, ...days);

  const cards = [
    {
      i: TrendingDown,
      tone: "bg-income-bg text-income",
      t: isAr
        ? `إجمالي المصروفات: ${fmt(totalSpent, code, undefined, lang)}`
        : `Total spent: ${fmt(totalSpent, code, undefined, lang)}`,
      d: isAr
        ? `عبر ${ledger.transactions.length} معاملة مسجلة في ${year}.`
        : `Across ${ledger.transactions.length} recorded transactions in ${year}.`,
    },
    {
      i: AlertTriangle,
      tone: "bg-spend-bg text-spend",
      t: isAr
        ? `أعلى فئة إنفاقاً: ${catLabel(topCat.c, lang)}`
        : `Top category: ${catLabel(topCat.c, lang)}`,
      d: isAr
        ? `${fmt(topCat.v, code, undefined, lang)} (${Math.round((topCat.v / Math.max(1, totalSpent)) * 100)}% من إجمالي الإنفاق).`
        : `${fmt(topCat.v, code, undefined, lang)} (${Math.round((topCat.v / Math.max(1, totalSpent)) * 100)}% of total spending).`,
    },
    {
      i: Clock,
      tone: "bg-save-bg text-save",
      t:
        totalIncome > 0
          ? isAr
            ? `معدل الادخار: ${Math.max(0, Math.round(((totalIncome - totalSpent) / totalIncome) * 100))}%`
            : `Savings rate: ${Math.max(0, Math.round(((totalIncome - totalSpent) / totalIncome) * 100))}%`
          : isAr
            ? "أضف دخلاً لمتابعة معدل الادخار"
            : "Add income to track savings rate",
      d:
        totalIncome > 0
          ? isAr
            ? `بناءً على إجمالي دخل مسجل قدره ${fmt(totalIncome, code, undefined, lang)}.`
            : `Based on ${fmt(totalIncome, code, undefined, lang)} total recorded income.`
          : isAr
            ? "سجّل راتبك أو دخلك الإضافي في صفحة المعاملات."
            : "Record your salary or freelance income in Transactions.",
    },
  ];

  return (
    <>
      <Title
        t={isAr ? "التحليلات" : "Insights"}
        s={
          isAr
            ? `ما تكشفه بيانات Excel الخاصة بك لعام ${year}`
            : `What your Excel data says about ${year}`
        }
      />
      <div className="grid gap-4 md:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.t} className="p-5">
            <div
              className={cx(
                "grid size-9 place-items-center rounded-xl",
                c.tone,
              )}
            >
              <c.i size={17} />
            </div>
            <div className="mt-4 font-semibold">{c.t}</div>
            <p className="mt-1 text-sm text-ink/55">{c.d}</p>
          </Card>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-1 font-semibold">
            {isAr ? "توزيع الإنفاق اليومي" : "Daily spending distribution"}
          </h3>
          <p className="mb-5 text-xs text-ink/50">
            {isAr ? "يوم الشهر (1 – 31)" : "Day of month (1 – 31)"}
          </p>
          <div className="flex items-end gap-[2px] sm:gap-[3px]">
            {days.map((d, i) => {
              const day = i + 1;
              const isPeak = d > 0 && d === mx;

              return (
                <div
                  key={day}
                  title={
                    isAr
                      ? `يوم ${day}: ${fmt(d, code, undefined, lang)}`
                      : `Day ${day}: ${fmt(d, code, undefined, lang)}`
                  }
                  className="group flex min-w-0 flex-1 flex-col items-center"
                >
                  <div className="flex h-36 w-full items-end">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${(d / mx) * 100}%` }}
                      transition={{ delay: i * 0.015 }}
                      className={cx(
                        "min-h-[3px] w-full rounded-t-[3px] transition-colors",
                        d === 0
                          ? "bg-black/[0.06]"
                          : isPeak
                            ? "bg-spend"
                            : "bg-[#EF9A9A] group-hover:bg-spend",
                      )}
                    />
                  </div>
                  <span
                    className={cx(
                      "num mt-1.5 select-none whitespace-nowrap text-[8px] leading-none tracking-tighter sm:text-[9.5px]",
                      isPeak
                        ? "font-semibold text-spend"
                        : d > 0
                          ? "font-medium text-ink/60"
                          : "text-ink/35",
                    )}
                  >
                    {day}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="mb-5 font-semibold">
            {isAr ? "توزيع الفئات" : "Category breakdown"}
          </h3>
          <Donut transactions={ledger.transactions} />
        </Card>
      </div>
    </>
  );
}

export interface WeeklyDigestData {
  rangeLabel: string;
  totalSpent: number;
  totalIncome: number;
  netFlow: number;
  txCount: number;
  incomeCount: number;
  dailyAverage: number;
  topCategory: { cat: CatKey; amount: number; sharePct: number } | null;
}

export function getCurrentSundayKey(now: Date = new Date()): string {
  const sunday = new Date(now);
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(now.getDate() - now.getDay());
  const y = sunday.getFullYear();
  const m = String(sunday.getMonth() + 1).padStart(2, "0");
  const d = String(sunday.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildWeeklyDigest(
  ledger: LedgerData,
  now: Date = new Date(),
  lang: Lang = "en",
): WeeklyDigestData {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setDate(now.getDate() - 6);
  start.setHours(0, 0, 0, 0);

  const inWindow = (isoDate: string) => {
    const parsed = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
    return !isNaN(parsed.getTime()) && parsed >= start && parsed <= end;
  };

  const recentSpend = ledger.transactions.filter((t) => inWindow(t.date));
  const recentIncome = ledger.income.filter((i) => inWindow(i.date));

  const totalSpent = recentSpend.reduce((sum, t) => sum + t.amount, 0);
  const totalIncome = recentIncome.reduce((sum, i) => sum + i.amount, 0);

  const byCat: Record<string, number> = {};
  for (const t of recentSpend) {
    byCat[t.cat] = (byCat[t.cat] ?? 0) + t.amount;
  }

  const topEntry = (Object.entries(byCat) as [CatKey, number][]).sort(
    (a, b) => b[1] - a[1],
  )[0];

  const fmtRange = (d: Date) =>
    d.toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
      month: "short",
      day: "numeric",
    });

  return {
    rangeLabel: `${fmtRange(start)} – ${fmtRange(end)}`,
    totalSpent,
    totalIncome,
    netFlow: totalIncome - totalSpent,
    txCount: recentSpend.length,
    incomeCount: recentIncome.length,
    dailyAverage: totalSpent / 7,
    topCategory:
      topEntry && totalSpent > 0
        ? {
            cat: topEntry[0],
            amount: topEntry[1],
            sharePct: Math.round((topEntry[1] / totalSpent) * 100),
          }
        : null,
  };
}

export function WeeklyDigestSheet({
  open,
  onClose,
  ledger,
  code,
}: {
  open: boolean;
  onClose: () => void;
  ledger: LedgerData;
  code: string;
}) {
  const { lang, isAr } = useI18n();
  const digest = buildWeeklyDigest(ledger, new Date(), lang);
  const topStyle = digest.topCategory
    ? getCatStyle(digest.topCategory.cat)
    : null;

  return (
    <Sheet open={open} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-bg px-3 py-1 text-xs font-semibold text-ink/70">
          <CalendarRange size={13} />
          <span>{digest.rangeLabel}</span>
        </div>
        <span className="text-[11px] font-medium text-ink/45">
          {isAr ? "ملخص 7 أيام" : "7-day recap"}
        </span>
      </div>

      <h2 className="mt-3 text-xl font-semibold tracking-tight">
        {isAr ? "الملخص الأسبوعي" : "Weekly Summary"}
      </h2>
      <p className="mt-1 text-sm text-ink/55">
        {isAr
          ? `إليك ملخص حركة ملف عملة ${currencyLabel(code, lang)} خلال آخر 7 أيام.`
          : `Here is how your ${code} workbook moved over the past 7 days.`}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-spend-bg/70 p-4">
          <div className="text-xs font-medium text-spend">
            {isAr ? "المصروف (7 أيام)" : "Spent (7 days)"}
          </div>
          <div className="num mt-1.5 text-lg font-semibold text-spend">
            −{fmt(digest.totalSpent, code, undefined, lang)}
          </div>
          <div className="mt-1 text-[11px] text-ink/55">
            {isAr
              ? `${digest.txCount} ${digest.txCount === 1 ? "معاملة" : "معاملات"} · ${fmt(digest.dailyAverage, code, undefined, lang)}/يوم`
              : `${digest.txCount} ${digest.txCount === 1 ? "entry" : "entries"} · ${fmt(digest.dailyAverage, code, undefined, lang)}/day`}
          </div>
        </div>

        <div className="rounded-2xl bg-income-bg/70 p-4">
          <div className="text-xs font-medium text-income">
            {isAr ? "الدخل (7 أيام)" : "Income (7 days)"}
          </div>
          <div className="num mt-1.5 text-lg font-semibold text-income">
            +{fmt(digest.totalIncome, code, undefined, lang)}
          </div>
          <div className="mt-1 text-[11px] text-ink/55">
            {isAr
              ? `${digest.incomeCount} ${digest.incomeCount === 1 ? "إيداع" : "إيداعات"}`
              : `${digest.incomeCount} ${digest.incomeCount === 1 ? "deposit" : "deposits"}`}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2.5 rounded-2xl border border-black/[0.06] bg-slate-bg/60 p-4 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-ink/60">
            {isAr ? "صافي التدفق النقدي (7 أيام)" : "7-day net cashflow"}
          </span>
          <span
            className={cx(
              "num font-semibold",
              digest.netFlow >= 0 ? "text-income" : "text-spend",
            )}
          >
            {digest.netFlow >= 0 ? "+" : "−"}
            {fmt(Math.abs(digest.netFlow), code, undefined, lang)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-black/[0.05] pt-2.5">
          <span className="text-ink/60">
            {isAr ? "أعلى فئة إنفاقاً" : "Top spending category"}
          </span>
          {digest.topCategory && topStyle ? (
            <span className="inline-flex items-center gap-2">
              <span
                style={{ backgroundColor: topStyle.bg, color: topStyle.fg }}
                className="rounded-lg px-2 py-0.5 text-xs font-semibold"
              >
                {catLabel(digest.topCategory.cat, lang)}
              </span>
              <span className="num text-xs font-semibold text-ink">
                {fmt(digest.topCategory.amount, code, undefined, lang)} (
                {digest.topCategory.sharePct}%)
              </span>
            </span>
          ) : (
            <span className="text-xs text-ink/45">
              {isAr
                ? "لا توجد مصروفات في آخر 7 أيام"
                : "No spending in last 7d"}
            </span>
          )}
        </div>
      </div>

      <div className="mt-6">
        <Btn className="w-full" onClick={onClose}>
          {isAr ? "حسناً" : "Got it"}
        </Btn>
      </div>
    </Sheet>
  );
}

export function SettingsPage({
  code,
  year = 2026,
  settings,
  onUpdateSettings,
  onChangeCurrency,
  onPreviewWeekly,
  onLogout,
  user,
}: {
  code: string;
  year?: number;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onChangeCurrency: (code: string) => Promise<void>;
  onPreviewWeekly?: () => void;
  onLogout: () => void;
  user?: UserProfile;
}) {
  const { lang, isAr, setLang } = useI18n();

  const Row = ({ k, t, d }: { k: keyof AppSettings; t: string; d: string }) => (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="flex-1">
        <div className="text-sm font-medium">{t}</div>
        <div className="text-xs text-ink/50">{d}</div>
      </div>
      <Toggle
        on={settings[k]}
        onChange={(v) => onUpdateSettings({ ...settings, [k]: v })}
      />
    </div>
  );

  const displayName =
    user?.name || (isAr ? "حساب Microsoft" : "Microsoft Account");
  const displayEmail =
    user?.email ||
    (isAr ? "مسجّل الدخول عبر Entra ID" : "Signed in via Entra ID");
  const initials = displayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const [switchingCode, setSwitchingCode] = useState<string | null>(null);

  return (
    <>
      <Title
        t={isAr ? "الإعدادات" : "Settings"}
        s={isAr ? "الحساب والبيانات والخصوصية" : "Account, data and privacy"}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col justify-center p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#E3F2FD] to-[#E8F5E9] text-lg font-semibold text-save">
                {initials || "MS"}
              </div>
              <div className="min-w-0 flex-1 text-start">
                <div className="truncate font-semibold text-ink">
                  {displayName}
                </div>
                <div
                  dir="ltr"
                  className="truncate text-start text-sm text-ink/55"
                >
                  {displayEmail}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink/45">
                  {isAr ? (
                    <>
                      <span>
                        حساب <span dir="ltr">Microsoft</span>
                      </span>
                      <span>·</span>
                      <span dir="ltr">Entra ID</span>
                    </>
                  ) : (
                    <span>Microsoft account · Entra ID</span>
                  )}
                </div>
              </div>
            </div>

            <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-income-bg px-2.5 py-1 text-[11px] font-medium text-income sm:inline-flex">
              <span className="size-1.5 rounded-full bg-income" />
              {isAr ? "متصل" : "Connected"}
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-sm font-medium">
            {isAr ? "لغة الواجهة" : "Interface language"}
          </div>
          <p className="mt-1 text-xs text-ink/50">
            {isAr
              ? "يغيّر لغة التطبيق فقط؛ تبقى ملفات Excel باللغة الإنجليزية."
              : "Changes the app UI only; Excel workbooks remain in English."}
          </p>
          <div className="mt-3 flex gap-2">
            {(
              [
                { id: "en", label: "English" },
                { id: "ar", label: "العربية" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={cx(
                  "rounded-full px-4 py-1.5 text-xs font-medium transition cursor-pointer",
                  lang === opt.id
                    ? "bg-ink text-white"
                    : "bg-slate-bg text-ink/65 hover:bg-black/10",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">
              {isAr ? "العملة" : "Currency"}
            </div>
            <span dir="ltr" className="font-mono text-[11px] text-ink/45">
              Budget_{year}_{code}.xlsx
            </span>
          </div>
          <p className="mt-1 text-xs text-ink/50">
            {isAr
              ? "تستخدم كل عملة ملف Excel منفصلاً للحفاظ على أرصدتك الحالية دون تداخل."
              : "Each currency uses its own separate Excel workbook so existing balances stay intact."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CURRENCIES.map((c) => {
              const busy = switchingCode === c.code;
              return (
                <button
                  key={c.code}
                  title={isAr ? CURRENCY_AR_NAME[c.code] : c.name}
                  disabled={switchingCode !== null}
                  onClick={async () => {
                    if (c.code === code) return;
                    setSwitchingCode(c.code);
                    try {
                      await onChangeCurrency(c.code);
                    } finally {
                      setSwitchingCode(null);
                    }
                  }}
                  className={cx(
                    "rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-60",
                    c.code === code
                      ? "bg-ink text-white"
                      : "bg-slate-bg text-ink/65 hover:bg-black/10",
                  )}
                >
                  {busy
                    ? isAr
                      ? `جارٍ فتح ${currencyLabel(c.code, lang)}…`
                      : `Opening ${c.code}…`
                    : currencyLabel(c.code, lang)}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="divide-y divide-black/[0.05]">
          <Row
            k="offline"
            t={isAr ? "وضع عدم الاتصال" : "Offline mode"}
            d={
              isAr
                ? "تخزين نسخة من ملف العمل محلياً وجدولة التعديلات"
                : "Cache workbook snapshot locally and queue edits"
            }
          />
          <Row
            k="alerts"
            t={isAr ? "تنبيهات الميزانية" : "Budget alerts"}
            d={
              isAr
                ? "التنبيه عند الوصول إلى 80% و100% من الحد"
                : "Notify at 80% and 100% of a limit"
            }
          />
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">
                {isAr ? "الملخص الأسبوعي" : "Weekly summary"}
              </div>
              <div className="text-xs text-ink/50">
                {isAr
                  ? "ملخص المصروفات والفئات لآخر 7 أيام كل يوم أحد"
                  : "7-day spending & category digest every Sunday"}
              </div>
            </div>
            {settings.weekly && onPreviewWeekly && (
              <button
                type="button"
                onClick={onPreviewWeekly}
                className="cursor-pointer rounded-xl border border-black/10 bg-slate-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-black/10"
              >
                {isAr ? "تجربة الملخص الآن" : "Test summary now"}
              </button>
            )}
            <Toggle
              on={settings.weekly}
              onChange={(v) => onUpdateSettings({ ...settings, weekly: v })}
            />
          </div>
          <Row
            k="round"
            t={isAr ? "تقريب الأرقام الصحيحة" : "Round to whole numbers"}
            d={
              isAr
                ? "إخفاء الكسور العشرية في الواجهة فقط"
                : "Hide decimals in the UI only"
            }
          />
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Lock size={16} />{" "}
            {isAr ? "الخصوصية والتخزين" : "Privacy & storage"}
          </div>
          <dl className="space-y-3 text-sm">
            {[
              {
                k: isAr ? "نطاق الصلاحيات" : "Permission scope",
                v: "Files.ReadWrite.AppFolder",
                ltr: true,
              },
              {
                k: isAr ? "المجلد" : "Folder",
                v: "OneDrive/Apps/Keep",
                ltr: true,
              },
              {
                k: isAr ? "ملفات العمل" : "Workbooks",
                v: `Budget_${year}_${code}.xlsx`,
                ltr: true,
              },
              {
                k: isAr ? "تخزين الرموز" : "Token storage",
                v: isAr ? "ذاكرة الجلسة" : "Session memory",
                ltr: false,
              },
              {
                k: isAr ? "التخزين المؤقت المحلي" : "Local cache",
                v: isAr ? "تخزين المتصفح" : "Browser Storage",
                ltr: false,
              },
            ].map((item) => (
              <div key={item.k} className="flex justify-between gap-4">
                <dt className="text-ink/55">{item.k}</dt>
                <dd
                  dir={item.ltr ? "ltr" : undefined}
                  className="text-end font-medium"
                >
                  {item.v}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="border-spend/20 p-5 lg:col-span-2">
          <div className="font-semibold text-spend">
            {isAr ? "تسجيل الخروج" : "Sign out"}
          </div>
          <p className="mt-1 text-sm text-ink/55">
            {isAr
              ? "يُنهي تسجيل الخروج جلستك ويمسح التخزين المؤقت المحلي على هذا الجهاز، بينما تبقى ملفات Excel بأمان في OneDrive."
              : "Signing out ends your session and wipes the local cache on this device. Your Excel files stay safe in OneDrive."}
          </p>
          <Btn variant="danger" className="mt-4" onClick={onLogout}>
            {isAr
              ? "تسجيل الخروج ومسح البيانات المحلية"
              : "Sign out & wipe local data"}
          </Btn>
        </Card>
      </div>
    </>
  );
}
