import {
  formatInr,
  formatInrCompact,
  processedDataset,
} from '../../data';
import type {
  IssueCategory,
  IssueSeverity,
  LoanConflictMetadata,
  NormalizedFiling,
  QualityIssue,
  RevisionMetadata,
  UnitAnomalyMetadata,
} from '../../types/processing';
import { formatShortDate } from '../overview/overviewData';

export interface AuditComparisonRow {
  label: string;
  values: string[];
  tone?: 'default' | 'positive' | 'negative' | 'warning';
}

export interface AuditComparisonTable {
  caption: string;
  headers: string[];
  rows: AuditComparisonRow[];
}

export interface AuditAffectedRecord {
  sourceIndex: number;
  id: string;
  form: string;
  rawDate: string;
  isoDate: string;
  financialYear: string;
  status: string;
}

export interface AuditFinding {
  id: string;
  code: string;
  category: IssueCategory;
  categoryLabel: string;
  severity: IssueSeverity;
  severityLabel: string;
  requiresReview: boolean;
  resolutionLabel: string;
  title: string;
  plainEnglishSummary: string;
  description: string;
  handling: string;
  ruleExplanation: string;
  affectedFilingIds: string[];
  affectedFinancialYears: string[];
  affectedRecords: AuditAffectedRecord[];
  evidenceTable: AuditComparisonTable | null;
  coverageYears?: { fy: string; present: boolean }[];
}

export interface AuditCategoryOption {
  category: IssueCategory;
  label: string;
  count: number;
}

export interface CoverageRow {
  fy: string;
  accounts: 'reported' | 'revised' | 'flagged' | 'missing';
  annualReturn: 'reported' | 'missing';
}

export interface DataQualityAuditData {
  findings: AuditFinding[];
  reviewRequired: AuditFinding[];
  autoHandled: AuditFinding[];
  categories: AuditCategoryOption[];
  coverageRows: CoverageRow[];
  stats: {
    total: number;
    reviewCount: number;
    autoCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    infoCount: number;
    invalidRecordCount: number;
    rawRecordCount: number;
  };
}

const CATEGORY_LABELS: Record<IssueCategory, string> = {
  'duplicate-filing': 'Duplicate Filing',
  'date-format': 'Date Format',
  'invalid-date': 'Invalid Date',
  'missing-field': 'Missing Field',
  'missing-financial-year': 'Missing Financial Year',
  'unit-inconsistency': 'Reporting Units',
  'suspected-unit-error': 'Suspected Unit Error',
  'revised-statement': 'Revised Accounts',
  'chronological-anomaly': 'Loan Chronology',
  'ordering-inversion': 'Ordering Sequence',
  'filing-timeliness': 'Filing Timing',
  'governance-anomaly': 'Governance Sequence',
};

const SEVERITY_LABELS: Record<IssueSeverity, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Info',
};

