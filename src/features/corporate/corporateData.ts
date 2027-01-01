import {
  daysBetweenIsoDates,
  formatInr,
  formatInrCompact,
  processedDataset,
  roundCurrency,
} from '../../data';
import { formatShortDate } from '../overview/overviewData';

export interface DirectorRecordView {
  name: string;
  status: 'active' | 'resigned';
  appointedDateLabel: string;
  appointedDateIso: string | null;
  appointedSource: string;
  resignedDateLabel: string | null;
  tenureLabel: string;
  filingRefs: string[];
  transitionNote: string | null;
}

export interface DirectorEventRow {
  filingId: string;
  dateLabel: string;
  isoDate: string | null;
  action: 'Founding appointment' | 'Appointed' | 'Resigned';
  names: string;
  note: string;
}

export interface ShareholderYearRow {
  financialYear: string;
  status: 'reported' | 'missing';
  filingId: string | null;
  filedDateLabel: string | null;
  count: number | null;
  barPct: number;
  changeLabel: string;
}

export interface CapitalEntryRow {
  filingId: string;
  dateLabel: string;
  event: string;
  sharesLabel: string;
  amountInr: number;
  amountLabel: string;
  amountCompact: string;
  impliedPerShareLabel: string | null;
  note: string;
}

export interface LoanRecordRow {
  lender: string;
  amountInr: number;
  amountFormatted: string;
  amountCompact: string;
  status: 'repaid' | 'open' | 'chronological-conflict' | 'unmatched-repayment';
  statusLabel: string;
  registeredId: string | null;
  registeredDateLabel: string;
  registeredIso: string | null;
  registeredSourceIdx: number | null;
  repaidId: string | null;
  repaidDateLabel: string;
  repaidIso: string | null;
  repaidSourceIdx: number | null;
  daysBetween: number | null;
  warningHeadline: string | null;
  warningDetail: string | null;
  issueIds: string[];
}

export interface CorporateEventRow {
  filingId: string;
  sourceIndex: number;
  dateLabel: string;
  isoDate: string;
  category: 'Incorporation' | 'Equity' | 'Debt' | 'Governance' | 'Annual return';
  summary: string;
  detail: string;
  isFlagged: boolean;
}

export interface CorporateInfoData {
  company: string;
  incorporationDateLabel: string;
  incorporationDateIso: string | null;
  activeDirectorCount: number;
  resignedDirectorCount: number;
  initialDirectors: string[];
  directors: DirectorRecordView[];
  directorEvents: DirectorEventRow[];
  shareholderRows: ShareholderYearRow[];
  reportedReturnsCount: number;
  missingReturnsCount: number;
  totalFySlots: number;
  earliestShareholders: { fy: string; count: number } | null;
  latestShareholders: { fy: string; count: number } | null;
  initialCapitalInr: number | null;
  initialCapitalCompact: string;
  initialCapitalFull: string;
  allotmentRaisedInr: number;
  allotmentRaisedCompact: string;
  allotmentRaisedFull: string;
  allotmentShares: number;
  impliedAllotmentPerShare: string | null;
  combinedRecordedCapitalCompact: string;
  combinedRecordedCapitalFull: string;
  capitalEntries: CapitalEntryRow[];
  loans: LoanRecordRow[];
  hasLoanChronologyWarning: boolean;
  totalLoanRegisteredInr: number;
  totalLoanRegisteredCompact: string;
  corporateEvents: CorporateEventRow[];
}

function formatTenureDays(days: number | null): string {
  if (days === null || days < 0) return '—';
  const years = Math.floor(days / 365);
  const remDays = days % 365;
  const months = Math.floor(remDays / 30);
  if (years > 0 && months > 0) {
    return `${years} yr${years === 1 ? '' : 's'} ${months} mo${months === 1 ? '' : 's'}`;
  }
  if (years > 0) {
    return `${years} yr${years === 1 ? '' : 's'}`;
  }
  return `${days} days`;
}

