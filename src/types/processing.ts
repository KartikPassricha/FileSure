import type { FilingForm, FilingRecord, MonetaryUnit } from './filings';

export type DateFormatKind = 'iso' | 'dmy-slash' | 'invalid';

export interface NormalizedDate {
  raw: string;
  iso: string | null;
  timestampMs: number | null;
  format: DateFormatKind;
  isValid: boolean;
  error: string | null;
}

export type RecordStatus = 'active' | 'duplicate' | 'superseded' | 'invalid';

export interface NormalizedAccountMetrics {
  sourceUnit: MonetaryUnit;
  multiplierToInr: number;
  rawRevenue: number;
  rawProfit: number;
  /** Literal conversion to INR without altering suspected mislabeled units. */
  revenueInr: number;
  /** Literal conversion to INR without altering suspected mislabeled units. */
  profitInr: number;
  profitMarginPct: number | null;
  isRevised: boolean;
  revisionNote: string | null;
}

export interface NormalizedFiling<T extends FilingRecord = FilingRecord> {
  /** Zero-based index in the original filings.json array. */
  sourceIndex: number;
  /** Exact, unmodified reference from the source dataset. */
  raw: T;
  id: string;
  form: FilingForm;
  date: NormalizedDate;
  /** Exact financial_year value from source (null for event-based forms). */
  financialYear: string | null;
  /** Indian April–March FY derived from the filed date (informational only). */
  derivedFinancialYear: string | null;
  /** Monetary amount in INR for non-Accounts filings with an INR field. */
  amountInr: number | null;
  /** Normalized metrics in INR for Accounts filings. */
  accountMetrics: NormalizedAccountMetrics | null;
  /** Deterministic content fingerprint used for duplicate comparison. */
  contentFingerprint: string;
  /** Lifecycle status after deduplication and revision resolution. */
  status: RecordStatus;
  /** For duplicate records: sourceIndex of the retained canonical record. */
  canonicalSourceIndex: number | null;
  /** For canonical records that absorbed duplicates: sourceIndices dropped from active views. */
  duplicateSourceIndices: number[];
  /** For superseded Accounts filings: ID of the active revision that replaced it. */
  supersededBy: string | null;
  /** For active revised Accounts filings: IDs of earlier filings it superseded. */
  supersedes: string[];
  /** IDs of validation issues referencing this record. */
  issueIds: string[];
}

export type IssueSeverity = 'high' | 'medium' | 'low' | 'info';

export type IssueCategory =
  | 'duplicate-filing'
  | 'date-format'
  | 'invalid-date'
  | 'missing-field'
  | 'missing-financial-year'
  | 'unit-inconsistency'
  | 'suspected-unit-error'
  | 'revised-statement'
  | 'chronological-anomaly'
  | 'ordering-inversion'
  | 'filing-timeliness'
  | 'governance-anomaly';

export interface UnitAnomalyMetadata {
  reportedUnit: MonetaryUnit;
  suspectedUnit: MonetaryUnit;
  literalRevenueInr: number;
  literalProfitInr: number;
  hypothesizedRevenueInr: number;
  hypothesizedProfitInr: number;
  previousFinancialYear: string | null;
  previousRevenueInr: number | null;
  nextFinancialYear: string | null;
  nextRevenueInr: number | null;
  literalYoYFromPrevPct: number | null;
  hypothesizedYoYFromPrevPct: number | null;
  literalYoYToNextPct: number | null;
  hypothesizedYoYToNextPct: number | null;
}

export interface RevisionMetadata {
  financialYear: string;
  originalFilingId: string;
  revisedFilingId: string;
  originalRevenueInr: number;
  revisedRevenueInr: number;
  revenueDeltaInr: number;
  revenueDeltaPct: number | null;
  originalProfitInr: number;
  revisedProfitInr: number;
  profitDeltaInr: number;
  profitDeltaPct: number | null;
}

export interface LoanConflictMetadata {
  lender: string;
  amountInr: number;
  registeredFilingId: string | null;
  registeredDate: string | null;
  repaidFilingId: string | null;
  repaidDate: string | null;
  daysDifference: number | null;
}

export interface QualityIssue {
  id: string;
  code: string;
  category: IssueCategory;
  severity: IssueSeverity;
  title: string;
  description: string;
  /** How the processing pipeline handled this issue (never silently mutating facts). */
  handling: string;
  filingIds: string[];
  sourceIndices: number[];
  financialYears: string[];
  requiresReview: boolean;
  metadata?:
    | UnitAnomalyMetadata
    | RevisionMetadata
    | LoanConflictMetadata
    | Record<string, unknown>;
}

export interface FinancialYearStatement {
  financialYear: string;
  status: 'reported' | 'missing';
  activeFiling: NormalizedFiling | null;
  supersededFilings: NormalizedFiling[];
  duplicateFilings: NormalizedFiling[];
  hasAnnualReturn: boolean;
  annualReturnFiling: NormalizedFiling | null;
  shareholders: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  profitMarginPct: number | null;
  sourceUnit: MonetaryUnit | null;
  hasRevision: boolean;
  hasUnitAnomaly: boolean;
  suspectedUnit: MonetaryUnit | null;
  hypothesizedRevenueInr: number | null;
  hypothesizedProfitInr: number | null;
  issueIds: string[];
}

export interface LoanPairSummary {
  lender: string;
  amountInr: number;
  registered: NormalizedFiling | null;
  repaid: NormalizedFiling | null;
  daysBetween: number | null;
  status: 'repaid' | 'open' | 'chronological-conflict' | 'unmatched-repayment';
  issueIds: string[];
}

export interface DirectorSummary {
  name: string;
  status: 'active' | 'resigned';
  appointedDate: string | null;
  appointedSource: 'Incorporation' | 'Director joined' | null;
  resignedDate: string | null;
  filingIds: string[];
}

export interface ProcessingStats {
  rawRecordCount: number;
  activeRecordCount: number;
  duplicateRecordCount: number;
  supersededRecordCount: number;
  invalidRecordCount: number;
  totalFinancialYearsInSpan: number;
  reportedAccountsYears: number;
  missingAccountsYears: string[];
  reportedAnnualReturnYears: number;
  missingAnnualReturnYears: string[];
  issueCountTotal: number;
  issuesBySeverity: Record<IssueSeverity, number>;
  issuesByCategory: Partial<Record<IssueCategory, number>>;
}

export interface ProcessedDataset {
  company: string;
  sourceNote: string;
  incorporationDate: string | null;
  /** Original raw filings, unmodified reference. */
  rawFilings: readonly FilingRecord[];
  /** Every record after normalization, in original source order. */
  allRecords: NormalizedFiling[];
  /** All records sorted chronologically by normalized filing date. */
  chronologicalRecords: NormalizedFiling[];
  /** Active records only (excluding exact duplicates and superseded revisions). */
  activeRecords: NormalizedFiling[];
  /** Exact duplicate records retained for auditability. */
  duplicateRecords: NormalizedFiling[];
  /** Earlier Accounts filings superseded by revised filings, retained for auditability. */
  supersededRecords: NormalizedFiling[];
  /** Continuous FY table from incorporation/earliest FY through latest observed FY. */
  financialStatements: FinancialYearStatement[];
  /** Paired loan lifecycle summary. */
  loans: LoanPairSummary[];
  /** Derived director appointment/exit roster. */
  directors: DirectorSummary[];
  /** Structured validation issues and anomalies. */
  issues: QualityIssue[];
  /** Summary counters for downstream UI and audits. */
  stats: ProcessingStats;
}
