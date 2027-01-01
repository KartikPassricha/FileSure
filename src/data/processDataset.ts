import type { FilingsDataset } from '../types/filings';
import type {
  DirectorSummary,
  FinancialYearStatement,
  IssueCategory,
  IssueSeverity,
  LoanPairSummary,
  NormalizedFiling,
  ProcessedDataset,
  ProcessingStats,
  QualityIssue,
  UnitAnomalyMetadata,
} from '../types/processing';
import {
  daysBetweenIsoDates,
  deduplicateFilings,
  normalizeFilingRecord,
  resolveAccountRevisions,
  sortFilingsChronologically,
} from './normalize';
import { runDatasetValidation } from './validate';

function buildFinancialStatements(
  expectedYears: readonly string[],
  allRecords: readonly NormalizedFiling[],
  issues: readonly QualityIssue[]
): FinancialYearStatement[] {
  return expectedYears.map((fy) => {
    const fyAccounts = allRecords.filter(
      (r) => r.form === 'Accounts' && r.financialYear === fy
    );
    const activeFiling = fyAccounts.find((r) => r.status === 'active') ?? null;
    const supersededFilings = fyAccounts.filter((r) => r.status === 'superseded');
    const duplicateFilings = fyAccounts.filter((r) => r.status === 'duplicate');

    const annualReturnFiling =
      allRecords.find(
        (r) =>
          r.form === 'Annual return' &&
          r.status === 'active' &&
          r.financialYear === fy
      ) ?? null;

    const shareholders =
      annualReturnFiling && annualReturnFiling.raw.form === 'Annual return'
        ? annualReturnFiling.raw.shareholders
        : null;

    const fyIssueIds = issues
      .filter((issue) => issue.financialYears.includes(fy))
      .map((issue) => issue.id);

    const unitAnomalyIssue = issues.find(
      (issue) =>
        issue.code === 'SUSPECTED_UNIT_MISLABEL' &&
        activeFiling !== null &&
        issue.filingIds.includes(activeFiling.id)
    );
    const anomalyMeta = unitAnomalyIssue?.metadata as UnitAnomalyMetadata | undefined;

    const metrics = activeFiling?.accountMetrics ?? null;

    return {
      financialYear: fy,
      status: activeFiling ? 'reported' : 'missing',
      activeFiling,
      supersededFilings,
      duplicateFilings,
      hasAnnualReturn: annualReturnFiling !== null,
      annualReturnFiling,
      shareholders,
      revenueInr: metrics?.revenueInr ?? null,
      profitInr: metrics?.profitInr ?? null,
      profitMarginPct: metrics?.profitMarginPct ?? null,
      sourceUnit: metrics?.sourceUnit ?? null,
      hasRevision: supersededFilings.length > 0 || Boolean(metrics?.isRevised),
      hasUnitAnomaly: Boolean(unitAnomalyIssue),
      suspectedUnit: anomalyMeta?.suspectedUnit ?? null,
      hypothesizedRevenueInr: anomalyMeta?.hypothesizedRevenueInr ?? null,
      hypothesizedProfitInr: anomalyMeta?.hypothesizedProfitInr ?? null,
      issueIds: fyIssueIds,
    };
  });
}

function buildLoanSummaries(
  allRecords: readonly NormalizedFiling[],
  issues: readonly QualityIssue[]
): LoanPairSummary[] {
  const active = allRecords.filter((r) => r.status === 'active');
  const keyFor = (lender: string, amount: number) =>
    `${lender.trim().toLowerCase()}::${amount}`;

  const registrations = new Map<string, NormalizedFiling[]>();
  const repayments = new Map<string, NormalizedFiling[]>();

  for (const rec of active) {
    if (rec.raw.form === 'Loan registered') {
      const key = keyFor(rec.raw.lender, rec.raw.amount_inr);
      registrations.set(key, [...(registrations.get(key) ?? []), rec]);
    } else if (rec.raw.form === 'Loan repaid') {
      const key = keyFor(rec.raw.lender, rec.raw.amount_inr);
      repayments.set(key, [...(repayments.get(key) ?? []), rec]);
    }
  }

  const allKeys = new Set([...registrations.keys(), ...repayments.keys()]);
  const summaries: LoanPairSummary[] = [];

  for (const key of allKeys) {
    const regs = [...(registrations.get(key) ?? [])].sort((a, b) =>
      (a.date.iso ?? '').localeCompare(b.date.iso ?? '')
    );
    const reps = [...(repayments.get(key) ?? [])].sort((a, b) =>
      (a.date.iso ?? '').localeCompare(b.date.iso ?? '')
    );

    const count = Math.max(regs.length, reps.length);
    for (let i = 0; i < count; i += 1) {
      const reg = regs[i] ?? null;
      const rep = reps[i] ?? null;
      const ref = reg ?? rep!;
      const lender =
        ref.raw.form === 'Loan registered' || ref.raw.form === 'Loan repaid'
          ? ref.raw.lender
          : '';
      const amountInr =
        ref.raw.form === 'Loan registered' || ref.raw.form === 'Loan repaid'
          ? ref.raw.amount_inr
          : 0;

      const daysBetween =
        reg?.date.iso && rep?.date.iso
          ? daysBetweenIsoDates(reg.date.iso, rep.date.iso)
          : null;

      let status: LoanPairSummary['status'] = 'open';
      if (!reg && rep) {
        status = 'unmatched-repayment';
      } else if (reg && rep) {
        status =
          daysBetween !== null && daysBetween < 0
            ? 'chronological-conflict'
            : 'repaid';
      }

      const relevantIds = [reg?.id, rep?.id].filter((id): id is string => Boolean(id));
      const loanIssueIds = issues
        .filter((issue) =>
          issue.filingIds.some((fid) => relevantIds.includes(fid))
        )
        .map((issue) => issue.id);

      summaries.push({
        lender,
        amountInr,
        registered: reg,
        repaid: rep,
        daysBetween,
        status,
        issueIds: loanIssueIds,
      });
    }
  }

  return summaries;
}