function buildCorporateInfoData(): CorporateInfoData {
  const {
    company,
    incorporationDate,
    directors: rawDirectors,
    financialStatements,
    loans: rawLoans,
    chronologicalRecords,
    activeRecords,
    stats,
  } = processedDataset;

  const incRecord = activeRecords.find((r) => r.raw.form === 'Incorporation');
  const initialDirectors =
    incRecord?.raw.form === 'Incorporation'
      ? [...incRecord.raw.directors]
      : [];

  // Directors roster with exact recorded tenure (for resigned directors only; no invented current date).
  const directors: DirectorRecordView[] = rawDirectors.map((d) => {
    const isResigned = d.status === 'resigned';
    const tenureDays =
      isResigned && d.appointedDate && d.resignedDate
        ? daysBetweenIsoDates(d.appointedDate, d.resignedDate)
        : null;

    let transitionNote: string | null = null;
    if (d.status === 'resigned' && d.resignedDate) {
      const sameDayJoin = activeRecords.find(
        (r) => r.raw.form === 'Director joined' && r.date.iso === d.resignedDate
      );
      if (sameDayJoin && sameDayJoin.raw.form === 'Director joined') {
        transitionNote = `Same-day transition with ${sameDayJoin.raw.name} (${sameDayJoin.id})`;
      }
    } else if (d.appointedSource === 'Director joined' && d.appointedDate) {
      const sameDayExit = activeRecords.find(
        (r) => r.raw.form === 'Director left' && r.date.iso === d.appointedDate
      );
      if (sameDayExit && sameDayExit.raw.form === 'Director left') {
        transitionNote = `Joined on same date ${sameDayExit.raw.name} resigned (${sameDayExit.id})`;
      }
    }

    return {
      name: d.name,
      status: d.status,
      appointedDateLabel: formatShortDate(d.appointedDate),
      appointedDateIso: d.appointedDate,
      appointedSource: d.appointedSource ?? '—',
      resignedDateLabel: d.resignedDate ? formatShortDate(d.resignedDate) : null,
      tenureLabel: isResigned
        ? `${formatTenureDays(tenureDays)} (${tenureDays?.toLocaleString('en-IN') ?? '—'} days)`
        : 'No exit recorded',
      filingRefs: [...d.filingIds],
      transitionNote,
    };
  });

  // Director movement log
  const directorEvents: DirectorEventRow[] = [];
  for (const rec of chronologicalRecords) {
    if (rec.status !== 'active') continue;
    if (rec.raw.form === 'Incorporation') {
      directorEvents.push({
        filingId: rec.id,
        dateLabel: formatShortDate(rec.date.iso),
        isoDate: rec.date.iso,
        action: 'Founding appointment',
        names: rec.raw.directors.join(', '),
        note: 'Named as initial directors in incorporation filing',
      });
    } else if (rec.raw.form === 'Director left') {
      directorEvents.push({
        filingId: rec.id,
        dateLabel: formatShortDate(rec.date.iso),
        isoDate: rec.date.iso,
        action: 'Resigned',
        names: rec.raw.name,
        note: 'Departure recorded; no reason specified in filing',
      });
    } else if (rec.raw.form === 'Director joined') {
      directorEvents.push({
        filingId: rec.id,
        dateLabel: formatShortDate(rec.date.iso),
        isoDate: rec.date.iso,
        action: 'Appointed',
        names: rec.raw.name,
        note: 'Appointment recorded; no role/designation specified in filing',
      });
    }
  }

  // Shareholder count timeline across all FY slots
  const maxShareholders = Math.max(
    0,
    ...financialStatements.map((s) => s.shareholders ?? 0)
  );
  let lastShareholderCount: number | null = null;
  let lastShareholderFy: string | null = null;

  const shareholderRows: ShareholderYearRow[] = financialStatements.map(
    (stmt) => {
      if (stmt.shareholders === null) {
        return {
          financialYear: stmt.financialYear,
          status: 'missing',
          filingId: null,
          filedDateLabel: null,
          count: null,
          barPct: 0,
          changeLabel: 'Return missing',
        };
      }

      let changeLabel = 'First reported';
      if (lastShareholderCount !== null && lastShareholderFy !== null) {
        const diff = stmt.shareholders - lastShareholderCount;
        changeLabel =
          diff === 0
            ? `Unchanged vs. ${lastShareholderFy}`
            : `${diff > 0 ? '+' : ''}${diff} vs. ${lastShareholderFy}`;
      }

      lastShareholderCount = stmt.shareholders;
      lastShareholderFy = stmt.financialYear;

      return {
        financialYear: stmt.financialYear,
        status: 'reported',
        filingId: stmt.annualReturnFiling?.id ?? null,
        filedDateLabel: stmt.annualReturnFiling?.date.iso
          ? formatShortDate(stmt.annualReturnFiling.date.iso)
          : null,
        count: stmt.shareholders,
        barPct:
          maxShareholders > 0
            ? Math.round((stmt.shareholders / maxShareholders) * 100)
            : 0,
        changeLabel,
      };
    }
  );

  const reportedShareholders = shareholderRows.filter(
    (r) => r.status === 'reported' && r.count !== null
  );
  const earliestSh = reportedShareholders[0] ?? null;
  const latestSh = reportedShareholders[reportedShareholders.length - 1] ?? null;

  // Capital & Share Allotment
  const capitalEntries: CapitalEntryRow[] = [];
  let initialCapitalInr: number | null = null;
  let allotmentRaisedInr = 0;
  let allotmentShares = 0;
  let impliedAllotmentPerShare: string | null = null;

  for (const rec of chronologicalRecords) {
    if (rec.status !== 'active') continue;
    if (rec.raw.form === 'Incorporation') {
      initialCapitalInr = rec.raw.capital_inr;
      capitalEntries.push({
        filingId: rec.id,
        dateLabel: formatShortDate(rec.date.iso),
        event: 'Initial registered capital',
        sharesLabel: 'Not specified',
        amountInr: rec.raw.capital_inr,
        amountLabel: formatInr(rec.raw.capital_inr),
        amountCompact: formatInrCompact(rec.raw.capital_inr),
        impliedPerShareLabel: null,
        note: 'Field capital_inr at incorporation (authorized vs. paid-up split not provided)',
      });
    } else if (rec.raw.form === 'Share allotment') {
      allotmentRaisedInr += rec.raw.raised_inr;
      allotmentShares += rec.raw.shares;
      const implied =
        rec.raw.shares > 0
          ? roundCurrency(rec.raw.raised_inr / rec.raw.shares)
          : null;
      if (implied !== null) {
        impliedAllotmentPerShare = formatInr(implied);
      }
      capitalEntries.push({
        filingId: rec.id,
        dateLabel: formatShortDate(rec.date.iso),
        event: 'Share allotment',
        sharesLabel: `${rec.raw.shares.toLocaleString('en-IN')} shares`,
        amountInr: rec.raw.raised_inr,
        amountLabel: formatInr(rec.raw.raised_inr),
        amountCompact: formatInrCompact(rec.raw.raised_inr),
        impliedPerShareLabel: implied !== null ? `${formatInr(implied)} / share` : null,
        note: 'Allottee names, share class, and face-value/premium split are not specified',
      });
    }
  }

  const combinedCapital = (initialCapitalInr ?? 0) + allotmentRaisedInr;

  // Loans & borrowing/repayment ledger
  let totalLoanRegisteredInr = 0;
  const loans: LoanRecordRow[] = rawLoans.map((l) => {
    if (l.registered) {
      totalLoanRegisteredInr += l.amountInr;
    }

    const isConflict = l.status === 'chronological-conflict';
    const statusLabel =
      l.status === 'chronological-conflict'
        ? 'Date conflict'
        : l.status === 'unmatched-repayment'
          ? 'Unmatched repayment'
          : l.status === 'repaid'
            ? 'Repaid'
            : 'Open';

    return {
      lender: l.lender,
      amountInr: l.amountInr,
      amountFormatted: formatInr(l.amountInr),
      amountCompact: formatInrCompact(l.amountInr),
      status: l.status,
      statusLabel,
      registeredId: l.registered?.id ?? null,
      registeredDateLabel: formatShortDate(l.registered?.date.iso ?? null),
      registeredIso: l.registered?.date.iso ?? null,
      registeredSourceIdx: l.registered?.sourceIndex ?? null,
      repaidId: l.repaid?.id ?? null,
      repaidDateLabel: formatShortDate(l.repaid?.date.iso ?? null),
      repaidIso: l.repaid?.date.iso ?? null,
      repaidSourceIdx: l.repaid?.sourceIndex ?? null,
      daysBetween: l.daysBetween,
      warningHeadline: isConflict
        ? `Repayment dated ${Math.abs(l.daysBetween ?? 0)} days before loan registration`
        : l.status === 'unmatched-repayment'
          ? 'Repayment has no matching registration record'
          : null,
      warningDetail:
        isConflict && l.registered && l.repaid
          ? `Filing ${l.repaid.id} (repayment, ${formatShortDate(l.repaid.date.iso)}, source row #${l.repaid.sourceIndex + 1}) carries a date ${Math.abs(l.daysBetween ?? 0)} days earlier than ${l.registered.id} (registration, ${formatShortDate(l.registered.date.iso)}, source row #${l.registered.sourceIndex + 1}), even though ${l.repaid.id} has a higher filing ID. Both dates are kept untouched—do not assume whether this reflects a filing typo, delayed registration, or a separate facility.`
          : null,
      issueIds: [...l.issueIds],
    };
  });

  // Combined non-Accounts corporate event log ordered chronologically
  const corporateEvents: CorporateEventRow[] = chronologicalRecords
    .filter((r) => r.status === 'active' && r.raw.form !== 'Accounts')
    .map((r) => {
      const hasHigh = processedDataset.issues.some(
        (i) => i.severity === 'high' && i.filingIds.includes(r.id)
      );
      switch (r.raw.form) {
        case 'Incorporation':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Incorporation' as const,
            summary: `Registered with ${formatInrCompact(r.raw.capital_inr)} capital`,
            detail: `Initial directors: ${r.raw.directors.join(', ')}`,
            isFlagged: hasHigh,
          };
        case 'Annual return':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Annual return' as const,
            summary: `FY ${r.raw.financial_year} — ${r.raw.shareholders} shareholders`,
            detail: 'Annual return filing',
            isFlagged: hasHigh,
          };
        case 'Share allotment':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Equity' as const,
            summary: `${r.raw.shares.toLocaleString('en-IN')} shares allotted`,
            detail: `${formatInr(r.raw.raised_inr)} raised`,
            isFlagged: hasHigh,
          };
        case 'Loan registered':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Debt' as const,
            summary: `Loan registered — ${r.raw.lender}`,
            detail: `${formatInr(r.raw.amount_inr)} · check paired repayment date`,
            isFlagged: hasHigh,
          };
        case 'Loan repaid':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Debt' as const,
            summary: `Loan repaid — ${r.raw.lender}`,
            detail: `${formatInr(r.raw.amount_inr)} · chronology conflict`,
            isFlagged: hasHigh,
          };
        case 'Director left':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Governance' as const,
            summary: `Director resigned — ${r.raw.name}`,
            detail: 'No reason specified in filing',
            isFlagged: hasHigh,
          };
        case 'Director joined':
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Governance' as const,
            summary: `Director appointed — ${r.raw.name}`,
            detail: 'No designation specified in filing',
            isFlagged: hasHigh,
          };
        default:
          return {
            filingId: r.id,
            sourceIndex: r.sourceIndex,
            dateLabel: formatShortDate(r.date.iso),
            isoDate: r.date.iso ?? '',
            category: 'Incorporation' as const,
            summary: r.form,
            detail: '',
            isFlagged: hasHigh,
          };
      }
    });

  return {
    company,
    incorporationDateLabel: formatShortDate(incorporationDate),
    incorporationDateIso: incorporationDate,
    activeDirectorCount: rawDirectors.filter((d) => d.status === 'active').length,
    resignedDirectorCount: rawDirectors.filter((d) => d.status === 'resigned').length,
    initialDirectors,
    directors,
    directorEvents,
    shareholderRows,
    reportedReturnsCount: stats.reportedAnnualReturnYears,
    missingReturnsCount: stats.missingAnnualReturnYears.length,
    totalFySlots: stats.totalFinancialYearsInSpan,
    earliestShareholders:
      earliestSh && earliestSh.count !== null
        ? { fy: earliestSh.financialYear, count: earliestSh.count }
        : null,
    latestShareholders:
      latestSh && latestSh.count !== null
        ? { fy: latestSh.financialYear, count: latestSh.count }
        : null,
    initialCapitalInr,
    initialCapitalCompact:
      initialCapitalInr !== null ? formatInrCompact(initialCapitalInr) : '—',
    initialCapitalFull:
      initialCapitalInr !== null ? formatInr(initialCapitalInr) : '—',
    allotmentRaisedInr,
    allotmentRaisedCompact: formatInrCompact(allotmentRaisedInr),
    allotmentRaisedFull: formatInr(allotmentRaisedInr),
    allotmentShares,
    impliedAllotmentPerShare,
    combinedRecordedCapitalCompact: formatInrCompact(combinedCapital),
    combinedRecordedCapitalFull: formatInr(combinedCapital),
    capitalEntries,
    loans,
    hasLoanChronologyWarning: loans.some(
      (l) =>
        l.status === 'chronological-conflict' ||
        l.status === 'unmatched-repayment'
    ),
    totalLoanRegisteredInr,
    totalLoanRegisteredCompact: formatInrCompact(totalLoanRegisteredInr),
    corporateEvents,
  };
}

export const corporateInfoData: CorporateInfoData = buildCorporateInfoData();