const RULE_EXPLANATIONS: Partial<Record<string, string>> = {
  SUSPECTED_UNIT_MISLABEL:
    'Neighbor-continuity check: when a reported Accounts revenue deviates more than 10× from every adjacent year, the detector tests whether another Indian unit (rupees, lakhs, or crores) brings the figure back within 0.25×–4.0× of neighboring years.',
  LOAN_REPAID_BEFORE_REGISTRATION:
    'Loan lifecycle check: pairs registration and repayment filings with matching lender and INR amount, then compares their normalized ISO dates. Any repayment dated before registration is flagged without altering either date.',
  UNMATCHED_LOAN_REPAYMENT:
    'Loan lifecycle check: verifies every loan repayment matches a prior registration for the same lender and INR amount.',
  DUPLICATE_FILING_ID:
    'Deduplication check: normalizes dates, units, and fields into a deterministic content fingerprint. Same-ID records with identical normalized payloads are grouped so the ISO-dated copy is retained and extra copies are moved to the audit trail.',
  CONFLICTING_DUPLICATE_ID:
    'Deduplication check: when identical filing IDs hold different normalized payloads, neither record is discarded and the conflict is escalated for manual review.',
  MIXED_MONETARY_UNITS:
    'Unit consistency check: scans active Accounts filings for transitions across rupees, lakhs, and crores so figures are never compared on mixed scales.',
  MISSING_ACCOUNTS_FILINGS:
    'FY continuity check: builds the full Indian April–March financial year range from incorporation to the latest filing and checks that every year has an active Accounts statement.',
  MISSING_ANNUAL_RETURNS:
    'FY continuity check: checks that every financial year in the entity span includes an Annual return filing providing shareholder counts.',
  NON_ISO_DATE_FORMAT:
    'Date hygiene check: verifies every filing date follows ISO-8601 (YYYY-MM-DD). Valid DD/MM/YYYY strings are normalized to ISO in the processed layer while keeping raw values intact.',
  INVALID_FILING_DATE:
    'Date hygiene check: validates actual UTC calendar dates (including leap years) and flags unparseable or nonexistent dates.',
  REVISED_ACCOUNTS_STATEMENT:
    'Revision resolution check: when multiple non-duplicate Accounts filings exist for one financial year, the explicitly revised (or latest-dated) statement becomes active and earlier originals remain linked as superseded.',
  ARRAY_ORDER_INVERSION:
    'Sequence check: compares adjacent rows in the original JSON array to detect records whose normalized filing date goes backward relative to the previous row.',
  ID_SEQUENCE_DATE_INVERSION:
    'Sequence check: compares numeric filing IDs against normalized filing dates to highlight cases where sorting by ID would misorder the company timeline.',
  DELAYED_ACCOUNTS_FILING:
    'Filing timing check: measures days elapsed between financial year-end (March 31) and the Accounts filing date, flagging statements filed more than 240 days after year-end for timeline context.',
  DIRECTOR_EXIT_WITHOUT_APPOINTMENT:
    'Governance sequence check: verifies each departing director appeared as active from incorporation or a prior appointment.',
  DUPLICATE_DIRECTOR_APPOINTMENT:
    'Governance sequence check: checks whether a newly appointed director is already listed as active on the board.',
};

function buildPlainEnglishSummary(issue: QualityIssue): string {
  switch (issue.code) {
    case 'SUSPECTED_UNIT_MISLABEL': {
      const m = issue.metadata as UnitAnomalyMetadata | undefined;
      if (m) {
        return `FY ${issue.financialYears[0]} looks 100× smaller than the years around it—likely tagged in "${m.reportedUnit}" instead of "${m.suspectedUnit}". Needs confirmation before trusting single-year growth.`;
      }
      return 'A financial year appears off by an order of magnitude relative to neighboring years and needs unit verification.';
    }
    case 'LOAN_REPAID_BEFORE_REGISTRATION': {
      const m = issue.metadata as LoanConflictMetadata | undefined;
      if (m && m.daysDifference !== null) {
        return `The ${m.lender} loan repayment is dated ${Math.abs(m.daysDifference)} days before the loan was registered—likely a date or filing entry error that needs manual verification.`;
      }
      return 'A loan repayment appears dated earlier than its matching registration record.';
    }
    case 'DUPLICATE_FILING_ID':
      return `The same filing (${issue.filingIds[0]}) was entered twice with identical figures but different date formats. Kept once in totals; extra copy preserved for audit.`;
    case 'MIXED_MONETARY_UNITS':
      return 'Statements switch between rupees, lakhs, and crores across years. All figures were converted to INR so year-to-year comparisons stay accurate.';
    case 'MISSING_ACCOUNTS_FILINGS':
      return `No annual accounts were filed for FY ${issue.financialYears.join(', ')}. Left explicitly blank so no numbers are guessed across the gap.`;
    case 'MISSING_ANNUAL_RETURNS':
      return `${issue.financialYears.length} financial years lack annual returns, so shareholder counts are unavailable for those years.`;
    case 'NON_ISO_DATE_FORMAT':
      return `One record used DD/MM/YYYY instead of YYYY-MM-DD. Standardized automatically so chronological sorting works reliably.`;
    case 'REVISED_ACCOUNTS_STATEMENT': {
      const m = issue.metadata as RevisionMetadata | undefined;
      if (m) {
        return `FY ${m.financialYear} was updated by a revised filing (${m.revisedFilingId}), adjusting revenue and profit. Revised figures are active; the original stays accessible.`;
      }
      return 'A revised financial statement superseded an earlier filing for the same year.';
    }
    case 'ARRAY_ORDER_INVERSION':
      return 'A record appears out of date order inside the source JSON list. Reordered automatically by filing date for the timeline.';
    case 'ID_SEQUENCE_DATE_INVERSION':
      return `A higher filing ID (${issue.filingIds[1] ?? ''}) carries an earlier date than a lower ID (${issue.filingIds[0] ?? ''}). Timeline sorts by date, not ID.`;
    case 'DELAYED_ACCOUNTS_FILING':
      return `FY ${issue.financialYears[0]} accounts were filed later than the typical late-October window; noted for context without guessing the cause.`;
    default:
      return issue.description;
  }
}

