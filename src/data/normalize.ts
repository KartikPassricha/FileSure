import type { FilingRecord, MonetaryUnit } from '../types/filings';
import type {
  DateFormatKind,
  NormalizedAccountMetrics,
  NormalizedDate,
  NormalizedFiling,
} from '../types/processing';

/** Exact multipliers converting reported Indian accounting units into INR. */
export const INR_MULTIPLIERS: Readonly<Record<MonetaryUnit, number>> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

export const MONETARY_UNITS: readonly MonetaryUnit[] = [
  'rupees',
  'lakhs',
  'crores',
];

export function isMonetaryUnit(value: unknown): value is MonetaryUnit {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(INR_MULTIPLIERS, value)
  );
}

/**
 * Rounds monetary values to 2 decimal places (paise precision) to eliminate
 * IEEE 754 floating-point artifacts during unit scaling.
 */
export function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Converts a monetary figure from rupees, lakhs, or crores into INR.
 * Throws if the input value is non-finite or the unit is unrecognized.
 */
export function convertToInr(amount: number, unit: MonetaryUnit): number {
  if (!Number.isFinite(amount)) {
    throw new TypeError(`Cannot convert non-finite monetary amount: ${amount}`);
  }
  if (!isMonetaryUnit(unit)) {
    throw new RangeError(`Unsupported monetary unit: ${String(unit)}`);
  }
  return roundCurrency(amount * INR_MULTIPLIERS[unit]);
}

/** Formats an INR amount using Indian digit grouping (e.g., ₹11,24,60,000). */
export function formatInr(amount: number): string {
  const formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  });
  return formatter.format(amount);
}

/** Formats an INR amount concisely in crores or lakhs for reporting. */
export function formatInrCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= INR_MULTIPLIERS.crores) {
    return `${sign}₹${(abs / INR_MULTIPLIERS.crores).toFixed(2)} Cr`;
  }
  if (abs >= INR_MULTIPLIERS.lakhs) {
    return `${sign}₹${(abs / INR_MULTIPLIERS.lakhs).toFixed(2)} L`;
  }
  return formatInr(amount);
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Parses and normalizes filing dates into ISO-8601 (YYYY-MM-DD) using UTC so
 * timezone offsets never shift calendar days.
 * Supports YYYY-MM-DD and DD/MM/YYYY.
 */
export function normalizeDate(rawValue: string): NormalizedDate {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return {
      raw: String(rawValue ?? ''),
      iso: null,
      timestampMs: null,
      format: 'invalid',
      isValid: false,
      error: 'Date value is missing or empty.',
    };
  }

  const trimmed = rawValue.trim();

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        raw: rawValue,
        iso: null,
        timestampMs: null,
        format: 'invalid',
        isValid: false,
        error: `Calendar date does not exist: ${rawValue}`,
      };
    }
    const iso = `${year}-${padTwo(month)}-${padTwo(day)}`;
    return {
      raw: rawValue,
      iso,
      timestampMs: Date.UTC(year, month - 1, day),
      format: 'iso',
      isValid: true,
      error: null,
    };
  }

  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return {
        raw: rawValue,
        iso: null,
        timestampMs: null,
        format: 'invalid',
        isValid: false,
        error: `Invalid DD/MM/YYYY calendar date: ${rawValue}`,
      };
    }
    const iso = `${year}-${padTwo(month)}-${padTwo(day)}`;
    return {
      raw: rawValue,
      iso,
      timestampMs: Date.UTC(year, month - 1, day),
      format: 'dmy-slash',
      isValid: true,
      error: null,
    };
  }

  return {
    raw: rawValue,
    iso: null,
    timestampMs: null,
    format: 'invalid' as DateFormatKind,
    isValid: false,
    error: `Unrecognized date format: ${rawValue}`,
  };
}

/** Whole-day difference (endIso - startIso) using UTC midnight timestamps. */
export function daysBetweenIsoDates(startIso: string, endIso: string): number | null {
  const start = normalizeDate(startIso);
  const end = normalizeDate(endIso);
  if (start.timestampMs === null || end.timestampMs === null) {
    return null;
  }
  const MS_PER_DAY = 86_400_000;
  return Math.round((end.timestampMs - start.timestampMs) / MS_PER_DAY);
}

/**
 * Derives the Indian financial year (April 1 – March 31) for a valid ISO date.
 * Example: '2016-07-11' -> '2016-17', '2020-01-20' -> '2019-20'.
 */
export function deriveIndianFinancialYear(isoDate: string | null): string | null {
  if (!isoDate) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const startYear = month >= 4 ? year : year - 1;
  const endShort = padTwo((startYear + 1) % 100);
  return `${startYear}-${endShort}`;
}

/** Extracts the starting 4-digit year from an Indian FY label like '2021-22'. */
export function parseFinancialYearStart(fy: string): number | null {
  const match = /^(\d{4})-(\d{2})$/.exec(fy);
  if (!match) {
    return null;
  }
  const startYear = Number(match[1]);
  const expectedEndShort = (startYear + 1) % 100;
  if (Number(match[2]) !== expectedEndShort) {
    return null;
  }
  return startYear;
}

