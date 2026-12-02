import {
  InteractionRequiredAuthError,
  type IPublicClientApplication,
} from "@azure/msal-browser";
import ExcelJS from "exceljs";
import { graphScopes } from "../authConfig";
import {
  CAT_STYLE,
  EMPTY_LEDGER,
  MONTHS,
  getCatStyle,
  nextId,
  normalizeCatName,
  type BudgetItem,
  type CatKey,
  type IncomeItem,
  type LedgerData,
  type SavingsGoal,
  type Tx,
} from "../data";

function sanitizeExcelText(value: string): string {
  return value.replace(/^[=+\-@\t\r]+/, "").trim();
}

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
export const DEFAULT_YEAR = 2026;
export const SUPPORTED_YEARS = [2026, 2027];

function normalizeCurrency(currency?: string): string | null {
  const code = currency?.trim().toUpperCase();
  return code ? code : null;
}

export function getWorkbookName(
  year: number = DEFAULT_YEAR,
  currency?: string,
): string {
  const code = normalizeCurrency(currency);
  return code ? `Budget_${year}_${code}.xlsx` : `Budget_${year}.xlsx`;
}

export const WORKBOOK_NAME = getWorkbookName(DEFAULT_YEAR);

const LEGACY_CACHE_KEY = "keep_workbook_cache_v1";
const LEGACY_PENDING_SYNC_KEY = "keep_pending_sync_v1";
const FONT_FAMILY = "Arial";
const EXCEL_DATE_FORMAT = "dd/mm/yyyy";

function cacheKeyFor(year: number, currency?: string): string {
  const code = normalizeCurrency(currency);
  return code
    ? `${LEGACY_CACHE_KEY}_${year}_${code}`
    : `${LEGACY_CACHE_KEY}_${year}`;
}

function pendingKeyFor(year: number, currency?: string): string {
  const code = normalizeCurrency(currency);
  return code
    ? `${LEGACY_PENDING_SYNC_KEY}_${year}_${code}`
    : `${LEGACY_PENDING_SYNC_KEY}_${year}`;
}

const WorkbookCtor =
  ExcelJS.Workbook ??
  (ExcelJS as unknown as { default?: typeof ExcelJS }).default?.Workbook;

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function getDaysInMonth(year: number): number[] {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
}

export interface WorkbookStatus {
  exists: boolean;
  fileId?: string;
  webUrl?: string;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retries = 3,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, init);
      if ([429, 502, 503, 504].includes(response.status) && attempt < retries) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        const delayMs =
          !isNaN(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : 800 * Math.pow(2, attempt);
        await new Promise((res) => setTimeout(res, delayMs));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, 800 * Math.pow(2, attempt)));
        continue;
      }
    }
  }
  throw lastError ?? new Error("Network request to Microsoft Graph failed.");
}

function argb(hex: string): string {
  return "FF" + hex.replace("#", "").toUpperCase();
}

function getCurrencyFormat(code: string): string {
  switch (code) {
    case "EGP":
      return '"E£" #,##0.00';
    case "SAR":
      return '"SR" #,##0.00';
    case "AED":
      return '"AED" #,##0.00';
    case "USD":
      return "$#,##0.00";
    case "EUR":
      return "€#,##0.00";
    default:
      return `"${code}" #,##0.00`;
  }
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE2E8F0" } },
  bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
  left: { style: "thin", color: { argb: "FFE2E8F0" } },
  right: { style: "thin", color: { argb: "FFE2E8F0" } },
};

function styleFill(hex: string): ExcelJS.Fill {
  return {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: argb(hex) },
  };
}

function styleFont(
  opts: {
    size?: number;
    bold?: boolean;
    color?: string;
  } = {},
): Partial<ExcelJS.Font> {
  return {
    name: FONT_FAMILY,
    size: opts.size ?? 10,
    bold: opts.bold ?? false,
    color: { argb: argb(opts.color ?? "#0F172A") },
  };
}

function isoToExcelDate(iso: string): Date | string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
}

function normalizeDateToIso(raw: string | number, fallbackIso: string): string {
  if (typeof raw === "number" && raw > 20000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    return new Date(utcMs).toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (!str) return fallbackIso;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    const yyyy = dmyMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  return fallbackIso;
}

function extractCellValue(cell: ExcelJS.Cell): string | number {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number") return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        return val.result.toISOString().slice(0, 10);
      }
      if (typeof val.result === "string" || typeof val.result === "number") {
        return val.result;
      }
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("");
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text;
    }
  }
  return "";
}

function collectWorkbookCategories(ledger: LedgerData): CatKey[] {
  const builtIns = Object.keys(CAT_STYLE) as CatKey[];
  const seen = new Set<string>(builtIns.map((c) => c.toLowerCase()));
  const result: CatKey[] = [...builtIns];

  const extraCats = [
    ...ledger.budgets.map((b) => b.cat),
    ...ledger.transactions.map((t) => t.cat),
  ];

  for (const raw of extraCats) {
    const cleaned = sanitizeExcelText(String(raw ?? ""));
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }

  return result;
}

export async function getGraphToken(
  instance: IPublicClientApplication,
): Promise<string> {
  const account = instance.getActiveAccount() ?? instance.getAllAccounts()[0];

  if (!account) {
    throw new Error("No active Microsoft account found.");
  }

  try {
    const response = await instance.acquireTokenSilent({
      ...graphScopes,
      account,
    });
    return response.accessToken;
  } catch (error) {
    if (error instanceof InteractionRequiredAuthError) {
      await instance.acquireTokenRedirect({
        ...graphScopes,
        account,
      });
      return new Promise(() => {});
    }
    throw error;
  }
}