function buildAffectedRecords(
  issue: QualityIssue,
  allRecords: readonly NormalizedFiling[]
): AuditAffectedRecord[] {
  const matched =
    issue.sourceIndices.length > 0
      ? allRecords.filter((r) => issue.sourceIndices.includes(r.sourceIndex))
      : allRecords.filter((r) => issue.filingIds.includes(r.id));

  return matched.map((r) => ({
    sourceIndex: r.sourceIndex,
    id: r.id,
    form: r.form,
    rawDate: r.date.raw,
    isoDate: r.date.iso ?? 'Invalid',
    financialYear: r.financialYear ?? '—',
    status: r.status.charAt(0).toUpperCase() + r.status.slice(1),
  }));
}

function buildEvidenceTable(
  issue: QualityIssue,
  affectedRecords: readonly AuditAffectedRecord[]
): AuditComparisonTable | null {
  switch (issue.code) {
    case 'SUSPECTED_UNIT_MISLABEL': {
      const m = issue.metadata as UnitAnomalyMetadata | undefined;
      if (!m) return null;
      return {
        caption: `Scale comparison for FY ${issue.financialYears[0]} (${issue.filingIds.join(', ')})`,
        headers: ['Basis / Period', 'Revenue (INR)', 'Profit (INR)', 'vs. Prior FY'],
        rows: [
          {
            label: m.previousFinancialYear
              ? `Prior FY ${m.previousFinancialYear}`
              : 'Prior FY',
            values: [
              m.previousRevenueInr !== null
                ? formatInrCompact(m.previousRevenueInr)
                : '—',
              '—',
              'Baseline',
            ],
          },
          {
            label: `Literal reported ("${m.reportedUnit}")`,
            values: [
              formatInrCompact(m.literalRevenueInr),
              formatInrCompact(m.literalProfitInr),
              m.literalYoYFromPrevPct !== null
                ? `${m.literalYoYFromPrevPct}%`
                : '—',
            ],
            tone: 'warning',
          },
          {
            label: `If "${m.suspectedUnit}" (unverified)`,
            values: [
              formatInrCompact(m.hypothesizedRevenueInr),
              formatInrCompact(m.hypothesizedProfitInr),
              m.hypothesizedYoYFromPrevPct !== null
                ? `+${m.hypothesizedYoYFromPrevPct}%`
                : '—',
            ],
            tone: 'positive',
          },
          {
            label: m.nextFinancialYear
              ? `Next FY ${m.nextFinancialYear}`
              : 'Next FY',
            values: [
              m.nextRevenueInr !== null
                ? formatInrCompact(m.nextRevenueInr)
                : '—',
              '—',
              m.hypothesizedYoYToNextPct !== null
                ? `+${m.hypothesizedYoYToNextPct}% vs. alt`
                : '—',
            ],
          },
        ],
      };
    }

    case 'LOAN_REPAID_BEFORE_REGISTRATION': {
      const m = issue.metadata as LoanConflictMetadata | undefined;
      if (!m) return null;
      return {
        caption: `${m.lender} loan chronology (${formatInr(m.amountInr)})`,
        headers: ['Event', 'Filing ID', 'Filed Date', 'Sequence Note'],
        rows: [
          {
            label: 'Loan registered',
            values: [
              m.registeredFilingId ?? '—',
              formatShortDate(m.registeredDate),
              'Expected first',
            ],
          },
          {
            label: 'Loan repaid',
            values: [
              m.repaidFilingId ?? '—',
              formatShortDate(m.repaidDate),
              m.daysDifference !== null
                ? `${m.daysDifference} days vs. reg.`
                : '—',
            ],
            tone: 'warning',
          },
        ],
      };
    }

    case 'REVISED_ACCOUNTS_STATEMENT': {
      const m = issue.metadata as RevisionMetadata | undefined;
      if (!m) return null;
      const revSign = m.revenueDeltaInr >= 0 ? '+' : '';
      const profSign = m.profitDeltaInr >= 0 ? '+' : '';
      return {
        caption: `Original vs. revised figures for FY ${m.financialYear}`,
        headers: ['Metric', `Original (${m.originalFilingId})`, `Revised (${m.revisedFilingId})`, 'Change'],
        rows: [
          {
            label: 'Revenue (INR)',
            values: [
              formatInr(m.originalRevenueInr),
              formatInr(m.revisedRevenueInr),
              `${revSign}${formatInrCompact(m.revenueDeltaInr)} (${m.revenueDeltaPct !== null ? `${revSign}${m.revenueDeltaPct}%` : 'n/a'})`,
            ],
          },
          {
            label: 'Profit (INR)',
            values: [
              formatInr(m.originalProfitInr),
              formatInr(m.revisedProfitInr),
              `${profSign}${formatInrCompact(m.profitDeltaInr)} (${m.profitDeltaPct !== null ? `${profSign}${m.profitDeltaPct}%` : 'n/a'})`,
            ],
            tone: m.profitDeltaInr < 0 ? 'negative' : 'positive',
          },
        ],
      };
    }

    case 'MIXED_MONETARY_UNITS': {
      const m = issue.metadata as
        | { byYear?: { id: string; financialYear: string; unit: string }[] }
        | undefined;
      if (!m?.byYear?.length) return null;
      return {
        caption: 'Reported monetary units by financial year',
        headers: ['Financial Year', 'Filing ID', 'Reported Unit', 'Multiplier to INR'],
        rows: m.byYear.map((row) => ({
          label: row.financialYear,
          values: [
            row.id,
            row.unit,
            row.unit === 'crores'
              ? '× 1,00,00,000'
              : row.unit === 'lakhs'
                ? '× 1,00,000'
                : '× 1',
          ],
          tone: row.unit === 'crores' ? 'positive' : 'default',
        })),
      };
    }

    case 'DUPLICATE_FILING_ID':
    case 'NON_ISO_DATE_FORMAT':
    case 'ARRAY_ORDER_INVERSION':
    case 'ID_SEQUENCE_DATE_INVERSION': {
      if (affectedRecords.length === 0) return null;
      return {
        caption: 'Source record comparison',
        headers: ['Array Index', 'Filing ID', 'Raw Date', 'ISO Date', 'Status'],
        rows: affectedRecords.map((r) => ({
          label: `#${r.sourceIndex + 1} (idx ${r.sourceIndex})`,
          values: [r.id, r.rawDate, r.isoDate, r.status],
          tone:
            r.rawDate !== r.isoDate || r.status === 'Duplicate'
              ? 'warning'
              : 'default',
        })),
      };
    }

    case 'DELAYED_ACCOUNTS_FILING': {
      const m = issue.metadata as
        | { fyEndDate?: string; filedDate?: string; daysAfterFyEnd?: number }
        | undefined;
      if (!m) return null;
      return {
        caption: `Filing lag details for ${issue.filingIds.join(', ')}`,
        headers: ['FY End Date', 'Actual Filed Date', 'Elapsed Days', 'Reference Threshold'],
        rows: [
          {
            label: formatShortDate(m.fyEndDate ?? null),
            values: [
              formatShortDate(m.filedDate ?? null),
              m.daysAfterFyEnd !== undefined ? `${m.daysAfterFyEnd} days` : '—',
              '> 240 days',
            ],
          },
        ],
      };
    }

    default:
      return null;
  }
}

