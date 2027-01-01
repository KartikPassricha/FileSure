import { filingsDataset } from './dataset';
import { processFilingsDataset } from './processDataset';
import type { ProcessedDataset } from '../types/processing';

/** Pre-processed singleton derived immutably from the untouched filings.json dataset. */
export const processedDataset: ProcessedDataset =
  processFilingsDataset(filingsDataset);

export { filingsDataset, datasetSummary, rawFilings } from './dataset';
export { processFilingsDataset } from './processDataset';
export {
  INR_MULTIPLIERS,
  MONETARY_UNITS,
  isMonetaryUnit,
  roundCurrency,
  convertToInr,
  formatInr,
  formatInrCompact,
  normalizeDate,
  daysBetweenIsoDates,
  deriveIndianFinancialYear,
  parseFinancialYearStart,
  getFinancialYearEndDate,
  generateFinancialYearRange,
  extractNumericFilingId,
  normalizeFilingRecord,
  deduplicateFilings,
  resolveAccountRevisions,
  sortFilingsChronologically,
  calculatePctChange,
} from './normalize';
export {
  validateRequiredFields,
  validateDateFormats,
  validateDuplicates,
  validateRevisions,
  validateUnitConsistency,
  validateScaleAnomalies,
  validateFinancialYearContinuity,
  validateLoanLifecycle,
  validateDirectorTenure,
  validateOrderingConsistency,
  validateFilingTimeliness,
  runDatasetValidation,
} from './validate';
