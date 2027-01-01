import { processedDataset } from '../../../data';
import { analyzeFinancialPerformance } from './calculations';
import type { FinancialAnalysisResult } from './types';

/** Pre-computed financial analysis grounded in the normalized filings dataset. */
export const financialAnalysis: FinancialAnalysisResult =
  analyzeFinancialPerformance(processedDataset);

export {
  analyzeFinancialPerformance,
  computeYearlyMetrics,
  computeUnitSensitivity,
  detectFinancialEvents,
  computeSummaryMetrics,
} from './calculations';
export { generateBusinessInsights } from './insights';
export type * from './types';