function buildDataQualityAudit(): DataQualityAuditData {
  const { issues, allRecords, financialStatements, stats } = processedDataset;

  const findings: AuditFinding[] = issues.map((issue) => {
    const affectedRecords = buildAffectedRecords(issue, allRecords);
    const isMissingFyIssue =
      issue.code === 'MISSING_ACCOUNTS_FILINGS' ||
      issue.code === 'MISSING_ANNUAL_RETURNS';

    const coverageYears = isMissingFyIssue
      ? financialStatements.map((stmt) => ({
          fy: stmt.financialYear,
          present:
            issue.code === 'MISSING_ACCOUNTS_FILINGS'
              ? stmt.status === 'reported'
              : stmt.hasAnnualReturn,
        }))
      : undefined;

    return {
      id: issue.id,
      code: issue.code,
      category: issue.category,
      categoryLabel: CATEGORY_LABELS[issue.category],
      severity: issue.severity,
      severityLabel: SEVERITY_LABELS[issue.severity],
      requiresReview: issue.requiresReview,
      resolutionLabel: issue.requiresReview
        ? 'Needs verification'
        : 'Auto-handled',
      title: issue.title,
      plainEnglishSummary: buildPlainEnglishSummary(issue),
      description: issue.description,
      handling: issue.handling,
      ruleExplanation:
        RULE_EXPLANATIONS[issue.code] ??
        'Automated validation check executed by src/data/validate.ts against the normalized dataset.',
      affectedFilingIds: [...issue.filingIds],
      affectedFinancialYears: [...issue.financialYears],
      affectedRecords,
      evidenceTable: buildEvidenceTable(issue, affectedRecords),
      coverageYears,
    };
  });

  const reviewRequired = findings.filter((f) => f.requiresReview);
  const autoHandled = findings.filter((f) => !f.requiresReview);

  const categoryCounts = new Map<IssueCategory, number>();
  for (const f of findings) {
    categoryCounts.set(f.category, (categoryCounts.get(f.category) ?? 0) + 1);
  }
  const categories: AuditCategoryOption[] = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({
      category,
      label: CATEGORY_LABELS[category],
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const coverageRows: CoverageRow[] = financialStatements.map((stmt) => ({
    fy: stmt.financialYear,
    accounts:
      stmt.status === 'missing'
        ? 'missing'
        : stmt.hasUnitAnomaly
          ? 'flagged'
          : stmt.hasRevision
            ? 'revised'
            : 'reported',
    annualReturn: stmt.hasAnnualReturn ? 'reported' : 'missing',
  }));

  return {
    findings,
    reviewRequired,
    autoHandled,
    categories,
    coverageRows,
    stats: {
      total: findings.length,
      reviewCount: reviewRequired.length,
      autoCount: autoHandled.length,
      highCount: stats.issuesBySeverity.high,
      mediumCount: stats.issuesBySeverity.medium,
      lowCount: stats.issuesBySeverity.low,
      infoCount: stats.issuesBySeverity.info,
      invalidRecordCount: stats.invalidRecordCount,
      rawRecordCount: stats.rawRecordCount,
    },
  };
}

export const dataQualityAudit: DataQualityAuditData = buildDataQualityAudit();
