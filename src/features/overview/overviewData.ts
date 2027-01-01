import {
  formatInr,
  formatInrCompact,
  processedDataset,
} from '../../data';
import { financialAnalysis } from '../financials/analysis';

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Formats an ISO date (YYYY-MM-DD) concisely as "11 Jul 2016". */
export function formatShortDate(isoDate: string | null): string {
  if (!isoDate) {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = MONTH_SHORT[monthIndex] ?? match[2];
  return `${day} ${month} ${year}`;
}

export function formatMonthYear(isoDate: string | null): string {
  if (!isoDate) {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const monthIndex = Number(match[2]) - 1;
  const month = MONTH_SHORT[monthIndex] ?? match[2];
  return `${month} ${match[1]}`;
}

export interface OverviewMilestone {
  dateLabel: string;
  title: string;
  detail: string;
  filingRef: string;
  isFlagged?: boolean;
}

export interface OverviewData {
  company: string;
  entityType: string;
  sourceNote: string;
  incorporationDateLabel: string;
  incorporationDateIso: string | null;
  registeredCapitalLabel: string;
  registeredCapitalFull: string;
  totalFilings: number;
  activeFilings: number;
  duplicateFilings: number;
  supersededFilings: number;
  latestFy: string;
  latestFyFiledLabel: string;
  latestFilingId: string;
  activeDirectors: string[];
  resignedDirectors: string[];
  latestShareholders: number | null;
  latestShareholdersFy: string | null;
  missingAnnualReturnsCount: number;
  latestRevenueCompact: string;
  latestRevenueFull: string;
  latestProfitCompact: string;
  latestProfitFull: string;
  latestMarginLabel: string;
  latestMarginDeltaLabel: string;
  profitableYearsSummary: string;
  cagrLabel: string;
  cagrDetail: string;
  yoyCaveatLabel: string;
  executiveParagraphs: string[];
  milestones: OverviewMilestone[];
  highSeverityCount: number;
  mediumSeverityCount: number;
  lowSeverityCount: number;
  infoSeverityCount: number;
  totalIssueCount: number;
  highPriorityIssues: { id: string; title: string; summary: string }[];
  unitAnomalyYear: string | null;
  unitAnomalyFilingId: string | null;
  unitAnomalyHypRev: string | null;
}

function buildOverviewData(): OverviewData {
  const { stats, directors, loans, activeRecords, issues, company, sourceNote } =
    processedDataset;
  const { summary, yearlyMetrics, unitSensitivity } = financialAnalysis;

  const incorporationRecord = activeRecords.find(
    (r) => r.raw.form === 'Incorporation'
  );
  const allotmentRecord = activeRecords.find(
    (r) => r.raw.form === 'Share allotment'
  );
  const revisionRecord = activeRecords.find(
    (r) => r.form === 'Accounts' && r.supersedes.length > 0
  );

  const registeredCapitalInr = incorporationRecord?.amountInr ?? null;
  const latestReported =
    [...yearlyMetrics].reverse().find((r) => r.status !== 'missing') ?? null;
  const firstReported =
    yearlyMetrics.find((r) => r.status !== 'missing') ?? null;
  const lossYearRow = yearlyMetrics.find((r) => r.status === 'loss' && r.yoyStatus === 'consecutive') ?? null;
  const marginStreakRows = yearlyMetrics.slice(-4).filter((r) => r.status !== 'missing');
  const latestWithShareholders =
    [...processedDataset.financialStatements]
      .reverse()
      .find((s) => s.shareholders !== null) ?? null;

  const flaggedRow = yearlyMetrics.find((r) => r.hasUnitAnomaly) ?? null;
  const sensFlagged = unitSensitivity.find((r) => r.isHypothesizedYear) ?? null;
  const sensNext = unitSensitivity.find((r) => !r.isHypothesizedYear) ?? null;

  const activeDirectorNames = directors
    .filter((d) => d.status === 'active')
    .map((d) => d.name);
  const resignedDirectorNames = directors
    .filter((d) => d.status === 'resigned')
    .map((d) => d.name);

  const primaryLoan = loans[0] ?? null;

  // Build concise, strictly data-grounded executive summary paragraphs.
  const paragraph1Parts: string[] = [];
  if (
    processedDataset.incorporationDate &&
    registeredCapitalInr !== null &&
    firstReported &&
    latestReported &&
    summary.endpointRevenueMultiple !== null &&
    summary.endpointRevenueCagrPct !== null
  ) {
    const firstOutcome =
      (firstReported.profitInr ?? 0) < 0
        ? `a ${formatInrCompact(Math.abs(firstReported.profitInr ?? 0))} loss`
        : `${formatInrCompact(firstReported.profitInr ?? 0)} profit`;
    paragraph1Parts.push(
      `Incorporated on ${formatShortDate(processedDataset.incorporationDate)} with ${formatInrCompact(registeredCapitalInr)} in registered capital, ${company} expanded from ${formatInrCompact(firstReported.revenueInr ?? 0)} revenue (${firstOutcome}) in FY ${firstReported.financialYear} to ${formatInrCompact(latestReported.revenueInr ?? 0)} revenue and ${formatInrCompact(latestReported.profitInr ?? 0)} profit in FY ${latestReported.financialYear}—a ${summary.endpointRevenueMultiple.toFixed(1)}× scale increase (${summary.endpointRevenueCagrPct}% average annual growth across ${summary.endpointYearsElapsed} years).`
    );
  }
  if (lossYearRow) {
    const marginChain =
      marginStreakRows.length >= 2
        ? ` (${(marginStreakRows[0].profitMarginPct ?? 0).toFixed(2)}% to ${(marginStreakRows[marginStreakRows.length - 1].profitMarginPct ?? 0).toFixed(2)}%)`
        : '';
    paragraph1Parts.push(
      `${summary.profitableYears.length} of ${summary.reportedYearsCount} reported financial years were profitable. The sole reported pullback occurred in FY ${lossYearRow.financialYear} (revenue ${lossYearRow.revenueYoYPct}%, loss of ${formatInrCompact(Math.abs(lossYearRow.profitInr ?? 0))}; no cause is stated in the filings), followed by steady margin expansion across the last four reported years${marginChain}.`
    );
  }

  const p2Items: string[] = [];
  if (allotmentRecord && allotmentRecord.raw.form === 'Share allotment') {
    p2Items.push(
      `a ${formatInrCompact(allotmentRecord.raw.raised_inr)} share allotment (${allotmentRecord.raw.shares.toLocaleString('en-IN')} shares, ${formatMonthYear(allotmentRecord.date.iso)})`
    );
  }
  const boardResigned = directors.find((d) => d.status === 'resigned');
  const boardJoined = directors.find(
    (d) => d.status === 'active' && d.appointedSource === 'Director joined'
  );
  if (boardResigned && boardJoined) {
    p2Items.push(
      `a board transition on ${formatShortDate(boardJoined.appointedDate)} (${boardResigned.name} replaced by ${boardJoined.name})`
    );
  }
  if (revisionRecord) {
    p2Items.push(
      `revised FY ${revisionRecord.financialYear} accounts (${revisionRecord.id} superseding ${revisionRecord.supersedes.join(', ')})`
    );
  }
  if (primaryLoan) {
    const conflictNote =
      primaryLoan.status === 'chronological-conflict'
        ? ` whose repayment is dated ${Math.abs(primaryLoan.daysBetween ?? 0)} days before registration`
        : '';
    p2Items.push(
      `a ${formatInrCompact(primaryLoan.amountInr)} ${primaryLoan.lender} loan${conflictNote}`
    );
  }
  const paragraph2 =
    p2Items.length > 0
      ? `Key corporate developments recorded in the filings include ${p2Items.slice(0, -1).join(', ')}, and ${p2Items[p2Items.length - 1]}.`
      : '';

  const p3Parts: string[] = [];
  if (stats.missingAccountsYears.length > 0) {
    p3Parts.push(
      `FY ${stats.missingAccountsYears.join(', ')} accounts are missing (withholding 1-year YoY growth across the gap)`
    );
  }
  if (flaggedRow && sensFlagged && sensNext) {
    p3Parts.push(
      `FY ${flaggedRow.financialYear} (${flaggedRow.filingId}) is tagged in "${flaggedRow.sourceUnit}" despite neighboring crores-scale filings—if crores were intended, revenue growth would be +${sensFlagged.hypothesizedRevenueYoYPct}% in FY ${sensFlagged.financialYear} and +${sensNext.hypothesizedRevenueYoYPct}% in FY ${sensNext.financialYear}`
    );
  }
  const paragraph3 =
    p3Parts.length > 0
      ? `Data notes to keep in view: ${p3Parts.join('; ')}. All headline figures below use literal normalized INR values.`
      : '';

  // Key chronological developments
  const milestones: OverviewMilestone[] = [];
  if (incorporationRecord) {
    milestones.push({
      dateLabel: formatMonthYear(incorporationRecord.date.iso),
      title: 'Company incorporated',
      detail: `${registeredCapitalInr !== null ? formatInrCompact(registeredCapitalInr) : '—'} registered capital · 2 founding directors`,
      filingRef: incorporationRecord.id,
    });
  }
  if (allotmentRecord && allotmentRecord.raw.form === 'Share allotment') {
    milestones.push({
      dateLabel: formatMonthYear(allotmentRecord.date.iso),
      title: 'Equity share allotment',
      detail: `${allotmentRecord.raw.shares.toLocaleString('en-IN')} shares · ${formatInrCompact(allotmentRecord.raw.raised_inr)} raised`,
      filingRef: allotmentRecord.id,
    });
  }
  if (primaryLoan && primaryLoan.registered) {
    milestones.push({
      dateLabel: formatMonthYear(primaryLoan.registered.date.iso),
      title: `${primaryLoan.lender} loan conflict`,
      detail: `${formatInrCompact(primaryLoan.amountInr)} · repayment dated before registration`,
      filingRef: [primaryLoan.registered.id, primaryLoan.repaid?.id]
        .filter(Boolean)
        .join(' / '),
      isFlagged: primaryLoan.status === 'chronological-conflict',
    });
  }
  if (boardResigned && boardJoined) {
    milestones.push({
      dateLabel: formatMonthYear(boardJoined.appointedDate),
      title: 'Board transition',
      detail: `${boardResigned.name} exited; ${boardJoined.name} appointed`,
      filingRef: `${boardResigned.filingIds[1] ?? ''} / ${boardJoined.filingIds[0] ?? ''}`.replace(/^\s*\/\s*/, ''),
    });
  }
  if (revisionRecord) {
    const revMetricsRow = yearlyMetrics.find(
      (r) => r.financialYear === revisionRecord.financialYear
    );
    const profDelta = revMetricsRow?.revisionImpact?.profitDeltaInr ?? null;
    const revDetail =
      profDelta !== null
        ? `Supersedes ${revisionRecord.supersedes.join(', ')} (${profDelta < 0 ? 'lowered' : 'raised'} profit by ${formatInrCompact(Math.abs(profDelta))})`
        : `Supersedes ${revisionRecord.supersedes.join(', ')}`;
    milestones.push({
      dateLabel: formatMonthYear(revisionRecord.date.iso),
      title: `FY ${revisionRecord.financialYear} accounts revised`,
      detail: revDetail,
      filingRef: revisionRecord.id,
    });
  }
  if (latestReported) {
    milestones.push({
      dateLabel: formatMonthYear(latestReported.filedDate),
      title: `FY ${latestReported.financialYear} accounts filed`,
      detail: `${formatInrCompact(latestReported.revenueInr ?? 0)} revenue · ${(latestReported.profitMarginPct ?? 0).toFixed(2)}% margin`,
      filingRef: latestReported.filingId ?? '—',
    });
  }

  const highPriorityIssues = issues
    .filter((i) => i.severity === 'high')
    .map((i) => {
      if (i.code === 'SUSPECTED_UNIT_MISLABEL') {
        const meta = i.metadata as
          | {
              reportedUnit?: string;
              literalRevenueInr?: number;
              previousRevenueInr?: number | null;
              nextRevenueInr?: number | null;
            }
          | undefined;
        const prevTxt =
          meta?.previousRevenueInr != null
            ? formatInrCompact(meta.previousRevenueInr)
            : 'prior year';
        const nextTxt =
          meta?.nextRevenueInr != null
            ? formatInrCompact(meta.nextRevenueInr)
            : 'next year';
        return {
          id: i.id,
          title: i.title,
          summary: `Tagged "${meta?.reportedUnit ?? flaggedRow?.sourceUnit}" (${formatInrCompact(meta?.literalRevenueInr ?? flaggedRow?.revenueInr ?? 0)}) between ${prevTxt} and ${nextTxt} years.`,
        };
      }
      if (i.code === 'LOAN_REPAID_BEFORE_REGISTRATION' && primaryLoan) {
        return {
          id: i.id,
          title: i.title,
          summary: `Repayment (${formatShortDate(primaryLoan.repaid?.date.iso ?? null)}) precedes registration (${formatShortDate(primaryLoan.registered?.date.iso ?? null)}).`,
        };
      }
      return { id: i.id, title: i.title, summary: i.description };
    });

  const isPrivateLimited = company.endsWith('Private Limited');

  return {
    company,
    entityType: isPrivateLimited ? 'Private Limited' : 'Corporate Entity',
    sourceNote,
    incorporationDateLabel: formatShortDate(processedDataset.incorporationDate),
    incorporationDateIso: processedDataset.incorporationDate,
    registeredCapitalLabel:
      registeredCapitalInr !== null ? formatInr(registeredCapitalInr) : '—',
    registeredCapitalFull:
      registeredCapitalInr !== null ? formatInrCompact(registeredCapitalInr) : '—',
    totalFilings: stats.rawRecordCount,
    activeFilings: stats.activeRecordCount,
    duplicateFilings: stats.duplicateRecordCount,
    supersededFilings: stats.supersededRecordCount,
    latestFy: latestReported ? `FY ${latestReported.financialYear}` : '—',
    latestFyFiledLabel: latestReported?.filedDate
      ? `Filed ${formatShortDate(latestReported.filedDate)}`
      : '—',
    latestFilingId: latestReported?.filingId ?? '—',
    activeDirectors: activeDirectorNames,
    resignedDirectors: resignedDirectorNames,
    latestShareholders: latestWithShareholders?.shareholders ?? null,
    latestShareholdersFy: latestWithShareholders
      ? `FY ${latestWithShareholders.financialYear}`
      : null,
    missingAnnualReturnsCount: stats.missingAnnualReturnYears.length,
    latestRevenueCompact:
      latestReported?.revenueInr !== null && latestReported?.revenueInr !== undefined
        ? formatInrCompact(latestReported.revenueInr)
        : '—',
    latestRevenueFull:
      latestReported?.revenueInr !== null && latestReported?.revenueInr !== undefined
        ? formatInr(latestReported.revenueInr)
        : '—',
    latestProfitCompact:
      latestReported?.profitInr !== null && latestReported?.profitInr !== undefined
        ? formatInrCompact(latestReported.profitInr)
        : '—',
    latestProfitFull:
      latestReported?.profitInr !== null && latestReported?.profitInr !== undefined
        ? formatInr(latestReported.profitInr)
        : '—',
    latestMarginLabel:
      latestReported?.profitMarginPct !== null &&
      latestReported?.profitMarginPct !== undefined
        ? `${latestReported.profitMarginPct.toFixed(2)}%`
        : '—',
    latestMarginDeltaLabel:
      latestReported?.marginDeltaPp !== null &&
      latestReported?.marginDeltaPp !== undefined
        ? `${latestReported.marginDeltaPp >= 0 ? '+' : ''}${latestReported.marginDeltaPp.toFixed(2)} pp vs FY ${latestReported.priorFinancialYear}`
        : 'Unit-invariant ratio',
    profitableYearsSummary: `${summary.profitableYears.length} of ${summary.reportedYearsCount} reported years profitable`,
    cagrLabel:
      summary.endpointRevenueCagrPct !== null
        ? `${summary.endpointRevenueCagrPct.toFixed(2)}%`
        : '—',
    cagrDetail:
      summary.endpointYearsElapsed !== null &&
      summary.endpointRevenueMultiple !== null &&
      firstReported &&
      latestReported
        ? `${summary.endpointYearsElapsed}-yr CAGR (FY ${firstReported.financialYear.slice(2)}–${latestReported.financialYear.slice(2)}) · ${summary.endpointRevenueMultiple.toFixed(1)}× scale`
        : 'Normalized INR span',
    yoyCaveatLabel:
      flaggedRow && sensNext
        ? `FY ${latestReported?.financialYear} YoY pending ${flaggedRow.filingId} review (est. +${sensNext.hypothesizedRevenueYoYPct}% if Cr)`
        : 'No pending unit caveats',
    executiveParagraphs: [paragraph1Parts.join(' '), paragraph2, paragraph3].filter(
      Boolean
    ),
    milestones,
    highSeverityCount: stats.issuesBySeverity.high,
    mediumSeverityCount: stats.issuesBySeverity.medium,
    lowSeverityCount: stats.issuesBySeverity.low,
    infoSeverityCount: stats.issuesBySeverity.info,
    totalIssueCount: stats.issueCountTotal,
    highPriorityIssues,
    unitAnomalyYear: flaggedRow?.financialYear ?? null,
    unitAnomalyFilingId: flaggedRow?.filingId ?? null,
    unitAnomalyHypRev: sensFlagged ? formatInrCompact(sensFlagged.revenueInr) : null,
  };
}

export const overviewData: OverviewData = buildOverviewData();
