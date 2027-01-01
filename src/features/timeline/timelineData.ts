import {
  formatInr,
  formatInrCompact,
  processedDataset,
  roundCurrency,
} from '../../data';
import type { FilingForm } from '../../types/filings';
import type {
  IssueSeverity,
  NormalizedFiling,
  RecordStatus,
} from '../../types/processing';
import { financialAnalysis } from '../financials/analysis';
import { formatShortDate } from '../overview/overviewData';

export type TimelineCategory =
  | 'financials'
  | 'capital-debt'
  | 'governance'
  | 'returns';

export type TimelineFilterId = 'all' | TimelineCategory | 'flagged';

export interface TimelineDetailRow {
  label: string;
  value: string;
  mono?: boolean;
  tone?: 'default' | 'positive' | 'negative' | 'warning';
}

export interface TimelineLinkedIssue {
  id: string;
  severity: IssueSeverity;
  code: string;
  title: string;
  handling: string;
}

export interface TimelineEntry {
  key: string;
  entryType: 'filing' | 'gap';
  calendarYear: number;
  sortDateIso: string;
  dateShortLabel: string;
  isoDate: string | null;
  rawDate: string | null;
  hasDateFormatDiff: boolean;
  filingId: string | null;
  form: FilingForm | null;
  category: TimelineCategory;
  status: RecordStatus | 'missing-gap';
  title: string;
  subtitle: string;
  narrative: string;
  badges: { label: string; variant: 'neutral' | 'teal' | 'navy' | 'amber' }[];
  nodeTone: 'active' | 'highlight' | 'flagged' | 'muted' | 'gap';
  isFlagged: boolean;
  isAuditCopy: boolean;
  metadataRows: TimelineDetailRow[];
  detailRows: TimelineDetailRow[];
  linkedIssues: TimelineLinkedIssue[];
}

export interface TimelineYearGroup {
  year: number;
  entries: TimelineEntry[];
  activeCount: number;
  auditCopyCount: number;
  flaggedCount: number;
}

export interface TimelineStats {
  rawTotal: number;
  activeTotal: number;
  duplicateTotal: number;
  supersededTotal: number;
  flaggedEntryCount: number;
  dateFormatAnomalyCount: number;
  missingGapCount: number;
  spanLabel: string;
}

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

function formatDayMonth(isoDate: string | null): string {
  if (!isoDate) return 'Unknown';
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const month = MONTH_SHORT[Number(match[1]) - 1] ?? match[1];
  const day = Number(match[2]);
  return `${day} ${month}`;
}

function categoryForForm(form: FilingForm): TimelineCategory {
  switch (form) {
    case 'Accounts':
      return 'financials';
    case 'Incorporation':
    case 'Share allotment':
    case 'Loan registered':
    case 'Loan repaid':
      return 'capital-debt';
    case 'Director joined':
    case 'Director left':
      return 'governance';
    case 'Annual return':
      return 'returns';
  }
}