/** Returns the inclusive March 31 ISO end date for a financial year label. */
export function getFinancialYearEndDate(fy: string): string | null {
  const startYear = parseFinancialYearStart(fy);
  if (startYear === null) {
    return null;
  }
  return `${startYear + 1}-03-31`;
}

/** Generates a continuous list of Indian FY labels from startFy to endFy inclusive. */
export function generateFinancialYearRange(
  startFy: string,
  endFy: string
): string[] {
  const start = parseFinancialYearStart(startFy);
  const end = parseFinancialYearStart(endFy);
  if (start === null || end === null || start > end) {
    return [];
  }
  const range: string[] = [];
  for (let year = start; year <= end; year += 1) {
    range.push(`${year}-${padTwo((year + 1) % 100)}`);
  }
  return range;
}

export function extractNumericFilingId(id: string): number | null {
  const match = /(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

function buildContentFingerprint(
  record: FilingRecord,
  date: NormalizedDate
): string {
  const canonicalDate = date.iso ?? date.raw.trim();
  const base = {
    id: record.id.trim(),
    form: record.form,
    filed: canonicalDate,
    financial_year: record.financial_year ?? null,
  };

  switch (record.form) {
    case 'Incorporation':
      return JSON.stringify({
        ...base,
        directors: [...record.directors].map((d) => d.trim()).sort(),
        capital_inr: record.capital_inr,
      });
    case 'Accounts':
      return JSON.stringify({
        ...base,
        revenue_inr: isMonetaryUnit(record.unit) && Number.isFinite(record.revenue)
          ? convertToInr(record.revenue, record.unit)
          : record.revenue,
        profit_inr: isMonetaryUnit(record.unit) && Number.isFinite(record.profit)
          ? convertToInr(record.profit, record.unit)
          : record.profit,
        note: record.note?.trim() ?? null,
      });
    case 'Annual return':
      return JSON.stringify({
        ...base,
        shareholders: record.shareholders,
      });
    case 'Share allotment':
      return JSON.stringify({
        ...base,
        shares: record.shares,
        raised_inr: record.raised_inr,
      });
    case 'Loan registered':
    case 'Loan repaid':
      return JSON.stringify({
        ...base,
        lender: record.lender.trim().toLowerCase(),
        amount_inr: record.amount_inr,
      });
    case 'Director left':
    case 'Director joined':
      return JSON.stringify({
        ...base,
        name: record.name.trim(),
      });
  }
}

function extractAmountInr(record: FilingRecord): number | null {
  switch (record.form) {
    case 'Incorporation':
      return Number.isFinite(record.capital_inr)
        ? roundCurrency(record.capital_inr)
        : null;
    case 'Share allotment':
      return Number.isFinite(record.raised_inr)
        ? roundCurrency(record.raised_inr)
        : null;
    case 'Loan registered':
    case 'Loan repaid':
      return Number.isFinite(record.amount_inr)
        ? roundCurrency(record.amount_inr)
        : null;
    default:
      return null;
  }
}

function normalizeAccountMetrics(
  record: Extract<FilingRecord, { form: 'Accounts' }>
): NormalizedAccountMetrics | null {
  if (
    !isMonetaryUnit(record.unit) ||
    !Number.isFinite(record.revenue) ||
    !Number.isFinite(record.profit)
  ) {
    return null;
  }

  const revenueInr = convertToInr(record.revenue, record.unit);
  const profitInr = convertToInr(record.profit, record.unit);
  const profitMarginPct =
    revenueInr !== 0 ? roundCurrency((profitInr / revenueInr) * 100) : null;
  const revisionNote = record.note?.trim() || null;
  const isRevised = revisionNote !== null && /\brevised\b/i.test(revisionNote);

  return {
    sourceUnit: record.unit,
    multiplierToInr: INR_MULTIPLIERS[record.unit],
    rawRevenue: record.revenue,
    rawProfit: record.profit,
    revenueInr,
    profitInr,
    profitMarginPct,
    isRevised,
    revisionNote,
  };
}

/**
 * Produces a normalized view of a single raw filing record without mutating the
 * source object.
 */
export function normalizeFilingRecord(
  record: FilingRecord,
  sourceIndex: number
): NormalizedFiling {
  const date = normalizeDate(record.filed);
  const accountMetrics =
    record.form === 'Accounts' ? normalizeAccountMetrics(record) : null;
  const amountInr = extractAmountInr(record);

  return {
    sourceIndex,
    raw: record,
    id: record.id.trim(),
    form: record.form,
    date,
    financialYear: record.financial_year,
    derivedFinancialYear: deriveIndianFinancialYear(date.iso),
    amountInr,
    accountMetrics,
    contentFingerprint: buildContentFingerprint(record, date),
    status: date.isValid ? 'active' : 'invalid',
    canonicalSourceIndex: null,
    duplicateSourceIndices: [],
    supersededBy: null,
    supersedes: [],
    issueIds: [],
  };
}

/**
 * Deduplicates exact duplicate filings (same filing ID and identical normalized
 * content). Prefers ISO-formatted dates when choosing the canonical copy.
 * Conflicting duplicate IDs are left active so validation flags them loudly.
 */
export function deduplicateFilings(
  records: readonly NormalizedFiling[]
): NormalizedFiling[] {
  const cloned = records.map((rec) => ({
    ...rec,
    duplicateSourceIndices: [...rec.duplicateSourceIndices],
    supersedes: [...rec.supersedes],
    issueIds: [...rec.issueIds],
  }));

  const byId = new Map<string, NormalizedFiling[]>();
  for (const rec of cloned) {
    const bucket = byId.get(rec.id) ?? [];
    bucket.push(rec);
    byId.set(rec.id, bucket);
  }

  for (const group of byId.values()) {
    if (group.length < 2) {
      continue;
    }

    const byFingerprint = new Map<string, NormalizedFiling[]>();
    for (const rec of group) {
      const bucket = byFingerprint.get(rec.contentFingerprint) ?? [];
      bucket.push(rec);
      byFingerprint.set(rec.contentFingerprint, bucket);
    }

    for (const exactGroup of byFingerprint.values()) {
      if (exactGroup.length < 2) {
        continue;
      }

      const ranked = [...exactGroup].sort((a, b) => {
        if (a.date.format === 'iso' && b.date.format !== 'iso') return -1;
        if (b.date.format === 'iso' && a.date.format !== 'iso') return 1;
        if (a.date.isValid && !b.date.isValid) return -1;
        if (b.date.isValid && !a.date.isValid) return 1;
        return a.sourceIndex - b.sourceIndex;
      });

      const canonical = ranked[0];
      for (const dup of ranked.slice(1)) {
        dup.status = 'duplicate';
        dup.canonicalSourceIndex = canonical.sourceIndex;
        canonical.duplicateSourceIndices.push(dup.sourceIndex);
      }
      canonical.duplicateSourceIndices.sort((a, b) => a - b);
    }
  }

  return cloned;
}

/**
 * Resolves multiple Accounts filings for the same financial year.
 * Prefers explicitly revised statements, then the latest normalized filing date,
 * then higher numeric ID / later source index. Superseded records stay preserved.
 */
export function resolveAccountRevisions(
  records: readonly NormalizedFiling[]
): NormalizedFiling[] {
  const cloned = records.map((rec) => ({
    ...rec,
    duplicateSourceIndices: [...rec.duplicateSourceIndices],
    supersedes: [...rec.supersedes],
    issueIds: [...rec.issueIds],
  }));

  const byFy = new Map<string, NormalizedFiling[]>();
  for (const rec of cloned) {
    if (
      rec.form !== 'Accounts' ||
      rec.status !== 'active' ||
      rec.financialYear === null
    ) {
      continue;
    }
    const bucket = byFy.get(rec.financialYear) ?? [];
    bucket.push(rec);
    byFy.set(rec.financialYear, bucket);
  }

  for (const group of byFy.values()) {
    if (group.length < 2) {
      continue;
    }

    const ranked = [...group].sort((a, b) => {
      const aRev = a.accountMetrics?.isRevised ? 1 : 0;
      const bRev = b.accountMetrics?.isRevised ? 1 : 0;
      if (aRev !== bRev) return bRev - aRev;

      const aDate = a.date.iso ?? '';
      const bDate = b.date.iso ?? '';
      if (aDate !== bDate) return bDate.localeCompare(aDate);

      const aNum = extractNumericFilingId(a.id) ?? -1;
      const bNum = extractNumericFilingId(b.id) ?? -1;
      if (aNum !== bNum) return bNum - aNum;

      return b.sourceIndex - a.sourceIndex;
    });

    const winner = ranked[0];
    for (const older of ranked.slice(1)) {
      older.status = 'superseded';
      older.supersededBy = winner.id;
      winner.supersedes.push(older.id);
    }
  }

  return cloned;
}

/**
 * Returns a new array sorted chronologically by normalized ISO date,
 * tie-breaking by numeric filing ID and then original source index.
 * Records with invalid dates are placed at the end.
 */
export function sortFilingsChronologically(
  records: readonly NormalizedFiling[]
): NormalizedFiling[] {
  return [...records].sort((a, b) => {
    const aIso = a.date.iso;
    const bIso = b.date.iso;

    if (aIso && bIso && aIso !== bIso) {
      return aIso.localeCompare(bIso);
    }
    if (aIso && !bIso) return -1;
    if (!aIso && bIso) return 1;

    const aNum = extractNumericFilingId(a.id);
    const bNum = extractNumericFilingId(b.id);
    if (aNum !== null && bNum !== null && aNum !== bNum) {
      return aNum - bNum;
    }

    return a.sourceIndex - b.sourceIndex;
  });
}

export function calculatePctChange(
  fromValue: number | null,
  toValue: number | null
): number | null {
  if (fromValue === null || toValue === null || fromValue === 0) {
    return null;
  }
  return roundCurrency(((toValue - fromValue) / Math.abs(fromValue)) * 100);
}
