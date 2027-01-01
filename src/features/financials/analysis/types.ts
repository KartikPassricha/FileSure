import type { MonetaryUnit } from '../../../types/filings';

export type PerformanceStatus = 'profit' | 'loss' | 'breakeven' | 'missing';

export type YoYComparisonKind =
  | 'consecutive'
  | 'first-year'
  | 'missing-current-year'
  | 'missing-prior-year';

export type ProfitChangeKind =
  | 'profit-to-profit'
  | 'loss-to-profit'
  | 'profit-to-loss'
  | 'loss-to-loss'
  | 'breakeven-transition'
  | 'not-comparable';

export interface RevisionImpact {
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
  originalMarginPct: number | null;
  revisedMarginPct: number | null;
  marginDeltaPp: number | null;
}

export interface PriorSpanComparison {
  priorFinancialYear: string;
  yearsElapsed: number;
  revenueDeltaInr: number;
  revenueChangePct: number | null;
  profitDeltaInr: number;
  profitChangeKind: ProfitChangeKind;
  marginDeltaPp: number | null;
}

export interface FinancialYearMetrics {
  financialYear: string;
  status: PerformanceStatus;
  filingId: string | null;
  filedDate: string | null;
  sourceUnit: MonetaryUnit | null;
  /** Literal normalized INR revenue (never silently altered). */
  revenueInr: number | null;
  /** Literal normalized INR profit/loss (negative indicates a loss). */
  profitInr: number | null;
  /** Profit margin percentage: (profitInr / revenueInr) * 100. Unit-invariant. */
  profitMarginPct: number | null;
  /** Profit/loss per ₹100 of revenue (identical numerically to profitMarginPct). */
  profitPer100Revenue: number | null;
  /** Consecutive-year comparison status (null YoY across missing years). */
  yoyStatus: YoYComparisonKind;
  priorFinancialYear: string | null;
  /** True when current OR immediate prior FY carries a suspected unit-mislabel flag. */
  yoyDistortedByDataQuality: boolean;
  revenueDeltaInr: number | null;
  revenueYoYPct: number | null;
  profitDeltaInr: number | null;
  /** Percentage profit change ONLY when both years are positive profits. */
  profitYoYPct: number | null;
  profitChangeKind: ProfitChangeKind;
  /** Margin change in percentage points (e.g., +4.23 pp). Unit-invariant. */
  marginDeltaPp: number | null;
  /** Multi-year comparison against last reported FY when immediate prior FY is missing. */
  spanComparison: PriorSpanComparison | null;
  hasRevision: boolean;
  revisionImpact: RevisionImpact | null;
  hasUnitAnomaly: boolean;
  suspectedUnit: MonetaryUnit | null;
  hypothesizedRevenueInr: number | null;
  hypothesizedProfitInr: number | null;
  /** Linked data-quality issue IDs for this financial year. */
  issueIds: string[];
}

export interface UnitSensitivityRow {
  financialYear: string;
  filingId: string;
  basisNote: string;
  isHypothesizedYear: boolean;
  revenueInr: number;
  profitInr: number;
  profitMarginPct: number | null;
  literalRevenueYoYPct: number | null;
  hypothesizedRevenueYoYPct: number | null;
  literalProfitYoYPct: number | null;
  hypothesizedProfitYoYPct: number | null;
}

export type FinancialEventKind =
  | 'loss-to-profit'
  | 'profit-to-loss'
  | 'revenue-growth'
  | 'revenue-decline'
  | 'profitability-improvement'
  | 'profitability-decline'
  | 'revised-statement'
  | 'missing-period'
  | 'data-quality-caveat';

export interface FinancialPerformanceEvent {
  id: string;
  kind: FinancialEventKind;
  financialYear: string;
  comparedToYear: string | null;
  /** True when an intervening missing year sits between comparedToYear and financialYear. */
  spansMissingYear: boolean;
  title: string;
  description: string;
  filingIds: string[];
  metrics: Record<string, number | string | null>;
}

export type InsightCategory =
  | 'overview'
  | 'growth'
  | 'profitability'
  | 'turnaround'
  | 'revision'
  | 'data-caveat';

export type InsightTone = 'positive' | 'negative' | 'caution' | 'neutral';

export interface BusinessInsight {
  id: string;
  category: InsightCategory;
  tone: InsightTone;
  headline: string;
  summary: string;
  financialYears: string[];
  filingIds: string[];
  /** Raw numeric/string facts directly backing the insight statement. */
  evidence: Record<string, number | string | null>;
}

export interface YearValueHighlight {
  financialYear: string;
  filingId: string;
  value: number;
  hasUnitAnomaly: boolean;
}

export interface FinancialAnalysisSummary {
  company: string;
  spanStartFy: string | null;
  spanEndFy: string | null;
  totalYearsInSpan: number;
  reportedYearsCount: number;
  missingYears: string[];
  profitableYears: string[];
  lossYears: string[];
  breakevenYears: string[];
  flaggedUnitAnomalyYears: string[];
  /** Sum of literal normalized INR revenue across all reported FYs. */
  cumulativeRevenueInr: number;
  /** Sum of literal normalized INR profit/loss across all reported FYs. */
  cumulativeProfitInr: number;
  /** Aggregate literal profit margin across cumulative reported years. */
  cumulativeMarginPct: number | null;
  /** True if cumulative totals include a year flagged for suspected unit mislabeling. */
  cumulativeIncludesFlaggedData: boolean;
  /** First reported FY to latest reported FY revenue multiple (if both unflagged). */
  endpointRevenueMultiple: number | null;
  /** Compound annual growth rate (%) from first reported FY to latest reported FY. */
  endpointRevenueCagrPct: number | null;
  endpointYearsElapsed: number | null;
  peakRevenueYear: YearValueHighlight | null;
  lowestRevenueYear: YearValueHighlight | null;
  peakProfitYear: YearValueHighlight | null;
  lowestProfitYear: YearValueHighlight | null;
  bestMarginYear: YearValueHighlight | null;
  worstMarginYear: YearValueHighlight | null;
}

export interface FinancialAnalysisResult {
  company: string;
  currency: 'INR';
  yearlyMetrics: FinancialYearMetrics[];
  unitSensitivity: UnitSensitivityRow[];
  events: FinancialPerformanceEvent[];
  summary: FinancialAnalysisSummary;
  insights: BusinessInsight[];
}