function buildFilingEntry(
  record: NormalizedFiling,
  allRecords: readonly NormalizedFiling[]
): TimelineEntry {
  const { raw, date, accountMetrics } = record;
  const category = categoryForForm(raw.form);
  const year = date.iso ? Number(date.iso.slice(0, 4)) : 0;

  const issueMap = new Map(processedDataset.issues.map((i) => [i.id, i]));
  const linkedIssues: TimelineLinkedIssue[] = record.issueIds
    .map((id) => issueMap.get(id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i))
    .map((i) => ({
      id: i.id,
      severity: i.severity,
      code: i.code,
      title: i.title,
      handling: i.handling,
    }));

  const hasHighIssue = linkedIssues.some((i) => i.severity === 'high');
  const hasDateFormatDiff =
    date.iso !== null && date.raw.trim() !== date.iso;
  const isAuditCopy =
    record.status === 'duplicate' || record.status === 'superseded';

  const metricsByFy = new Map(
    financialAnalysis.yearlyMetrics.map((m) => [m.financialYear, m])
  );
  const fyMetrics = record.financialYear
    ? metricsByFy.get(record.financialYear) ?? null
    : null;

  const badges: TimelineEntry['badges'] = [];
  if (record.status === 'duplicate') {
    badges.push({ label: 'Duplicate copy', variant: 'neutral' });
  } else if (record.status === 'superseded') {
    badges.push({ label: 'Superseded', variant: 'neutral' });
  }
  if (hasDateFormatDiff) {
    badges.push({ label: 'DD/MM/YYYY raw', variant: 'amber' });
  }
  if (accountMetrics?.isRevised) {
    badges.push({ label: 'Revised', variant: 'teal' });
  }
  if (hasHighIssue) {
    badges.push({
      label:
        raw.form === 'Accounts' ? 'Unit review' : 'Date conflict',
      variant: 'amber',
    });
  }
  if (record.duplicateSourceIndices.length > 0) {
    badges.push({ label: 'Canonical copy', variant: 'navy' });
  }

  let title: string = raw.form;
  let subtitle = '';
  let narrative = '';
  const detailRows: TimelineDetailRow[] = [];

  switch (raw.form) {
    case 'Incorporation': {
      title = 'Company incorporated';
      subtitle = `${formatInrCompact(raw.capital_inr)} registered capital · ${raw.directors.length} founding directors`;
      narrative = `${processedDataset.company} was incorporated with ${formatInr(raw.capital_inr)} in registered capital and ${raw.directors.join(' and ')} named as the initial directors.`;
      detailRows.push(
        { label: 'Registered Capital', value: formatInr(raw.capital_inr), mono: true },
        { label: 'Initial Directors', value: raw.directors.join(', ') }
      );
      break;
    }

    case 'Accounts': {
      const m = accountMetrics!;
      const fyLabel = `FY ${raw.financial_year}`;
      const isNegative = m.profitInr < 0;
      const revShort = formatInrCompact(m.revenueInr);
      const profShort = formatInrCompact(Math.abs(m.profitInr));

      if (record.status === 'duplicate') {
        title = `${fyLabel} Accounts (duplicate record)`;
        subtitle = `Identical to canonical ${record.id} after date normalization · raw date ${date.raw}`;
        narrative = `This duplicate ${record.id} entry carries the exact same FY ${raw.financial_year} figures (${raw.revenue} ${raw.unit} revenue, ${raw.profit} ${raw.unit} profit) as source index ${record.canonicalSourceIndex}, recorded using DD/MM/YYYY date formatting ("${date.raw}"). It is preserved here for auditability and excluded from active financial totals.`;
      } else if (record.status === 'superseded') {
        title = `${fyLabel} Accounts (original, superseded)`;
        subtitle = `${revShort} revenue · ${isNegative ? `${profShort} loss` : `${profShort} profit`} · replaced by ${record.supersededBy}`;
        narrative = `Original FY ${raw.financial_year} financial statement filed before the revised statement ${record.supersededBy}. Kept accessible here for full comparison; active financial figures reflect ${record.supersededBy}.`;
      } else if (fyMetrics?.hasUnitAnomaly) {
        title = `${fyLabel} Accounts filed (unit flagged)`;
        subtitle = `${revShort} literal revenue · ${profShort} profit · tagged "${raw.unit}"`;
        narrative = `Reports ${raw.revenue} revenue and ${raw.profit} profit tagged in "${raw.unit}" (${formatInr(m.revenueInr)} revenue, ${formatInr(m.profitInr)} profit). Because surrounding years sit in the crores range, this unit label is flagged for review. Profit margin (${(m.profitMarginPct ?? 0).toFixed(2)}%) is unaffected by unit scaling.`;
      } else if (m.isRevised && fyMetrics?.revisionImpact) {
        const rev = fyMetrics.revisionImpact;
        title = `${fyLabel} Accounts revised`;
        subtitle = `${revShort} revenue · ${profShort} profit · supersedes ${rev.originalFilingId}`;
        narrative = `Revised statement marked "${m.revisionNote}" superseding ${rev.originalFilingId}. Compared with the original filing, revenue changed by ${rev.revenueDeltaInr >= 0 ? '+' : ''}${formatInrCompact(rev.revenueDeltaInr)} (${rev.revenueDeltaPct !== null ? `${rev.revenueDeltaPct > 0 ? '+' : ''}${rev.revenueDeltaPct}%` : 'n/a'}) and profit changed by ${rev.profitDeltaInr >= 0 ? '+' : ''}${formatInrCompact(rev.profitDeltaInr)} (${rev.profitDeltaPct !== null ? `${rev.profitDeltaPct > 0 ? '+' : ''}${rev.profitDeltaPct}%` : 'n/a'}).`;
      } else if (fyMetrics?.yoyStatus === 'first-year') {
        title = `${fyLabel} Accounts filed`;
        subtitle = `${revShort} revenue · ${profShort} ${isNegative ? 'loss' : 'profit'} (${(m.profitMarginPct ?? 0).toFixed(2)}% margin)`;
        narrative = `First reported annual accounts statement in the dataset, showing ${revShort} in revenue and a ${isNegative ? 'loss' : 'profit'} of ${profShort} (reported in ${raw.unit}).`;
      } else if (fyMetrics?.profitChangeKind === 'loss-to-profit') {
        title = `${fyLabel} Accounts — turned profitable`;
        subtitle = `${revShort} revenue (+${fyMetrics.revenueYoYPct}%) · ${profShort} profit`;
        narrative = `First profitable year on record. Revenue grew ${fyMetrics.revenueYoYPct}% versus FY ${fyMetrics.priorFinancialYear} and results moved from loss to profit (+${formatInrCompact(fyMetrics.profitDeltaInr ?? 0)} swing).`;
      } else if (fyMetrics?.profitChangeKind === 'profit-to-loss') {
        const delayIssue = record.issueIds
          .map((id) => issueMap.get(id))
          .find((i) => i?.code === 'DELAYED_ACCOUNTS_FILING');
        const delayDays = (delayIssue?.metadata as { daysAfterFyEnd?: number } | undefined)?.daysAfterFyEnd;
        const delayClause =
          delayDays !== undefined
            ? ` This filing was submitted ${delayDays} days after FY end—later than the typical late-October cadence.`
            : '';
        title = `${fyLabel} Accounts — swung to loss`;
        subtitle = `${revShort} revenue (${fyMetrics.revenueYoYPct}%) · ${profShort} loss`;
        narrative = `Revenue declined ${Math.abs(fyMetrics.revenueYoYPct ?? 0)}% and results moved from profit in FY ${fyMetrics.priorFinancialYear} to a ${profShort} loss (${fyMetrics.marginDeltaPp} pp margin drop).${delayClause} The filings do not state what caused the decline or the filing date.`;
      } else if (fyMetrics?.yoyDistortedByDataQuality && fyMetrics.priorFinancialYear) {
        title = `${fyLabel} Accounts filed (peak reported year)`;
        subtitle = `${revShort} revenue · ${profShort} profit (${(m.profitMarginPct ?? 0).toFixed(2)}% margin)`;
        narrative = `Highest reported revenue (${revShort}), profit (${profShort}), and profit margin (${(m.profitMarginPct ?? 0).toFixed(2)}%) in the dataset. One-year YoY growth vs. FY ${fyMetrics.priorFinancialYear} is not shown as confirmed growth because FY ${fyMetrics.priorFinancialYear} carries a suspected unit-mislabel flag.`;
      } else if (fyMetrics?.revenueYoYPct !== null && fyMetrics) {
        title = `${fyLabel} Accounts filed`;
        subtitle = `${revShort} revenue (${fyMetrics.revenueYoYPct >= 0 ? '+' : ''}${fyMetrics.revenueYoYPct}%) · ${profShort} profit`;
        narrative = `Annual accounts reported in ${raw.unit}, showing ${revShort} revenue (${fyMetrics.revenueYoYPct >= 0 ? '+' : ''}${fyMetrics.revenueYoYPct}% YoY) and ${profShort} profit (${(m.profitMarginPct ?? 0).toFixed(2)}% margin).`;
      } else {
        title = `${fyLabel} Accounts filed`;
        subtitle = `${revShort} revenue · ${profShort} ${isNegative ? 'loss' : 'profit'}`;
        narrative = `Annual accounts converted to INR from reported unit "${raw.unit}".`;
      }

      if (record.duplicateSourceIndices.length > 0) {
        const dupDates = record.duplicateSourceIndices
          .map((idx) => `"${allRecords[idx]?.date.raw ?? ''}"`)
          .join(', ');
        narrative += ` Note: an identical copy with raw date ${dupDates} exists at source index ${record.duplicateSourceIndices.join(', ')} and is merged under this canonical ISO-dated entry.`;
      }

      detailRows.push(
        { label: 'Reported Unit', value: raw.unit, mono: true },
        {
          label: 'Raw Revenue / Profit',
          value: `${raw.revenue} / ${raw.profit} ${raw.unit}`,
          mono: true,
        },
        { label: 'Normalized Revenue', value: formatInr(m.revenueInr), mono: true },
        {
          label: 'Normalized Profit',
          value: formatInr(m.profitInr),
          mono: true,
          tone: isNegative ? 'negative' : 'positive',
        },
        {
          label: 'Profit Margin',
          value: m.profitMarginPct !== null ? `${m.profitMarginPct.toFixed(2)}%` : '—',
          mono: true,
        }
      );

      if (m.revisionNote) {
        detailRows.push({ label: 'Filing Note', value: m.revisionNote });
      }
      if (fyMetrics?.hasUnitAnomaly && fyMetrics.hypothesizedRevenueInr !== null) {
        detailRows.push({
          label: `If "${fyMetrics.suspectedUnit}" (unverified)`,
          value: `${formatInrCompact(fyMetrics.hypothesizedRevenueInr)} rev / ${formatInrCompact(fyMetrics.hypothesizedProfitInr ?? 0)} profit`,
          tone: 'warning',
        });
      }
      if (record.status === 'superseded' && record.supersededBy) {
        detailRows.push({
          label: 'Superseded By',
          value: record.supersededBy,
          mono: true,
        });
      }
      if (record.status === 'duplicate' && record.canonicalSourceIndex !== null) {
        detailRows.push({
          label: 'Canonical Copy',
          value: `Source index ${record.canonicalSourceIndex}`,
          mono: true,
        });
      }
      break;
    }

    case 'Annual return': {
      title = `FY ${raw.financial_year} Annual return`;
      subtitle = `${raw.shareholders} shareholders reported`;
      const priorReturns = allRecords
        .filter(
          (r) =>
            r.raw.form === 'Annual return' &&
            r.status === 'active' &&
            r.financialYear !== null &&
            r.financialYear < raw.financial_year
        )
        .sort((a, b) => (a.financialYear ?? '').localeCompare(b.financialYear ?? ''));
      const prevReturn = priorReturns[priorReturns.length - 1] ?? null;

      if (prevReturn && prevReturn.raw.form === 'Annual return') {
        const diff = raw.shareholders - prevReturn.raw.shareholders;
        narrative =
          diff === 0
            ? `Annual return for FY ${raw.financial_year} records ${raw.shareholders} shareholders, unchanged from FY ${prevReturn.financialYear} (${prevReturn.id}).`
            : `Annual return for FY ${raw.financial_year} records ${raw.shareholders} shareholders (${diff > 0 ? '+' : ''}${diff} versus ${prevReturn.raw.shareholders} in the last recorded annual return, FY ${prevReturn.financialYear}). Intervening years without annual returns have no recorded shareholder count.`;
      } else {
        narrative = `First annual return recorded in the dataset (FY ${raw.financial_year}), reporting ${raw.shareholders} shareholders.`;
      }

      detailRows.push({
        label: 'Shareholders',
        value: String(raw.shareholders),
        mono: true,
      });
      break;
    }

    case 'Share allotment': {
      const impliedPrice =
        raw.shares > 0 ? roundCurrency(raw.raised_inr / raw.shares) : null;
      title = 'Equity share allotment';
      subtitle = `${raw.shares.toLocaleString('en-IN')} shares · ${formatInrCompact(raw.raised_inr)} raised`;
      narrative = `Company allotted ${raw.shares.toLocaleString('en-IN')} shares, raising ${formatInr(raw.raised_inr)}${impliedPrice !== null ? ` (implied ${formatInr(impliedPrice)} per share based purely on raised_inr ÷ shares)` : ''}. The filing does not list allottees or share class.`;
      detailRows.push(
        { label: 'Shares Allotted', value: raw.shares.toLocaleString('en-IN'), mono: true },
        { label: 'Capital Raised', value: formatInr(raw.raised_inr), mono: true }
      );
      if (impliedPrice !== null) {
        detailRows.push({
          label: 'Implied Value / Share',
          value: formatInr(impliedPrice),
          mono: true,
        });
      }
      break;
    }

    case 'Loan registered': {
      const loanPair = processedDataset.loans.find(
        (l) => l.registered?.sourceIndex === record.sourceIndex
      );
      title = `Loan registered — ${raw.lender}`;
      subtitle = `${formatInrCompact(raw.amount_inr)}${loanPair?.status === 'chronological-conflict' ? ' · paired repayment dated earlier' : ''}`;
      narrative =
        loanPair?.status === 'chronological-conflict' && loanPair.repaid
          ? `Registers a ${formatInr(raw.amount_inr)} loan with ${raw.lender}. Note: matching repayment filing ${loanPair.repaid.id} is dated ${formatShortDate(loanPair.repaid.date.iso)}—${Math.abs(loanPair.daysBetween ?? 0)} days earlier than this registration. Both records remain untouched and flagged for review.`
          : `Registers a ${formatInr(raw.amount_inr)} loan facility with ${raw.lender}.`;
      detailRows.push(
        { label: 'Lender', value: raw.lender },
        { label: 'Loan Amount', value: formatInr(raw.amount_inr), mono: true }
      );
      if (loanPair?.repaid) {
        detailRows.push({
          label: 'Paired Repayment',
          value: `${loanPair.repaid.id} (${loanPair.repaid.date.iso})`,
          mono: true,
          tone: loanPair.status === 'chronological-conflict' ? 'warning' : 'default',
        });
      }
      break;
    }

    case 'Loan repaid': {
      const loanPair = processedDataset.loans.find(
        (l) => l.repaid?.sourceIndex === record.sourceIndex
      );
      title = `Loan repaid — ${raw.lender}`;
      subtitle = `${formatInrCompact(raw.amount_inr)}${loanPair?.status === 'chronological-conflict' ? ` · ${Math.abs(loanPair.daysBetween ?? 0)} days before registration` : ''}`;
      narrative =
        loanPair?.status === 'chronological-conflict' && loanPair.registered
          ? `Records repayment of ${formatInr(raw.amount_inr)} to ${raw.lender}, dated ${date.iso}. Chronological conflict: this date is ${Math.abs(loanPair.daysBetween ?? 0)} days before matching registration ${loanPair.registered.id} (${loanPair.registered.date.iso}), even though ${record.id} carries a later filing ID and appears later in filings.json. Placed by filed date without altering the source record.`
          : `Records repayment of ${formatInr(raw.amount_inr)} to ${raw.lender}.`;
      detailRows.push(
        { label: 'Lender', value: raw.lender },
        { label: 'Repayment Amount', value: formatInr(raw.amount_inr), mono: true }
      );
      if (loanPair?.registered) {
        detailRows.push({
          label: 'Paired Registration',
          value: `${loanPair.registered.id} (${loanPair.registered.date.iso})`,
          mono: true,
          tone: loanPair.status === 'chronological-conflict' ? 'warning' : 'default',
        });
        detailRows.push({
          label: 'Gap (Repaid − Reg.)',
          value: `${loanPair.daysBetween} days`,
          mono: true,
          tone: (loanPair.daysBetween ?? 0) < 0 ? 'warning' : 'default',
        });
      }
      break;
    }

    case 'Director left': {
      const director = processedDataset.directors.find(
        (d) => d.name === raw.name
      );
      title = `Director resigned — ${raw.name}`;
      subtitle = director?.appointedDate
        ? `Served since ${formatShortDate(director.appointedDate)}`
        : 'Board departure recorded';
      const sameDayJoin = allRecords.find(
        (r) =>
          r.raw.form === 'Director joined' &&
          r.date.iso === date.iso &&
          r.status === 'active'
      );
      narrative =
        sameDayJoin && sameDayJoin.raw.form === 'Director joined'
          ? `${raw.name} stepped down as director on the same date that ${sameDayJoin.raw.name} joined (${sameDayJoin.id}), leaving the board size unchanged. No reason for the departure is stated in the filings.`
          : `${raw.name} stepped down as director. No reason is stated in the filings.`;
      detailRows.push({ label: 'Director', value: raw.name });
      if (director?.appointedDate) {
        detailRows.push({
          label: 'Appointed Date',
          value: formatShortDate(director.appointedDate),
          mono: true,
        });
      }
      break;
    }

    case 'Director joined': {
      const sameDayExit = allRecords.find(
        (r) =>
          r.raw.form === 'Director left' &&
          r.date.iso === date.iso &&
          r.status === 'active'
      );
      title = `Director appointed — ${raw.name}`;
      subtitle =
        sameDayExit && sameDayExit.raw.form === 'Director left'
          ? `Same-day replacement for ${sameDayExit.raw.name}`
          : 'Board appointment recorded';
      narrative =
        sameDayExit && sameDayExit.raw.form === 'Director left'
          ? `${raw.name} joined the board on the same date that ${sameDayExit.raw.name} resigned (${sameDayExit.id}).`
          : `${raw.name} joined the board of directors.`;
      detailRows.push({ label: 'Director', value: raw.name });
      break;
    }
  }

  const metadataRows: TimelineDetailRow[] = [
    { label: 'Filing ID', value: record.id, mono: true },
    { label: 'Form Category', value: raw.form },
    {
      label: 'Filed Date (ISO)',
      value: date.iso ?? 'Invalid',
      mono: true,
    },
    {
      label: 'Raw Date String',
      value: date.raw,
      mono: true,
      tone: hasDateFormatDiff ? 'warning' : 'default',
    },
    {
      label: 'Reported FY',
      value: record.financialYear ?? 'None (event filing)',
      mono: Boolean(record.financialYear),
    },
    {
      label: 'Derived Indian FY',
      value: record.derivedFinancialYear ?? '—',
      mono: Boolean(record.derivedFinancialYear),
    },
    {
      label: 'Source Array Index',
      value: `${record.sourceIndex} (row #${record.sourceIndex + 1} of ${allRecords.length})`,
      mono: true,
    },
    {
      label: 'Record Status',
      value:
        record.status.charAt(0).toUpperCase() + record.status.slice(1),
    },
  ];

  let nodeTone: TimelineEntry['nodeTone'] = 'active';
  if (isAuditCopy) {
    nodeTone = 'muted';
  } else if (hasHighIssue) {
    nodeTone = 'flagged';
  } else if (
    raw.form === 'Incorporation' ||
    raw.form === 'Share allotment' ||
    Boolean(accountMetrics?.isRevised)
  ) {
    nodeTone = 'highlight';
  }

  return {
    key: `filing-${record.sourceIndex}-${record.id}`,
    entryType: 'filing',
    calendarYear: year,
    sortDateIso: date.iso ?? '9999-99-99',
    dateShortLabel: formatDayMonth(date.iso),
    isoDate: date.iso,
    rawDate: date.raw,
    hasDateFormatDiff,
    filingId: record.id,
    form: raw.form,
    category,
    status: record.status,
    title,
    subtitle,
    narrative,
    badges,
    nodeTone,
    isFlagged: hasHighIssue || hasDateFormatDiff || isAuditCopy,
    isAuditCopy,
    metadataRows,
    detailRows,
    linkedIssues,
  };
}