export async function listWorkbooks(
  instance: IPublicClientApplication,
): Promise<string[]> {
  const token = await getGraphToken(instance);
  const response = await fetchWithRetry(
    `${GRAPH_BASE}/me/drive/special/approot/children?$select=name`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (response.status === 404) {
    return [];
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to list workbooks (${response.status}): ${errorText || response.statusText}`,
    );
  }

  const data = (await response.json()) as {
    value?: { name?: string }[];
  };

  return (data.value ?? [])
    .map((item) => item.name ?? "")
    .filter((name) => /^Budget_\d{4}(?:_[A-Z]{3})?\.xlsx$/i.test(name));
}

export async function checkWorkbookExists(
  instance: IPublicClientApplication,
  year: number = DEFAULT_YEAR,
  currency?: string,
): Promise<WorkbookStatus> {
  const token = await getGraphToken(instance);
  const candidates = currency
    ? [getWorkbookName(year, currency), getWorkbookName(year)]
    : [getWorkbookName(year)];

  for (const workbookName of candidates) {
    const response = await fetchWithRetry(
      `${GRAPH_BASE}/me/drive/special/approot:/${workbookName}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (response.status === 404) {
      continue;
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Microsoft Graph error (${response.status}): ${errorText || response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      id?: string;
      webUrl?: string;
    };

    return {
      exists: true,
      fileId: data.id,
      webUrl: data.webUrl,
    };
  }

  return { exists: false };
}

async function buildStyledWorkbookBuffer(
  ledger: LedgerData,
  year: number = DEFAULT_YEAR,
  currency?: string,
): Promise<ArrayBuffer> {
  const wb = new WorkbookCtor();
  wb.creator = "Keep";
  wb.created = new Date();
  wb.modified = new Date();

  const effectiveCurrency = (
    currency ??
    ledger.currency ??
    "EGP"
  ).toUpperCase();
  const workbookName = getWorkbookName(year, effectiveCurrency);
  const daysInMonth = getDaysInMonth(year);
  const numFmt = getCurrencyFormat(effectiveCurrency);
  const catKeys = collectWorkbookCategories(ledger);

  // 1. MASTER SHEET (Annual Overview)
  const master = wb.addWorksheet("Master", {
    views: [{ showGridLines: true }],
  });
  master.columns = [
    { width: 18 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 16 },
    { width: 24 },
  ];

  master.mergeCells("A1:F1");
  master.getCell("A1").value = `Keep — ${year} Financial Overview`;
  master.getCell("A1").font = styleFont({ size: 16, bold: true });
  master.getRow(1).height = 28;

  master.getCell("A3").value = "Currency";
  master.getCell("A3").font = styleFont({
    size: 9,
    bold: true,
    color: "#64748B",
  });
  master.getCell("B3").value = ledger.currency;
  master.getCell("B3").font = styleFont({ size: 10, bold: true });
  master.getCell("B3").fill = styleFill("#F1F5F9");

  master.getCell("C3").value = "Starting Rollover";
  master.getCell("C3").font = styleFont({
    size: 9,
    bold: true,
    color: "#64748B",
  });
  master.getCell("D3").value = ledger.rollover;
  master.getCell("D3").font = styleFont({
    size: 10,
    bold: true,
    color: "#0D47A1",
  });
  master.getCell("D3").fill = styleFill("#E3F2FD");
  master.getCell("D3").numFmt = numFmt;

  master.getCell("E3").value = "Last Synced";
  master.getCell("E3").font = styleFont({
    size: 9,
    bold: true,
    color: "#64748B",
  });
  master.getCell("F3").value = new Date();
  master.getCell("F3").font = styleFont({ size: 9, color: "#64748B" });
  master.getCell("F3").numFmt = EXCEL_DATE_FORMAT;
  master.getCell("F3").alignment = { horizontal: "left" };

  const masterKpis = [
    {
      col: "A",
      label: `${year} Total Income`,
      formula: "SUM(B9:B20)",
      bg: "#E8F5E9",
      fg: "#1B5E20",
      fmt: numFmt,
    },
    {
      col: "B",
      label: `${year} Total Spendings`,
      formula: "SUM(C9:C20)",
      bg: "#FFEBEE",
      fg: "#B71C1C",
      fmt: numFmt,
    },
    {
      col: "C",
      label: `${year} Net Saved`,
      formula: "SUM(D9:D20)",
      bg: "#E3F2FD",
      fg: "#0D47A1",
      fmt: numFmt,
    },
    {
      col: "D",
      label: "Savings Rate",
      formula: "IF(A6>0,C6/A6,0)",
      bg: "#F8FAFC",
      fg: "#0F172A",
      fmt: "0.0%",
    },
  ];

  master.getRow(5).height = 20;
  master.getRow(6).height = 28;
  masterKpis.forEach((k) => {
    const lblCell = master.getCell(`${k.col}5`);
    lblCell.value = k.label;
    lblCell.font = styleFont({ size: 9, bold: true, color: k.fg });
    lblCell.fill = styleFill(k.bg);
    lblCell.border = THIN_BORDER;

    const valCell = master.getCell(`${k.col}6`);
    valCell.value = { formula: k.formula };
    valCell.font = styleFont({ size: 12, bold: true, color: k.fg });
    valCell.fill = styleFill(k.bg);
    valCell.numFmt = k.fmt;
    valCell.border = THIN_BORDER;
  });

  const masterHeaders = [
    "Month",
    "Income",
    "Spendings",
    "Net Saved",
    "Savings Rate",
  ];
  const mHeaderRow = master.getRow(8);
  mHeaderRow.height = 24;
  masterHeaders.forEach((h, idx) => {
    const c = mHeaderRow.getCell(idx + 1);
    c.value = h;
    c.font = styleFont({ size: 10, bold: true, color: "#FFFFFF" });
    c.fill = styleFill("#0F172A");
    c.alignment = {
      vertical: "middle",
      horizontal: idx === 0 ? "left" : "right",
    };
  });

  MONTHS.forEach((m, idx) => {
    const rNum = 9 + idx;
    const row = master.getRow(rNum);
    row.height = 22;

    const cMonth = row.getCell(1);
    cMonth.value = `${FULL_MONTHS[idx]} (${m})`;
    cMonth.font = styleFont({ size: 10, bold: true });
    cMonth.border = THIN_BORDER;

    const cInc = row.getCell(2);
    cInc.value = { formula: `${m}!B6` };
    cInc.font = styleFont({ size: 10, color: "#1B5E20" });
    cInc.numFmt = numFmt;
    cInc.border = THIN_BORDER;

    const cSpd = row.getCell(3);
    cSpd.value = { formula: `${m}!D6` };
    cSpd.font = styleFont({ size: 10, color: "#B71C1C" });
    cSpd.numFmt = numFmt;
    cSpd.border = THIN_BORDER;

    const cNet = row.getCell(4);
    cNet.value = { formula: `B${rNum}-C${rNum}` };
    cNet.font = styleFont({ size: 10, bold: true, color: "#0D47A1" });
    cNet.numFmt = numFmt;
    cNet.border = THIN_BORDER;

    const cRate = row.getCell(5);
    cRate.value = { formula: `IF(B${rNum}>0,D${rNum}/B${rNum},0)` };
    cRate.font = styleFont({ size: 10, color: "#475569" });
    cRate.numFmt = "0.0%";
    cRate.border = THIN_BORDER;
  });

  const mTotalRow = master.getRow(21);
  mTotalRow.height = 24;
  mTotalRow.getCell(1).value = `Total ${year}`;
  mTotalRow.getCell(1).font = styleFont({ size: 10, bold: true });
  mTotalRow.getCell(1).fill = styleFill("#F1F5F9");
  mTotalRow.getCell(1).border = THIN_BORDER;

  [
    { col: 2, formula: "SUM(B9:B20)", fmt: numFmt, fg: "#1B5E20" },
    { col: 3, formula: "SUM(C9:C20)", fmt: numFmt, fg: "#B71C1C" },
    { col: 4, formula: "SUM(D9:D20)", fmt: numFmt, fg: "#0D47A1" },
    { col: 5, formula: "IF(B21>0,D21/B21,0)", fmt: "0.0%", fg: "#0F172A" },
  ].forEach((item) => {
    const cell = mTotalRow.getCell(item.col);
    cell.value = { formula: item.formula };
    cell.font = styleFont({ size: 10, bold: true, color: item.fg });
    cell.fill = styleFill("#F1F5F9");
    cell.numFmt = item.fmt;
    cell.border = THIN_BORDER;
  });

  // 2. BUDGETS SHEET
  const budgetsSheet = wb.addWorksheet("Budgets", {
    views: [{ showGridLines: true }],
  });
  budgetsSheet.columns = [
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
    { width: 20 },
  ];

  budgetsSheet.mergeCells("A1:F1");
  budgetsSheet.getCell("A1").value = `Keep — ${year} Category Budgets`;
  budgetsSheet.getCell("A1").font = styleFont({ size: 15, bold: true });
  budgetsSheet.getRow(1).height = 26;

  const bHeaders = [
    "Category",
    "Monthly Limit",
    `${year} Spent`,
    "Remaining",
    "Usage %",
    "Status",
  ];
  const bHeadRow = budgetsSheet.getRow(3);
  bHeadRow.height = 24;
  bHeaders.forEach((h, i) => {
    const c = bHeadRow.getCell(i + 1);
    c.value = h;
    c.font = styleFont({ size: 10, bold: true, color: "#FFFFFF" });
    c.fill = styleFill("#0F172A");
    c.alignment = {
      vertical: "middle",
      horizontal: i === 0 || i === 5 ? "left" : "right",
    };
  });

  const budgetCategoryRows: { cat: CatKey; rowNum: number }[] = [];

  catKeys.forEach((cat, idx) => {
    const rNum = 4 + idx;
    budgetCategoryRows.push({ cat, rowNum: rNum });
    const configured = ledger.budgets.find(
      (b) => b.cat.trim().toLowerCase() === cat.toLowerCase(),
    );
    const limitVal = configured ? configured.limit : 0;
    const style = getCatStyle(cat);

    const row = budgetsSheet.getRow(rNum);
    row.height = 23;

    const cCat = row.getCell(1);
    cCat.value = sanitizeExcelText(cat);
    cCat.font = styleFont({ size: 10, bold: true, color: style.fg });
    cCat.fill = styleFill(style.bg);
    cCat.border = THIN_BORDER;

    const cLim = row.getCell(2);
    cLim.value = limitVal;
    cLim.font = styleFont({ size: 10, bold: true });
    cLim.numFmt = numFmt;
    cLim.border = THIN_BORDER;

    const cSpd = row.getCell(3);
    cSpd.font = styleFont({ size: 10, color: "#B71C1C" });
    cSpd.numFmt = numFmt;
    cSpd.border = THIN_BORDER;

    const cRem = row.getCell(4);
    cRem.value = { formula: `IF(B${rNum}>0,B${rNum}-C${rNum},0)` };
    cRem.font = styleFont({ size: 10, color: "#1B5E20" });
    cRem.numFmt = numFmt;
    cRem.border = THIN_BORDER;

    const cPct = row.getCell(5);
    cPct.value = { formula: `IF(B${rNum}>0,C${rNum}/B${rNum},0)` };
    cPct.font = styleFont({ size: 10 });
    cPct.numFmt = "0%";
    cPct.border = THIN_BORDER;

    const cStat = row.getCell(6);
    cStat.value = {
      formula: `IF(B${rNum}=0,"No limit set",IF(C${rNum}>B${rNum},"Over limit",IF(C${rNum}>B${rNum}*0.8,"Close to limit","On track")))`,
    };
    cStat.font = styleFont({ size: 9, bold: true, color: "#475569" });
    cStat.border = THIN_BORDER;
  });

  // 3. SAVINGS SHEET
  const savingsSheet = wb.addWorksheet("Savings", {
    views: [{ showGridLines: true }],
  });
  savingsSheet.columns = [
    { width: 14 },
    { width: 28 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
  ];

  savingsSheet.mergeCells("A1:F1");
  savingsSheet.getCell("A1").value = "Keep — Rollover & Savings Goals";
  savingsSheet.getCell("A1").font = styleFont({ size: 15, bold: true });
  savingsSheet.getRow(1).height = 26;

  savingsSheet.getRow(3).height = 20;
  savingsSheet.getRow(4).height = 28;
  const savingsCards = [
    {
      col: "A",
      label: "Starting Rollover",
      formula: "Master!D3",
      bg: "#E3F2FD",
      fg: "#0D47A1",
    },
    {
      col: "B",
      label: `${year} Net Savings`,
      formula: "Master!D21",
      bg: "#E8F5E9",
      fg: "#1B5E20",
    },
    {
      col: "C",
      label: "Total Available Savings",
      formula: "A4+B4",
      bg: "#F1F5F9",
      fg: "#0F172A",
    },
  ];
  savingsCards.forEach((sc) => {
    const l = savingsSheet.getCell(`${sc.col}3`);
    l.value = sc.label;
    l.font = styleFont({ size: 9, bold: true, color: sc.fg });
    l.fill = styleFill(sc.bg);
    l.border = THIN_BORDER;

    const v = savingsSheet.getCell(`${sc.col}4`);
    v.value = { formula: sc.formula };
    v.font = styleFont({ size: 12, bold: true, color: sc.fg });
    v.fill = styleFill(sc.bg);
    v.numFmt = numFmt;
    v.border = THIN_BORDER;
  });

  const gHeaders = [
    "ID",
    "Goal Name",
    "Target Amount",
    "Saved Amount",
    "Remaining",
    "Completion %",
  ];
  const gHeadRow = savingsSheet.getRow(7);
  gHeadRow.height = 24;
  gHeaders.forEach((h, i) => {
    const c = gHeadRow.getCell(i + 1);
    c.value = h;
    c.font = styleFont({ size: 10, bold: true, color: "#FFFFFF" });
    c.fill = styleFill("#0F172A");
    c.alignment = {
      vertical: "middle",
      horizontal: i <= 1 ? "left" : "right",
    };
  });

  ledger.goals.forEach((g, idx) => {
    const rNum = 8 + idx;
    const row = savingsSheet.getRow(rNum);
    row.height = 22;

    row.getCell(1).value = g.id;
    row.getCell(1).font = styleFont({ size: 9, color: "#64748B" });
    row.getCell(1).border = THIN_BORDER;

    row.getCell(2).value = sanitizeExcelText(g.name);
    row.getCell(2).font = styleFont({ size: 10, bold: true });
    row.getCell(2).border = THIN_BORDER;

    row.getCell(3).value = g.target;
    row.getCell(3).font = styleFont({ size: 10 });
    row.getCell(3).numFmt = numFmt;
    row.getCell(3).border = THIN_BORDER;

    row.getCell(4).value = g.saved;
    row.getCell(4).font = styleFont({ size: 10, bold: true, color: "#0D47A1" });
    row.getCell(4).numFmt = numFmt;
    row.getCell(4).border = THIN_BORDER;

    row.getCell(5).value = { formula: `MAX(0,C${rNum}-D${rNum})` };
    row.getCell(5).font = styleFont({ size: 10, color: "#475569" });
    row.getCell(5).numFmt = numFmt;
    row.getCell(5).border = THIN_BORDER;

    row.getCell(6).value = { formula: `IF(C${rNum}>0,D${rNum}/C${rNum},0)` };
    row.getCell(6).font = styleFont({ size: 10, bold: true, color: "#1B5E20" });
    row.getCell(6).numFmt = "0.0%";
    row.getCell(6).border = THIN_BORDER;
  });

  // 4. MONTHLY LEDGER SHEETS (Jan - Dec)
  const monthSpendBounds: {
    month: string;
    firstRow: number;
    lastRow: number;
  }[] = [];

  MONTHS.forEach((shortMonth, mIdx) => {
    const monthNumStr = `-${String(mIdx + 1).padStart(2, "0")}-`;
    const monthIncome = ledger.income.filter((i) =>
      i.date.includes(monthNumStr),
    );
    const monthTx = ledger.transactions.filter((t) =>
      t.date.includes(monthNumStr),
    );

    const ws = wb.addWorksheet(shortMonth, {
      views: [{ showGridLines: true }],
    });
    ws.columns = [
      { width: 15 },
      { width: 34 },
      { width: 15 },
      { width: 18 },
      { width: 18 },
    ];

    ws.mergeCells("A1:E1");
    ws.getCell("A1").value = `Keep — ${FULL_MONTHS[mIdx]} ${year} Ledger`;
    ws.getCell("A1").font = styleFont({ size: 15, bold: true });
    ws.getRow(1).height = 26;

    ws.mergeCells("A2:E2");
    ws.getCell("A2").value = `OneDrive / Apps / Keep / ${workbookName}`;
    ws.getCell("A2").font = styleFont({ size: 9, color: "#64748B" });

    ws.getRow(4).height = 19;
    ws.getRow(5).height = 16;
    ws.getRow(6).height = 28;

    const kpiDefs = [
      { col: "A", label: "Net Amount Remaining", bg: "#F1F5F9", fg: "#0F172A" },
      { col: "B", label: "Total Income", bg: "#E8F5E9", fg: "#1B5E20" },
      { col: "C", label: "Rollover", bg: "#E3F2FD", fg: "#0D47A1" },
      { col: "D", label: "Total Spent", bg: "#FFEBEE", fg: "#B71C1C" },
    ];

    kpiDefs.forEach((k) => {
      const top = ws.getCell(`${k.col}4`);
      top.value = k.label;
      top.font = styleFont({ size: 9, bold: true, color: k.fg });
      top.fill = styleFill(k.bg);
      top.border = THIN_BORDER;

      const val = ws.getCell(`${k.col}6`);
      val.font = styleFont({ size: 12, bold: true, color: k.fg });
      val.fill = styleFill(k.bg);
      val.numFmt = numFmt;
      val.border = THIN_BORDER;
    });

    ws.getCell("A6").value = { formula: "MAX(0,B6+C6-D6)" };
    ws.getCell("C6").value = mIdx === 0 ? { formula: "Master!D3" } : 0;

    let curRow = 8;
    ws.mergeCells(`A${curRow}:E${curRow}`);
    const incBanner = ws.getCell(`A${curRow}`);
    incBanner.value = "INCOME LEDGER";
    incBanner.font = styleFont({ size: 10, bold: true, color: "#1B5E20" });
    incBanner.fill = styleFill("#E8F5E9");
    ws.getRow(curRow).height = 23;
    curRow++;

    const incHeaders = ["ID", "Source", "Date", "Amount", "Notes"];
    const incHeadRow = ws.getRow(curRow);
    incHeadRow.height = 21;
    incHeaders.forEach((h, i) => {
      const c = incHeadRow.getCell(i + 1);
      c.value = h;
      c.font = styleFont({ size: 9, bold: true, color: "#475569" });
      c.fill = styleFill("#F8FAFC");
      c.border = THIN_BORDER;
      c.alignment = {
        horizontal: i === 3 ? "right" : "left",
        vertical: "middle",
      };
    });
    curRow++;

    const incStartRow = curRow;
    const minIncRows = Math.max(2, monthIncome.length);
    for (let i = 0; i < minIncRows; i++) {
      const item = monthIncome[i];
      const r = ws.getRow(curRow);
      r.height = 21;
      r.getCell(1).value = item ? item.id : null;
      r.getCell(1).font = styleFont({ size: 9, color: "#64748B" });
      r.getCell(1).border = THIN_BORDER;

      r.getCell(2).value = item ? sanitizeExcelText(item.src) : "";
      r.getCell(2).font = styleFont({ size: 10 });
      r.getCell(2).border = THIN_BORDER;

      const cDate = r.getCell(3);
      cDate.value = item ? isoToExcelDate(item.date) : "";
      cDate.font = styleFont({ size: 9, color: "#475569" });
      cDate.numFmt = EXCEL_DATE_FORMAT;
      cDate.alignment = { horizontal: "left" };
      cDate.border = THIN_BORDER;

      r.getCell(4).value = item ? item.amount : null;
      r.getCell(4).font = styleFont({ size: 10, bold: true, color: "#1B5E20" });
      r.getCell(4).numFmt = numFmt;
      r.getCell(4).border = THIN_BORDER;

      r.getCell(5).value = "";
      r.getCell(5).font = styleFont({ size: 9, color: "#64748B" });
      r.getCell(5).border = THIN_BORDER;

      curRow++;
    }
    const incEndRow = curRow - 1;

    const incTotalRow = curRow;
    const rIncTot = ws.getRow(incTotalRow);
    rIncTot.height = 23;
    rIncTot.getCell(2).value = "Total Income";
    rIncTot.getCell(2).font = styleFont({
      size: 10,
      bold: true,
      color: "#1B5E20",
    });
    rIncTot.getCell(2).fill = styleFill("#E8F5E9");
    rIncTot.getCell(2).border = THIN_BORDER;

    const cIncTotVal = rIncTot.getCell(4);
    cIncTotVal.value = { formula: `SUM(D${incStartRow}:D${incEndRow})` };
    cIncTotVal.font = styleFont({ size: 10, bold: true, color: "#1B5E20" });
    cIncTotVal.fill = styleFill("#E8F5E9");
    cIncTotVal.numFmt = numFmt;
    cIncTotVal.border = THIN_BORDER;

    ws.getCell("B6").value = { formula: `D${incTotalRow}` };

    curRow += 2;

    const weekSubtotalCells: string[] = [];
    const weekPriceRanges: string[] = [];
    const firstSpendRowOverall = curRow + 2;

    for (let w = 1; w <= 4; w++) {
      const startDay = (w - 1) * 7 + 1;
      const endDay = w === 4 ? daysInMonth[mIdx] : w * 7;

      const weekTxs = monthTx.filter((t) => {
        const d = parseInt(t.date.slice(8, 10), 10) || 1;
        return d >= startDay && d <= endDay;
      });

      ws.mergeCells(`A${curRow}:E${curRow}`);
      const wBanner = ws.getCell(`A${curRow}`);
      wBanner.value = `WEEK ${w} · Days ${startDay} – ${endDay}`;
      wBanner.font = styleFont({ size: 10, bold: true, color: "#B71C1C" });
      wBanner.fill = styleFill("#FFEBEE");
      ws.getRow(curRow).height = 23;
      curRow++;

      const wHeaders = ["ID", "Description", "Date", "Category", "Price"];
      const wHeadRow = ws.getRow(curRow);
      wHeadRow.height = 21;
      wHeaders.forEach((h, i) => {
        const c = wHeadRow.getCell(i + 1);
        c.value = h;
        c.font = styleFont({ size: 9, bold: true, color: "#475569" });
        c.fill = styleFill("#F8FAFC");
        c.border = THIN_BORDER;
        c.alignment = {
          horizontal: i === 4 ? "right" : "left",
          vertical: "middle",
        };
      });
      curRow++;

      const wStartRow = curRow;
      const minWeekRows = Math.max(2, weekTxs.length);
      for (let i = 0; i < minWeekRows; i++) {
        const tx = weekTxs[i];
        const r = ws.getRow(curRow);
        r.height = 21;

        r.getCell(1).value = tx ? tx.id : null;
        r.getCell(1).font = styleFont({ size: 9, color: "#64748B" });
        r.getCell(1).border = THIN_BORDER;

        r.getCell(2).value = tx ? sanitizeExcelText(tx.desc) : "";
        r.getCell(2).font = styleFont({ size: 10 });
        r.getCell(2).border = THIN_BORDER;

        const cDate = r.getCell(3);
        cDate.value = tx ? isoToExcelDate(tx.date) : "";
        cDate.font = styleFont({ size: 9, color: "#475569" });
        cDate.numFmt = EXCEL_DATE_FORMAT;
        cDate.alignment = { horizontal: "left" };
        cDate.border = THIN_BORDER;

        const cCat = r.getCell(4);
        if (tx) {
          const safeCat = sanitizeExcelText(tx.cat) || "Groceries";
          const st = getCatStyle(safeCat);
          cCat.value = safeCat;
          cCat.font = styleFont({ size: 9, bold: true, color: st.fg });
          cCat.fill = styleFill(st.bg);
        } else {
          cCat.value = "";
          cCat.font = styleFont({ size: 9 });
        }
        cCat.border = THIN_BORDER;

        const cPrice = r.getCell(5);
        cPrice.value = tx ? tx.amount : null;
        cPrice.font = styleFont({ size: 10, bold: true, color: "#B71C1C" });
        cPrice.numFmt = numFmt;
        cPrice.border = THIN_BORDER;

        curRow++;
      }
      const wEndRow = curRow - 1;
      weekPriceRanges.push(`E${wStartRow}:E${wEndRow}`);

      const subRow = ws.getRow(curRow);
      subRow.height = 22;
      subRow.getCell(2).value = `Week ${w} Subtotal`;
      subRow.getCell(2).font = styleFont({
        size: 9,
        bold: true,
        color: "#B71C1C",
      });
      subRow.getCell(2).fill = styleFill("#FFF5F5");
      subRow.getCell(2).border = THIN_BORDER;

      const cSubVal = subRow.getCell(5);
      cSubVal.value = { formula: `SUM(E${wStartRow}:E${wEndRow})` };
      cSubVal.font = styleFont({ size: 10, bold: true, color: "#B71C1C" });
      cSubVal.fill = styleFill("#FFF5F5");
      cSubVal.numFmt = numFmt;
      cSubVal.border = THIN_BORDER;

      weekSubtotalCells.push(`E${curRow}`);
      curRow += 2;
    }

    const lastSpendRowOverall = curRow - 3;
    monthSpendBounds.push({
      month: shortMonth,
      firstRow: firstSpendRowOverall,
      lastRow: lastSpendRowOverall,
    });

    const sumHeadRow = ws.getRow(curRow);
    sumHeadRow.height = 21;
    ["Total Spent", "Avg / Day", "Avg / Week", "Transactions"].forEach(
      (h, i) => {
        const c = sumHeadRow.getCell(i + 2);
        c.value = h;
        c.font = styleFont({ size: 9, bold: true, color: "#FFFFFF" });
        c.fill = styleFill("#0F172A");
        c.alignment = { horizontal: "right", vertical: "middle" };
      },
    );
    curRow++;

    const sumValRow = ws.getRow(curRow);
    sumValRow.height = 25;

    const cTotSpent = sumValRow.getCell(2);
    cTotSpent.value = { formula: weekSubtotalCells.join("+") };
    cTotSpent.font = styleFont({ size: 11, bold: true, color: "#B71C1C" });
    cTotSpent.fill = styleFill("#FFEBEE");
    cTotSpent.numFmt = numFmt;
    cTotSpent.border = THIN_BORDER;

    const cAvgDay = sumValRow.getCell(3);
    cAvgDay.value = { formula: `B${curRow}/${daysInMonth[mIdx]}` };
    cAvgDay.font = styleFont({ size: 10, bold: true });
    cAvgDay.fill = styleFill("#F8FAFC");
    cAvgDay.numFmt = numFmt;
    cAvgDay.border = THIN_BORDER;

    const cAvgWeek = sumValRow.getCell(4);
    cAvgWeek.value = { formula: `B${curRow}/4` };
    cAvgWeek.font = styleFont({ size: 10, bold: true });
    cAvgWeek.fill = styleFill("#F8FAFC");
    cAvgWeek.numFmt = numFmt;
    cAvgWeek.border = THIN_BORDER;

    const cTxCount = sumValRow.getCell(5);
    cTxCount.value = { formula: `COUNT(${weekPriceRanges.join(",")})` };
    cTxCount.font = styleFont({ size: 10, bold: true });
    cTxCount.fill = styleFill("#F8FAFC");
    cTxCount.numFmt = "#,##0";
    cTxCount.border = THIN_BORDER;

    ws.getCell("D6").value = { formula: `B${curRow}` };
  });

  budgetCategoryRows.forEach(({ rowNum }) => {
    const sumTerms = monthSpendBounds.map(
      (b) =>
        `SUMIFS(${b.month}!$E$${b.firstRow}:$E$${b.lastRow},${b.month}!$D$${b.firstRow}:$D$${b.lastRow},A${rowNum})`,
    );
    budgetsSheet.getCell(`C${rowNum}`).value = {
      formula: sumTerms.join("+"),
    };
  });

  const buffer = await wb.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

export async function createWorkbook(
  instance: IPublicClientApplication,
  currencyCode: string,
  year: number = DEFAULT_YEAR,
  seed?: Partial<LedgerData>,
): Promise<WorkbookStatus> {
  const code = currencyCode.trim().toUpperCase();
  const initialLedger: LedgerData = {
    ...EMPTY_LEDGER,
    ...seed,
    currency: code,
  };
  return saveWorkbookData(instance, initialLedger, year, code);
}

export async function saveWorkbookData(
  instance: IPublicClientApplication,
  ledger: LedgerData,
  year: number = DEFAULT_YEAR,
  currency?: string,
): Promise<WorkbookStatus> {
  const effectiveCurrency = (
    currency ??
    ledger.currency ??
    "EGP"
  ).toUpperCase();
  const normalizedLedger: LedgerData = {
    ...ledger,
    currency: effectiveCurrency,
  };
  const workbookName = getWorkbookName(year, effectiveCurrency);
  localStorage.setItem(
    cacheKeyFor(year, effectiveCurrency),
    JSON.stringify(normalizedLedger),
  );
  const token = await getGraphToken(instance);
  const excelBuffer = await buildStyledWorkbookBuffer(
    normalizedLedger,
    year,
    effectiveCurrency,
  );

  const response = await fetchWithRetry(
    `${GRAPH_BASE}/me/drive/special/approot:/${workbookName}:/content`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      body: excelBuffer,
    },
  );

  if (response.status === 423) {
    throw new Error(
      `${workbookName} is currently open in Excel. Close the Excel tab and wait 1–2 minutes for OneDrive to unlock it.`,
    );
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to save workbook (${response.status}): ${errorText || response.statusText}`,
    );
  }

  const data = (await response.json()) as {
    id?: string;
    webUrl?: string;
  };

  return {
    exists: true,
    fileId: data.id,
    webUrl: data.webUrl,
  };
}

export async function loadWorkbookData(
  instance: IPublicClientApplication,
  year: number = DEFAULT_YEAR,
  currencyCode?: string,
): Promise<LedgerData> {
  const token = await getGraphToken(instance);
  let workbookName = getWorkbookName(year, currencyCode);

  let metaRes = await fetchWithRetry(
    `${GRAPH_BASE}/me/drive/special/approot:/${workbookName}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );

  if (metaRes.status === 404 && currencyCode) {
    workbookName = getWorkbookName(year);
    metaRes = await fetchWithRetry(
      `${GRAPH_BASE}/me/drive/special/approot:/${workbookName}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  }

  const meta = metaRes.ok
    ? ((await metaRes.json()) as { webUrl?: string })
    : {};

  const contentRes = await fetchWithRetry(
    `${GRAPH_BASE}/me/drive/special/approot:/${workbookName}:/content`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );

  if (!contentRes.ok) {
    const errorText = await contentRes.text();
    throw new Error(
      `Failed to download workbook (${contentRes.status}): ${errorText || contentRes.statusText}`,
    );
  }

  const buffer = await contentRes.arrayBuffer();
  const wb = new WorkbookCtor();
  await wb.xlsx.load(buffer);

  const seenCats: CatKey[] = [];
  const resolveCategory = (raw: string): CatKey => {
    const normalized = normalizeCatName(raw, seenCats);
    if (
      !seenCats.some((c) => c.toLowerCase() === normalized.toLowerCase())
    ) {
      seenCats.push(normalized);
    }
    return normalized;
  };

  const masterSheet = wb.getWorksheet("Master");

  if (!masterSheet) {
    const settingsWs = wb.getWorksheet("Settings");
    let migratedCurrency = (currencyCode || "EGP").toUpperCase();
    let rollover = 0;

    settingsWs?.eachRow((row, rIdx) => {
      if (rIdx === 1) return;
      const k = String(extractCellValue(row.getCell(1)));
      const v = extractCellValue(row.getCell(2));
      if (k === "Currency" && v) migratedCurrency = String(v).toUpperCase();
      if (k === "Rollover" && v) rollover = Number(v) || 0;
    });

    const transactions: Tx[] = [];
    const income: IncomeItem[] = [];
    const txWs = wb.getWorksheet("Transactions");
    txWs?.eachRow((row, rIdx) => {
      if (rIdx === 1) return;
      const id = Number(extractCellValue(row.getCell(1))) || nextId() + rIdx;
      const date = normalizeDateToIso(
        extractCellValue(row.getCell(2)),
        new Date().toISOString().slice(0, 10),
      );
      const title = String(extractCellValue(row.getCell(3)) || "Untitled");
      const catRaw = String(extractCellValue(row.getCell(4))).trim();
      const type = String(extractCellValue(row.getCell(5))).toLowerCase();
      const amount = Number(extractCellValue(row.getCell(6))) || 0;
      if (!amount) return;

      if (type === "income") {
        income.push({ id, src: title, date, amount });
      } else {
        const cat = catRaw ? resolveCategory(catRaw) : "Groceries";
        transactions.push({ id, date, cat, amount, desc: title });
      }
    });

    const budgets: BudgetItem[] = [];
    const bWs = wb.getWorksheet("Budgets");
    bWs?.eachRow((row, rIdx) => {
      if (rIdx === 1) return;
      const catRaw = String(extractCellValue(row.getCell(1))).trim();
      const limit = Number(extractCellValue(row.getCell(2))) || 0;
      if (catRaw && limit > 0) {
        budgets.push({ cat: resolveCategory(catRaw), limit });
      }
    });

    const goals: SavingsGoal[] = [];
    const sWs = wb.getWorksheet("Savings");
    sWs?.eachRow((row, rIdx) => {
      if (rIdx === 1) return;
      const id = Number(extractCellValue(row.getCell(1))) || nextId() + rIdx;
      const name = String(extractCellValue(row.getCell(2)) || "");
      const target = Number(extractCellValue(row.getCell(3))) || 0;
      const saved = Number(extractCellValue(row.getCell(4))) || 0;
      if (name && target > 0) {
        goals.push({ id, name, target, saved });
      }
    });

    const migrated: LedgerData = {
      currency: migratedCurrency,
      rollover,
      transactions,
      income,
      budgets,
      goals,
      webUrl: meta.webUrl,
    };

    try {
      await saveWorkbookData(instance, migrated, year, migratedCurrency);
    } catch (err) {
      console.warn(
        "Workbook locked during migration; will sync once closed in Excel:",
        err,
      );
    }
    return migrated;
  }

  const sheetCurrency = String(
    extractCellValue(masterSheet.getCell("B3")) || currencyCode || "EGP",
  ).toUpperCase();
  const rollover = Number(extractCellValue(masterSheet.getCell("D3"))) || 0;

  const transactions: Tx[] = [];
  const income: IncomeItem[] = [];

  MONTHS.forEach((shortMonth, mIdx) => {
    const ws = wb.getWorksheet(shortMonth);
    if (!ws) return;

    let section: "none" | "income" | "spend" = "none";
    const defaultDate = `${year}-${String(mIdx + 1).padStart(2, "0")}-01`;

    ws.eachRow((row, rIdx) => {
      if (rIdx < 8) return;
      const colA = String(extractCellValue(row.getCell(1))).trim();
      const colB = String(extractCellValue(row.getCell(2))).trim();

      if (colA === "INCOME LEDGER") {
        section = "income";
        return;
      }
      if (colA.startsWith("WEEK ")) {
        section = "spend";
        return;
      }
      if (
        colA === "ID" ||
        colB === "Total Income" ||
        colB.endsWith("Subtotal") ||
        colB === "Total Spent"
      ) {
        return;
      }

      if (section === "income") {
        const amount = Number(extractCellValue(row.getCell(4))) || 0;
        if (colB && amount > 0) {
          const id = Number(colA) || nextId() + rIdx;
          const date = normalizeDateToIso(
            extractCellValue(row.getCell(3)),
            defaultDate,
          );
          income.push({ id, src: colB, date, amount });
        }
      } else if (section === "spend") {
        const amount = Number(extractCellValue(row.getCell(5))) || 0;
        if (colB && amount > 0) {
          const id = Number(colA) || nextId() + rIdx;
          const date = normalizeDateToIso(
            extractCellValue(row.getCell(3)),
            defaultDate,
          );
          const catRaw = String(extractCellValue(row.getCell(4))).trim();
          const cat = catRaw ? resolveCategory(catRaw) : "Groceries";
          transactions.push({ id, date, cat, amount, desc: colB });
        }
      }
    });
  });

  const budgets: BudgetItem[] = [];
  const budgetsWs = wb.getWorksheet("Budgets");
  budgetsWs?.eachRow((row, rIdx) => {
    if (rIdx < 4) return;
    const catRaw = String(extractCellValue(row.getCell(1))).trim();
    const limit = Number(extractCellValue(row.getCell(2))) || 0;
    if (catRaw && limit > 0) {
      budgets.push({ cat: resolveCategory(catRaw), limit });
    }
  });

  const goals: SavingsGoal[] = [];
  const savingsWs = wb.getWorksheet("Savings");
  savingsWs?.eachRow((row, rIdx) => {
    if (rIdx < 8) return;
    const name = String(extractCellValue(row.getCell(2))).trim();
    const target = Number(extractCellValue(row.getCell(3))) || 0;
    const saved = Number(extractCellValue(row.getCell(4))) || 0;
    if (name && target > 0) {
      const id = Number(extractCellValue(row.getCell(1))) || nextId() + rIdx;
      goals.push({ id, name, target, saved });
    }
  });

  const ledger: LedgerData = {
    currency: sheetCurrency,
    rollover,
    transactions,
    income,
    budgets,
    goals,
    webUrl: meta.webUrl,
  };

  localStorage.setItem(
    cacheKeyFor(year, ledger.currency),
    JSON.stringify(ledger),
  );
  return ledger;
}

export function cacheLedger(
  ledger: LedgerData,
  year: number = DEFAULT_YEAR,
  currency?: string,
): void {
  const code = currency ?? ledger.currency;
  localStorage.setItem(cacheKeyFor(year, code), JSON.stringify(ledger));
}

export function getCachedLedger(
  year: number = DEFAULT_YEAR,
  currency?: string,
): LedgerData | null {
  try {
    const raw =
      (currency ? localStorage.getItem(cacheKeyFor(year, currency)) : null) ??
      localStorage.getItem(cacheKeyFor(year)) ??
      (year === DEFAULT_YEAR ? localStorage.getItem(LEGACY_CACHE_KEY) : null);
    return raw ? (JSON.parse(raw) as LedgerData) : null;
  } catch {
    return null;
  }
}

export function getPendingSyncCount(
  year: number = DEFAULT_YEAR,
  currency?: string,
): number {
  try {
    const raw =
      (currency ? localStorage.getItem(pendingKeyFor(year, currency)) : null) ??
      localStorage.getItem(pendingKeyFor(year)) ??
      (year === DEFAULT_YEAR
        ? localStorage.getItem(LEGACY_PENDING_SYNC_KEY)
        : null);
    return raw ? Math.max(0, Number(raw) || 0) : 0;
  } catch {
    return 0;
  }
}

export function setPendingSyncCount(
  count: number,
  year: number = DEFAULT_YEAR,
  currency?: string,
): void {
  const normalized = Math.max(0, Math.floor(count));
  const key = pendingKeyFor(year, currency);
  if (normalized === 0) {
    localStorage.removeItem(key);
    localStorage.removeItem(pendingKeyFor(year));
    if (year === DEFAULT_YEAR) {
      localStorage.removeItem(LEGACY_PENDING_SYNC_KEY);
    }
  } else {
    localStorage.setItem(key, String(normalized));
  }
}

export function clearCachedLedger(year?: number, currency?: string): void {
  if (typeof year === "number" && currency) {
    localStorage.removeItem(cacheKeyFor(year, currency));
    localStorage.removeItem(pendingKeyFor(year, currency));
    return;
  }

  const prefixCache =
    typeof year === "number" ? `${LEGACY_CACHE_KEY}_${year}` : LEGACY_CACHE_KEY;
  const prefixPending =
    typeof year === "number"
      ? `${LEGACY_PENDING_SYNC_KEY}_${year}`
      : LEGACY_PENDING_SYNC_KEY;

  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefixCache) || key.startsWith(prefixPending)) {
      localStorage.removeItem(key);
    }
  }

  if (typeof year !== "number" || year === DEFAULT_YEAR) {
    localStorage.removeItem(LEGACY_CACHE_KEY);
    localStorage.removeItem(LEGACY_PENDING_SYNC_KEY);
  }
}