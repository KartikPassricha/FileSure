import rawDataset from '../../filings.json';
import type {
  DatasetSummary,
  FilingForm,
  FilingRecord,
  FilingsDataset,
  FormCount,
} from '../types/filings';

/**
 * Typed access to the original, unmodified source dataset.
 * Normalization, deduplication, unit conversion, and anomaly detection
 * are intentionally deferred to dedicated feature modules.
 */
export const filingsDataset: FilingsDataset = rawDataset as FilingsDataset;

function extractCalendarYear(dateValue: string): number | null {
  const isoMatch = /^(\d{4})-\d{2}-\d{2}$/.exec(dateValue);
  if (isoMatch) {
    return Number(isoMatch[1]);
  }
  const dmyMatch = /^\d{2}\/\d{2}\/(\d{4})$/.exec(dateValue);
  if (dmyMatch) {
    return Number(dmyMatch[1]);
  }
  return null;
}

function buildDatasetSummary(dataset: FilingsDataset): DatasetSummary {
  const { filings, company, note } = dataset;

  const uniqueIds = new Set<string>();
  const formMap = new Map<FilingForm, number>();
  const fySet = new Set<string>();
  const years: number[] = [];

  let incorporationDate: string | null = null;
  let accountsRecords = 0;

  for (const record of filings) {
    uniqueIds.add(record.id);
    formMap.set(record.form, (formMap.get(record.form) ?? 0) + 1);

    if (record.financial_year !== null) {
      fySet.add(record.financial_year);
    }

    if (record.form === 'Accounts') {
      accountsRecords += 1;
    }

    if (record.form === 'Incorporation' && incorporationDate === null) {
      incorporationDate = record.filed;
    }

    const year = extractCalendarYear(record.filed);
    if (year !== null) {
      years.push(year);
    }
  }

  const formCounts: FormCount[] = Array.from(formMap.entries())
    .map(([form, count]) => ({ form, count }))
    .sort((a, b) => b.count - a.count || a.form.localeCompare(b.form));

  const minYear = years.length > 0 ? Math.min(...years) : null;
  const maxYear = years.length > 0 ? Math.max(...years) : null;
  const dateSpanLabel =
    minYear !== null && maxYear !== null ? `${minYear} – ${maxYear}` : 'N/A';

  const isPrivateLimited = company.endsWith('Private Limited');
  const shortName = isPrivateLimited
    ? company.replace(/\s+Private Limited$/, '')
    : company;

  return {
    company,
    shortName,
    entityType: isPrivateLimited ? 'Private Limited' : 'Corporate Entity',
    sourceNote: note,
    totalRecords: filings.length,
    uniqueRecordIds: uniqueIds.size,
    uniqueForms: formMap.size,
    accountsRecords,
    observedFinancialYears: fySet.size,
    dateSpanLabel,
    incorporationDate,
    formCounts,
  };
}

export const datasetSummary: DatasetSummary = buildDatasetSummary(filingsDataset);

export const rawFilings: FilingRecord[] = filingsDataset.filings;