function buildMissingGapEntries(): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const { spanStartFy, spanEndFy } = financialAnalysis.summary;
  for (const fy of processedDataset.stats.missingAccountsYears) {
    const startYear = Number(fy.slice(0, 4));
    // Indian Accounts for FY YYYY-(YY+1) are typically filed ~Oct of (YYYY+1).
    const expectedFilingYear = startYear + 1;
    entries.push({
      key: `gap-accounts-${fy}`,
      entryType: 'gap',
      calendarYear: expectedFilingYear,
      sortDateIso: `${expectedFilingYear}-10-31`,
      dateShortLabel: 'Oct est.',
      isoDate: null,
      rawDate: null,
      hasDateFormatDiff: false,
      filingId: null,
      form: null,
      category: 'financials',
      status: 'missing-gap',
      title: `Missing FY ${fy} Accounts filing`,
      subtitle: 'No Accounts statement exists for this financial year in filings.json',
      narrative: `Within the FY ${spanStartFy} to FY ${spanEndFy} span, no Accounts filing is present for FY ${fy}. Based on the late-October filing cadence of other original statements, it is placed here as an explicit gap marker—not as a source filing record. One-year YoY growth across this gap is withheld rather than interpolated.`,
      badges: [{ label: 'Missing period', variant: 'neutral' }],
      nodeTone: 'gap',
      isFlagged: true,
      isAuditCopy: false,
      metadataRows: [
        { label: 'Record Type', value: 'Continuity gap marker' },
        { label: 'Missing FY', value: fy, mono: true },
        { label: 'Placement Basis', value: 'Expected Oct filing window' },
      ],
      detailRows: [
        {
          label: 'Impact',
          value: `FY ${fy} metrics null; following year 1-yr YoY withheld`,
        },
      ],
      linkedIssues: processedDataset.issues
        .filter((i) => i.code === 'MISSING_ACCOUNTS_FILINGS')
        .map((i) => ({
          id: i.id,
          severity: i.severity,
          code: i.code,
          title: i.title,
          handling: i.handling,
        })),
    });
  }
  return entries;
}