function buildDirectorSummaries(
  chronologicalRecords: readonly NormalizedFiling[]
): DirectorSummary[] {
  const directorMap = new Map<string, DirectorSummary>();

  for (const rec of chronologicalRecords) {
    if (rec.status !== 'active') {
      continue;
    }

    if (rec.raw.form === 'Incorporation') {
      for (const rawName of rec.raw.directors) {
        const name = rawName.trim();
        directorMap.set(name, {
          name,
          status: 'active',
          appointedDate: rec.date.iso,
          appointedSource: 'Incorporation',
          resignedDate: null,
          filingIds: [rec.id],
        });
      }
    } else if (rec.raw.form === 'Director joined') {
      const name = rec.raw.name.trim();
      const existing = directorMap.get(name);
      if (existing) {
        existing.status = 'active';
        existing.resignedDate = null;
        existing.filingIds.push(rec.id);
      } else {
        directorMap.set(name, {
          name,
          status: 'active',
          appointedDate: rec.date.iso,
          appointedSource: 'Director joined',
          resignedDate: null,
          filingIds: [rec.id],
        });
      }
    } else if (rec.raw.form === 'Director left') {
      const name = rec.raw.name.trim();
      const existing = directorMap.get(name);
      if (existing) {
        existing.status = 'resigned';
        existing.resignedDate = rec.date.iso;
        existing.filingIds.push(rec.id);
      } else {
        directorMap.set(name, {
          name,
          status: 'resigned',
          appointedDate: null,
          appointedSource: null,
          resignedDate: rec.date.iso,
          filingIds: [rec.id],
        });
      }
    }
  }

  return Array.from(directorMap.values());
}

/**
 * Full non-destructive data processing pipeline:
 *   normalize -> deduplicate -> resolve revisions -> sort -> validate -> summarize.
 *
 * The input FilingsDataset and all nested records/arrays are never mutated.
 */
export function processFilingsDataset(dataset: FilingsDataset): ProcessedDataset {
  // 1. Normalize each raw record without mutating the source array or objects.
  const normalized = dataset.filings.map((record, index) =>
    normalizeFilingRecord(record, index)
  );

  // 2. Identify exact duplicates (prefer ISO-dated copy as canonical).
  const deduplicated = deduplicateFilings(normalized);

  // 3. Resolve revised Accounts statements while preserving superseded originals.
  const resolved = resolveAccountRevisions(deduplicated);

  // 4. Create chronologically sorted view by normalized filing date.
  const chronologicalRecords = sortFilingsChronologically(resolved);

  // 5. Run reusable validation and anomaly detection suite.
  const validation = runDatasetValidation(resolved, chronologicalRecords);

  // 6. Attach issueId back-references onto each affected record.
  const allRecords = resolved.map((rec) => ({
    ...rec,
    issueIds: validation.issues
      .filter((issue) =>
        issue.sourceIndices.length > 0
          ? issue.sourceIndices.includes(rec.sourceIndex)
          : issue.filingIds.includes(rec.id)
      )
      .map((issue) => issue.id),
  }));

  const sortedRecords = sortFilingsChronologically(allRecords);
  const activeRecords = allRecords.filter((r) => r.status === 'active');
  const duplicateRecords = allRecords.filter((r) => r.status === 'duplicate');
  const supersededRecords = allRecords.filter((r) => r.status === 'superseded');
  const invalidRecords = allRecords.filter((r) => r.status === 'invalid');

  const financialStatements = buildFinancialStatements(
    validation.expectedYears,
    allRecords,
    validation.issues
  );
  const loans = buildLoanSummaries(allRecords, validation.issues);
  const directors = buildDirectorSummaries(sortedRecords);

  const issuesBySeverity: Record<IssueSeverity, number> = {
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const issuesByCategory: Partial<Record<IssueCategory, number>> = {};

  for (const issue of validation.issues) {
    issuesBySeverity[issue.severity] += 1;
    issuesByCategory[issue.category] =
      (issuesByCategory[issue.category] ?? 0) + 1;
  }

  const incorporationRecord = activeRecords.find(
    (r) => r.form === 'Incorporation'
  );

  const stats: ProcessingStats = {
    rawRecordCount: dataset.filings.length,
    activeRecordCount: activeRecords.length,
    duplicateRecordCount: duplicateRecords.length,
    supersededRecordCount: supersededRecords.length,
    invalidRecordCount: invalidRecords.length,
    totalFinancialYearsInSpan: validation.expectedYears.length,
    reportedAccountsYears: financialStatements.filter(
      (fy) => fy.status === 'reported'
    ).length,
    missingAccountsYears: validation.missingAccountsYears,
    reportedAnnualReturnYears: financialStatements.filter(
      (fy) => fy.hasAnnualReturn
    ).length,
    missingAnnualReturnYears: validation.missingAnnualReturnYears,
    issueCountTotal: validation.issues.length,
    issuesBySeverity,
    issuesByCategory,
  };

  return {
    company: dataset.company,
    sourceNote: dataset.note,
    incorporationDate: incorporationRecord?.date.iso ?? null,
    rawFilings: dataset.filings,
    allRecords,
    chronologicalRecords: sortedRecords,
    activeRecords,
    duplicateRecords,
    supersededRecords,
    financialStatements,
    loans,
    directors,
    issues: validation.issues,
    stats,
  };
}