export interface TimelineDataset {
  yearGroups: TimelineYearGroup[];
  allEntries: TimelineEntry[];
  years: number[];
  stats: TimelineStats;
}

function buildTimelineDataset(): TimelineDataset {
  const filingEntries = processedDataset.chronologicalRecords.map((rec) =>
    buildFilingEntry(rec, processedDataset.allRecords)
  );
  const gapEntries = buildMissingGapEntries();

  const allEntries = [...filingEntries, ...gapEntries].sort((a, b) => {
    if (a.sortDateIso !== b.sortDateIso) {
      return a.sortDateIso.localeCompare(b.sortDateIso);
    }
    if (a.entryType !== b.entryType) {
      return a.entryType === 'filing' ? -1 : 1;
    }
    return a.key.localeCompare(b.key);
  });

  const groupMap = new Map<number, TimelineEntry[]>();
  for (const entry of allEntries) {
    const bucket = groupMap.get(entry.calendarYear) ?? [];
    bucket.push(entry);
    groupMap.set(entry.calendarYear, bucket);
  }

  const years = Array.from(groupMap.keys()).sort((a, b) => a - b);
  const yearGroups: TimelineYearGroup[] = years.map((year) => {
    const entries = groupMap.get(year) ?? [];
    return {
      year,
      entries,
      activeCount: entries.filter(
        (e) => e.entryType === 'filing' && !e.isAuditCopy
      ).length,
      auditCopyCount: entries.filter((e) => e.isAuditCopy).length,
      flaggedCount: entries.filter((e) => e.isFlagged).length,
    };
  });

  const spanLabel =
    years.length > 0 ? `${years[0]} – ${years[years.length - 1]}` : '—';

  return {
    yearGroups,
    allEntries,
    years,
    stats: {
      rawTotal: processedDataset.stats.rawRecordCount,
      activeTotal: processedDataset.stats.activeRecordCount,
      duplicateTotal: processedDataset.stats.duplicateRecordCount,
      supersededTotal: processedDataset.stats.supersededRecordCount,
      flaggedEntryCount: allEntries.filter((e) => e.isFlagged).length,
      dateFormatAnomalyCount: filingEntries.filter((e) => e.hasDateFormatDiff)
        .length,
      missingGapCount: gapEntries.length,
      spanLabel,
    },
  };
}

export const timelineDataset: TimelineDataset = buildTimelineDataset();
