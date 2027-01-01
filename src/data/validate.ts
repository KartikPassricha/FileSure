import type { MonetaryUnit } from '../types/filings';
import type {
  LoanConflictMetadata,
  NormalizedFiling,
  QualityIssue,
  RevisionMetadata,
  UnitAnomalyMetadata,
} from '../types/processing';
import {
  calculatePctChange,
  convertToInr,
  daysBetweenIsoDates,
  deriveIndianFinancialYear,
  extractNumericFilingId,
  formatInr,
  formatInrCompact,
  generateFinancialYearRange,
  getFinancialYearEndDate,
  isMonetaryUnit,
  MONETARY_UNITS,
  parseFinancialYearStart,
} from './normalize';

type UnindexedIssue = Omit<QualityIssue, 'id'>;

const PERIODIC_FORMS = new Set(['Accounts', 'Annual return']);
const SCALE_OUTLIER_RATIO_THRESHOLD = 10;
const CANDIDATE_CORRIDOR_MIN = 0.25;
const CANDIDATE_CORRIDOR_MAX = 4.0;
const LATE_ACCOUNTS_DAYS_AFTER_FY_END = 240;

export function validateRequiredFields(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  for (const rec of records) {
    if (!rec.id) {
      issues.push({
        code: 'MISSING_FILING_ID',
        category: 'missing-field',
        severity: 'high',
        title: `Missing filing ID at source index ${rec.sourceIndex}`,
        description: `Record at index ${rec.sourceIndex} (${rec.form}) has an empty filing ID.`,
        handling: 'Retained record in raw and audit views; flagged for manual review.',
        filingIds: [],
        sourceIndices: [rec.sourceIndex],
        financialYears: rec.financialYear ? [rec.financialYear] : [],
        requiresReview: true,
      });
    }

    if (PERIODIC_FORMS.has(rec.form) && (!rec.financialYear || rec.financialYear.trim() === '')) {
      issues.push({
        code: 'MISSING_FINANCIAL_YEAR',
        category: 'missing-financial-year',
        severity: 'high',
        title: `Missing financial year on ${rec.id} (${rec.form})`,
        description: `${rec.form} filings require an explicit financial_year value, but ${rec.id} has none.`,
        handling: 'Retained record untouched; excluded from FY-grouped series until corrected.',
        filingIds: [rec.id],
        sourceIndices: [rec.sourceIndex],
        financialYears: [],
        requiresReview: true,
      });
    }

    if (rec.raw.form === 'Accounts') {
      if (!isMonetaryUnit(rec.raw.unit)) {
        issues.push({
          code: 'INVALID_MONETARY_UNIT',
          category: 'missing-field',
          severity: 'high',
          title: `Unrecognized unit on ${rec.id}`,
          description: `Accounts filing ${rec.id} specifies unsupported unit "${String(rec.raw.unit)}".`,
          handling: 'Skipped INR conversion; record retained and marked invalid for financial aggregation.',
          filingIds: [rec.id],
          sourceIndices: [rec.sourceIndex],
          financialYears: rec.financialYear ? [rec.financialYear] : [],
          requiresReview: true,
        });
      }
      if (!Number.isFinite(rec.raw.revenue) || !Number.isFinite(rec.raw.profit)) {
        issues.push({
          code: 'INVALID_ACCOUNT_FIGURES',
          category: 'missing-field',
          severity: 'high',
          title: `Missing or invalid financial figures on ${rec.id}`,
          description: `Accounts filing ${rec.id} contains non-numeric revenue or profit values.`,
          handling: 'Excluded from INR financial series while preserving raw payload.',
          filingIds: [rec.id],
          sourceIndices: [rec.sourceIndex],
          financialYears: rec.financialYear ? [rec.financialYear] : [],
          requiresReview: true,
        });
      }
    }
  }

  return issues;
}

export function validateDateFormats(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  for (const rec of records) {
    if (!rec.date.isValid) {
      issues.push({
        code: 'INVALID_FILING_DATE',
        category: 'invalid-date',
        severity: 'high',
        title: `Invalid filing date on ${rec.id}`,
        description: `Record ${rec.id} (${rec.form}) has an invalid date "${rec.date.raw}": ${rec.date.error ?? 'parse failure'}.`,
        handling: 'Retained raw string untouched; placed record at end of chronological sort.',
        filingIds: [rec.id],
        sourceIndices: [rec.sourceIndex],
        financialYears: rec.financialYear ? [rec.financialYear] : [],
        requiresReview: true,
      });
    } else if (rec.date.format !== 'iso') {
      issues.push({
        code: 'NON_ISO_DATE_FORMAT',
        category: 'date-format',
        severity: 'low',
        title: `Non-ISO date format on ${rec.id} (source index ${rec.sourceIndex})`,
        description: `Record ${rec.id} (${rec.form}) uses DD/MM/YYYY format ("${rec.date.raw}") instead of ISO-8601 ("${rec.date.iso}").`,
        handling: `Normalized to ISO-8601 (${rec.date.iso}) in the processed layer while preserving "${rec.date.raw}" on the raw record.`,
        filingIds: [rec.id],
        sourceIndices: [rec.sourceIndex],
        financialYears: rec.financialYear ? [rec.financialYear] : [],
        requiresReview: false,
      });
    }
  }

  return issues;
}

export function validateDuplicates(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  const byId = new Map<string, NormalizedFiling[]>();
  for (const rec of records) {
    const bucket = byId.get(rec.id) ?? [];
    bucket.push(rec);
    byId.set(rec.id, bucket);
  }

  for (const [id, group] of byId.entries()) {
    if (group.length < 2) {
      continue;
    }

    const fingerprints = new Set(group.map((r) => r.contentFingerprint));
    const sourceIndices = group.map((r) => r.sourceIndex).sort((a, b) => a - b);
    const fySet = Array.from(
      new Set(group.map((r) => r.financialYear).filter((fy): fy is string => fy !== null))
    );

    if (fingerprints.size === 1) {
      const canonical = group.find((r) => r.status !== 'duplicate') ?? group[0];
      const dupes = group.filter((r) => r.sourceIndex !== canonical.sourceIndex);
      const rawDates = group.map((r) => r.date.raw).join(' vs ');
      issues.push({
        code: 'DUPLICATE_FILING_ID',
        category: 'duplicate-filing',
        severity: 'medium',
        title: `Duplicate filing record for ${id} (${group.length} copies)`,
        description: `Filing ID ${id} (${canonical.form}${fySet.length ? `, FY ${fySet[0]}` : ''}) appears ${group.length} times at source indices ${sourceIndices.join(' and ')} with identical normalized payload (raw dates: ${rawDates}).`,
        handling: `Retained ISO-dated record at index ${canonical.sourceIndex} as canonical; marked index ${dupes.map((d) => d.sourceIndex).join(', ')} as duplicate and excluded it from active aggregations while preserving it in audit records.`,
        filingIds: [id],
        sourceIndices,
        financialYears: fySet,
        requiresReview: false,
      });
    } else {
      issues.push({
        code: 'CONFLICTING_DUPLICATE_ID',
        category: 'duplicate-filing',
        severity: 'high',
        title: `Conflicting records share filing ID ${id}`,
        description: `Filing ID ${id} appears ${group.length} times at source indices ${sourceIndices.join(', ')} with different normalized payloads.`,
        handling: 'Kept all conflicting records active; manual reconciliation required.',
        filingIds: [id],
        sourceIndices,
        financialYears: fySet,
        requiresReview: true,
      });
    }
  }

  return issues;
}

export function validateRevisions(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  const activeRevised = records.filter(
    (r) =>
      r.form === 'Accounts' &&
      r.status === 'active' &&
      r.supersedes.length > 0 &&
      r.accountMetrics !== null
  );

  for (const winner of activeRevised) {
    const winnerMetrics = winner.accountMetrics!;
    const superseded = records.filter(
      (r) => r.supersededBy === winner.id && r.financialYear === winner.financialYear
    );

    for (const orig of superseded) {
      if (!orig.accountMetrics || !winner.financialYear) {
        continue;
      }
      const origMetrics = orig.accountMetrics;
      const revDelta = winnerMetrics.revenueInr - origMetrics.revenueInr;
      const profitDelta = winnerMetrics.profitInr - origMetrics.profitInr;
      const revDeltaPct = calculatePctChange(
        origMetrics.revenueInr,
        winnerMetrics.revenueInr
      );
      const profitDeltaPct = calculatePctChange(
        origMetrics.profitInr,
        winnerMetrics.profitInr
      );

      const metadata: RevisionMetadata = {
        financialYear: winner.financialYear,
        originalFilingId: orig.id,
        revisedFilingId: winner.id,
        originalRevenueInr: origMetrics.revenueInr,
        revisedRevenueInr: winnerMetrics.revenueInr,
        revenueDeltaInr: revDelta,
        revenueDeltaPct: revDeltaPct,
        originalProfitInr: origMetrics.profitInr,
        revisedProfitInr: winnerMetrics.profitInr,
        profitDeltaInr: profitDelta,
        profitDeltaPct: profitDeltaPct,
      };

      const revSign = revDelta >= 0 ? '+' : '';
      const profSign = profitDelta >= 0 ? '+' : '';

      issues.push({
        code: 'REVISED_ACCOUNTS_STATEMENT',
        category: 'revised-statement',
        severity: 'info',
        title: `Revised Accounts superseded original for FY ${winner.financialYear}`,
        description: `Filing ${winner.id} (filed ${winner.date.iso}${winnerMetrics.revisionNote ? `, note: "${winnerMetrics.revisionNote}"` : ''}) supersedes ${orig.id} (filed ${orig.date.iso}). Revenue moved ${revSign}${formatInr(revDelta)} (${revDeltaPct !== null ? `${revSign}${revDeltaPct}%` : 'n/a'}); profit moved ${profSign}${formatInr(profitDelta)} (${profitDeltaPct !== null ? `${profSign}${profitDeltaPct}%` : 'n/a'}).`,
        handling: `Used ${winner.id} in active financial statements and marked ${orig.id} as superseded while keeping the original record accessible.`,
        filingIds: [orig.id, winner.id],
        sourceIndices: [orig.sourceIndex, winner.sourceIndex],
        financialYears: [winner.financialYear],
        requiresReview: false,
        metadata,
      });
    }
  }

  return issues;
}

export function validateUnitConsistency(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const activeAccounts = records
    .filter(
      (r) =>
        r.form === 'Accounts' &&
        r.status === 'active' &&
        r.financialYear !== null &&
        r.accountMetrics !== null
    )
    .sort((a, b) => (a.financialYear ?? '').localeCompare(b.financialYear ?? ''));

  const unitsUsed = Array.from(
    new Set(activeAccounts.map((r) => r.accountMetrics!.sourceUnit))
  );

  if (unitsUsed.length <= 1) {
    return [];
  }

  const sequence = activeAccounts
    .map((r) => `${r.financialYear}: ${r.accountMetrics!.sourceUnit}`)
    .join(', ');

  return [
    {
      code: 'MIXED_MONETARY_UNITS',
      category: 'unit-inconsistency',
      severity: 'medium',
      title: `Mixed reporting units across Accounts filings (${unitsUsed.join(', ')})`,
      description: `Accounts filings switch between ${unitsUsed.length} reporting units across financial years (${sequence}). Comparing raw figures directly would produce severe distortions.`,
      handling: 'Converted every monetary figure into INR using explicit unit multipliers (rupees × 1, lakhs × 100,000, crores × 10,000,000) while preserving original units and values.',
      filingIds: activeAccounts.map((r) => r.id),
      sourceIndices: activeAccounts.map((r) => r.sourceIndex),
      financialYears: activeAccounts.map((r) => r.financialYear!),
      requiresReview: false,
      metadata: {
        unitsUsed,
        byYear: activeAccounts.map((r) => ({
          id: r.id,
          financialYear: r.financialYear,
          unit: r.accountMetrics!.sourceUnit,
        })),
      },
    },
  ];
}

function isWithinCorridor(candidate: number, reference: number): boolean {
  if (reference <= 0 || candidate <= 0) {
    return false;
  }
  const ratio = candidate / reference;
  return ratio >= CANDIDATE_CORRIDOR_MIN && ratio <= CANDIDATE_CORRIDOR_MAX;
}

/**
 * Detects orders-of-magnitude scale drops/spikes in Accounts revenue that align
 * closely with neighboring years when re-interpreted under a different Indian unit.
 * Never overwrites literal INR figures.
 */
export function validateScaleAnomalies(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  const activeAccounts = records
    .filter(
      (r) =>
        r.form === 'Accounts' &&
        r.status === 'active' &&
        r.financialYear !== null &&
        r.accountMetrics !== null
    )
    .sort((a, b) => (a.financialYear ?? '').localeCompare(b.financialYear ?? ''));

  for (let i = 0; i < activeAccounts.length; i += 1) {
    const curr = activeAccounts[i];
    const currMetrics = curr.accountMetrics!;
    const prev = i > 0 ? activeAccounts[i - 1] : null;
    const next = i < activeAccounts.length - 1 ? activeAccounts[i + 1] : null;

    const prevRev = prev?.accountMetrics?.revenueInr ?? null;
    const nextRev = next?.accountMetrics?.revenueInr ?? null;

    const prevRatio =
      prevRev !== null && prevRev > 0 ? currMetrics.revenueInr / prevRev : null;
    const nextRatio =
      nextRev !== null && nextRev > 0 ? nextRev / currMetrics.revenueInr : null;

    const isOutlierVsPrev =
      prevRatio !== null &&
      (prevRatio < 1 / SCALE_OUTLIER_RATIO_THRESHOLD ||
        prevRatio > SCALE_OUTLIER_RATIO_THRESHOLD);
    const isOutlierVsNext =
      nextRatio !== null &&
      (nextRatio < 1 / SCALE_OUTLIER_RATIO_THRESHOLD ||
        nextRatio > SCALE_OUTLIER_RATIO_THRESHOLD);

    // Require anomaly against all available adjacent neighbors so genuine
    // sustained growth/contraction steps are not falsely flagged.
    const availableNeighbors = (prevRev !== null ? 1 : 0) + (nextRev !== null ? 1 : 0);
    const outlierMatches = (isOutlierVsPrev ? 1 : 0) + (isOutlierVsNext ? 1 : 0);
    if (availableNeighbors === 0 || outlierMatches < availableNeighbors) {
      continue;
    }

    let matchedUnit: MonetaryUnit | null = null;
    for (const candidateUnit of MONETARY_UNITS) {
      if (candidateUnit === currMetrics.sourceUnit) {
        continue;
      }
      const candidateRev = convertToInr(currMetrics.rawRevenue, candidateUnit);
      const fitsPrev = prevRev === null || isWithinCorridor(candidateRev, prevRev);
      const fitsNext = nextRev === null || isWithinCorridor(candidateRev, nextRev);
      if (fitsPrev && fitsNext) {
        matchedUnit = candidateUnit;
        break;
      }
    }

    if (!matchedUnit) {
      continue;
    }

    const hypothesizedRevenueInr = convertToInr(
      currMetrics.rawRevenue,
      matchedUnit
    );
    const hypothesizedProfitInr = convertToInr(
      currMetrics.rawProfit,
      matchedUnit
    );

    const metadata: UnitAnomalyMetadata = {
      reportedUnit: currMetrics.sourceUnit,
      suspectedUnit: matchedUnit,
      literalRevenueInr: currMetrics.revenueInr,
      literalProfitInr: currMetrics.profitInr,
      hypothesizedRevenueInr,
      hypothesizedProfitInr,
      previousFinancialYear: prev?.financialYear ?? null,
      previousRevenueInr: prevRev,
      nextFinancialYear: next?.financialYear ?? null,
      nextRevenueInr: nextRev,
      literalYoYFromPrevPct: calculatePctChange(prevRev, currMetrics.revenueInr),
      hypothesizedYoYFromPrevPct: calculatePctChange(prevRev, hypothesizedRevenueInr),
      literalYoYToNextPct: calculatePctChange(currMetrics.revenueInr, nextRev),
      hypothesizedYoYToNextPct: calculatePctChange(hypothesizedRevenueInr, nextRev),
    };

    issues.push({
      code: 'SUSPECTED_UNIT_MISLABEL',
      category: 'suspected-unit-error',
      severity: 'high',
      title: `Suspected unit mislabeling on ${curr.id} (FY ${curr.financialYear})`,
      description: `FY ${curr.financialYear} reports ${currMetrics.rawRevenue} revenue and ${currMetrics.rawProfit} profit tagged as "${currMetrics.sourceUnit}" (${formatInrCompact(currMetrics.revenueInr)} revenue), sitting between ${prev ? `${prev.financialYear}: ${formatInrCompact(prevRev!)}` : 'start'} and ${next ? `${next.financialYear}: ${formatInrCompact(nextRev!)}` : 'end'}. Re-interpreting the values as "${matchedUnit}" yields ${formatInrCompact(hypothesizedRevenueInr)} revenue and ${formatInrCompact(hypothesizedProfitInr)} profit (${metadata.hypothesizedYoYFromPrevPct !== null ? `+${metadata.hypothesizedYoYFromPrevPct}% vs ${prev?.financialYear}` : ''}).`,
      handling: `Preserved literal converted INR (${formatInr(currMetrics.revenueInr)} revenue, ${formatInr(currMetrics.profitInr)} profit) without silently changing the unit; flagged with suspected "${matchedUnit}" hypothesis for review.`,
      filingIds: [curr.id],
      sourceIndices: [curr.sourceIndex],
      financialYears: [curr.financialYear!],
      requiresReview: true,
      metadata,
    });
  }

  return issues;
}

export function validateFinancialYearContinuity(
  records: readonly NormalizedFiling[]
): {
  issues: UnindexedIssue[];
  expectedYears: string[];
  missingAccountsYears: string[];
  missingAnnualReturnYears: string[];
} {
  const incorporation = records.find(
    (r) => r.form === 'Incorporation' && r.date.isValid
  );
  const explicitYears = records
    .map((r) => r.financialYear)
    .filter((fy): fy is string => fy !== null && parseFinancialYearStart(fy) !== null)
    .sort();

  const startFy =
    (incorporation ? deriveIndianFinancialYear(incorporation.date.iso) : null) ??
    explicitYears[0] ??
    null;
  const endFy = explicitYears.length > 0 ? explicitYears[explicitYears.length - 1] : null;

  if (!startFy || !endFy) {
    return {
      issues: [],
      expectedYears: [],
      missingAccountsYears: [],
      missingAnnualReturnYears: [],
    };
  }

  const expectedYears = generateFinancialYearRange(startFy, endFy);
  const accountYears = new Set(
    records
      .filter((r) => r.form === 'Accounts' && r.status === 'active' && r.financialYear !== null)
      .map((r) => r.financialYear!)
  );
  const annualReturnYears = new Set(
    records
      .filter(
        (r) => r.form === 'Annual return' && r.status === 'active' && r.financialYear !== null
      )
      .map((r) => r.financialYear!)
  );

  const missingAccountsYears = expectedYears.filter((fy) => !accountYears.has(fy));
  const missingAnnualReturnYears = expectedYears.filter(
    (fy) => !annualReturnYears.has(fy)
  );

  const issues: UnindexedIssue[] = [];

  if (missingAccountsYears.length > 0) {
    issues.push({
      code: 'MISSING_ACCOUNTS_FILINGS',
      category: 'missing-financial-year',
      severity: 'medium',
      title: `Missing Accounts filings for ${missingAccountsYears.length} financial year${missingAccountsYears.length === 1 ? '' : 's'}`,
      description: `No Accounts statement exists for ${missingAccountsYears.join(', ')} within the ${startFy} to ${endFy} reporting span.`,
      handling: 'Inserted explicit missing-year placeholders in financialStatements rather than interpolating or skipping silently.',
      filingIds: [],
      sourceIndices: [],
      financialYears: missingAccountsYears,
      requiresReview: true,
    });
  }

  if (missingAnnualReturnYears.length > 0) {
    issues.push({
      code: 'MISSING_ANNUAL_RETURNS',
      category: 'missing-financial-year',
      severity: 'low',
      title: `Missing Annual Return filings for ${missingAnnualReturnYears.length} financial years`,
      description: `No Annual return filing exists for ${missingAnnualReturnYears.join(', ')} within the ${startFy} to ${endFy} reporting span, leaving shareholder counts unavailable for those years.`,
      handling: 'Left shareholder counts as null for missing years without carrying values forward automatically.',
      filingIds: [],
      sourceIndices: [],
      financialYears: missingAnnualReturnYears,
      requiresReview: true,
    });
  }

  return {
    issues,
    expectedYears,
    missingAccountsYears,
    missingAnnualReturnYears,
  };
}

export function validateLoanLifecycle(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];
  const active = records.filter((r) => r.status === 'active');

  const keyFor = (lender: string, amount: number) =>
    `${lender.trim().toLowerCase()}::${amount}`;

  const registrations = new Map<string, NormalizedFiling[]>();
  const repayments = new Map<string, NormalizedFiling[]>();

  for (const rec of active) {
    if (rec.raw.form === 'Loan registered') {
      const key = keyFor(rec.raw.lender, rec.raw.amount_inr);
      const list = registrations.get(key) ?? [];
      list.push(rec);
      registrations.set(key, list);
    } else if (rec.raw.form === 'Loan repaid') {
      const key = keyFor(rec.raw.lender, rec.raw.amount_inr);
      const list = repayments.get(key) ?? [];
      list.push(rec);
      repayments.set(key, list);
    }
  }

  const allKeys = new Set([...registrations.keys(), ...repayments.keys()]);

  for (const key of allKeys) {
    const regs = [...(registrations.get(key) ?? [])].sort((a, b) =>
      (a.date.iso ?? '').localeCompare(b.date.iso ?? '')
    );
    const reps = [...(repayments.get(key) ?? [])].sort((a, b) =>
      (a.date.iso ?? '').localeCompare(b.date.iso ?? '')
    );

    const pairCount = Math.max(regs.length, reps.length);
    for (let i = 0; i < pairCount; i += 1) {
      const reg = regs[i] ?? null;
      const rep = reps[i] ?? null;

      if (reg && rep && reg.raw.form === 'Loan registered' && reg.date.iso && rep.date.iso) {
        const diff = daysBetweenIsoDates(reg.date.iso, rep.date.iso);
        if (diff !== null && diff < 0) {
          const metadata: LoanConflictMetadata = {
            lender: reg.raw.lender,
            amountInr: reg.raw.amount_inr,
            registeredFilingId: reg.id,
            registeredDate: reg.date.iso,
            repaidFilingId: rep.id,
            repaidDate: rep.date.iso,
            daysDifference: diff,
          };

          issues.push({
            code: 'LOAN_REPAID_BEFORE_REGISTRATION',
            category: 'chronological-anomaly',
            severity: 'high',
            title: `Loan repayment dated before registration (${reg.id} / ${rep.id})`,
            description: `Repayment ${rep.id} (${formatInr(rep.raw.form === 'Loan repaid' ? rep.raw.amount_inr : 0)}, ${reg.raw.lender}) is dated ${rep.date.iso}, which is ${Math.abs(diff)} days before loan registration ${reg.id} (${reg.date.iso}), despite ${rep.id} carrying a later filing ID.`,
            handling: 'Retained both records with original dates untouched; flagged as a chronological conflict for explicit explanation.',
            filingIds: [reg.id, rep.id],
            sourceIndices: [reg.sourceIndex, rep.sourceIndex],
            financialYears: [],
            requiresReview: true,
            metadata,
          });
        }
      } else if (!reg && rep && rep.raw.form === 'Loan repaid') {
        const metadata: LoanConflictMetadata = {
          lender: rep.raw.lender,
          amountInr: rep.raw.amount_inr,
          registeredFilingId: null,
          registeredDate: null,
          repaidFilingId: rep.id,
          repaidDate: rep.date.iso,
          daysDifference: null,
        };
        issues.push({
          code: 'UNMATCHED_LOAN_REPAYMENT',
          category: 'chronological-anomaly',
          severity: 'high',
          title: `Loan repayment has no matching registration (${rep.id})`,
          description: `Repayment ${rep.id} (${formatInr(rep.raw.amount_inr)}, ${rep.raw.lender}) has no matching Loan registered filing.`,
          handling: 'Preserved repayment record untouched and flagged for manual reconciliation.',
          filingIds: [rep.id],
          sourceIndices: [rep.sourceIndex],
          financialYears: [],
          requiresReview: true,
          metadata,
        });
      }
    }
  }

  return issues;
}

export function validateDirectorTenure(
  chronologicalRecords: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];
  const activeDirectors = new Set<string>();

  for (const rec of chronologicalRecords) {
    if (rec.status !== 'active') {
      continue;
    }

    if (rec.raw.form === 'Incorporation') {
      for (const name of rec.raw.directors) {
        activeDirectors.add(name.trim());
      }
    } else if (rec.raw.form === 'Director left') {
      const name = rec.raw.name.trim();
      if (!activeDirectors.has(name)) {
        issues.push({
          code: 'DIRECTOR_EXIT_WITHOUT_APPOINTMENT',
          category: 'governance-anomaly',
          severity: 'medium',
          title: `Director exit recorded without active appointment (${rec.id})`,
          description: `${name} is recorded as leaving on ${rec.date.iso ?? rec.date.raw}, but no prior incorporation or appointment event marks them as active.`,
          handling: 'Retained event untouched; flagged governance sequence for review.',
          filingIds: [rec.id],
          sourceIndices: [rec.sourceIndex],
          financialYears: [],
          requiresReview: true,
        });
      }
      activeDirectors.delete(name);
    } else if (rec.raw.form === 'Director joined') {
      const name = rec.raw.name.trim();
      if (activeDirectors.has(name)) {
        issues.push({
          code: 'DUPLICATE_DIRECTOR_APPOINTMENT',
          category: 'governance-anomaly',
          severity: 'low',
          title: `Duplicate appointment for active director (${rec.id})`,
          description: `${name} is recorded as joining on ${rec.date.iso ?? rec.date.raw} while already listed as an active director.`,
          handling: 'Retained event untouched; flagged governance record for review.',
          filingIds: [rec.id],
          sourceIndices: [rec.sourceIndex],
          financialYears: [],
          requiresReview: true,
        });
      }
      activeDirectors.add(name);
    }
  }

  return issues;
}

export function validateOrderingConsistency(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  for (let i = 1; i < records.length; i += 1) {
    const prev = records[i - 1];
    const curr = records[i];
    if (!prev.date.iso || !curr.date.iso) {
      continue;
    }

    if (curr.date.iso < prev.date.iso) {
      issues.push({
        code: 'ARRAY_ORDER_INVERSION',
        category: 'ordering-inversion',
        severity: 'info',
        title: `Source array out of chronological order at ${curr.id}`,
        description: `Record ${curr.id} (${curr.form}, filed ${curr.date.iso}) appears at index ${curr.sourceIndex} immediately after ${prev.id} (${prev.form}, filed ${prev.date.iso}).`,
        handling: 'Preserved original order in allRecords; exposed date-sorted view in chronologicalRecords.',
        filingIds: [prev.id, curr.id],
        sourceIndices: [prev.sourceIndex, curr.sourceIndex],
        financialYears: [],
        requiresReview: false,
      });
    }
  }

  // Also check numeric ID sequence vs filing date across active records (excluding
  // revised statements whose later filing dates are expected).
  const byNumericId = records
    .filter((r) => r.status === 'active' && r.date.iso !== null && extractNumericFilingId(r.id) !== null)
    .sort((a, b) => extractNumericFilingId(a.id)! - extractNumericFilingId(b.id)!);

  let maxDateSoFar = '';
  let maxDateRecord: NormalizedFiling | null = null;
  for (const rec of byNumericId) {
    const iso = rec.date.iso!;
    if (maxDateRecord && iso < maxDateSoFar) {
      // Avoid duplicating if the exact same pair is already the Loan conflict?
      // Still valuable as distinct ordering metadata (severity: info).
      issues.push({
        code: 'ID_SEQUENCE_DATE_INVERSION',
        category: 'ordering-inversion',
        severity: 'info',
        title: `Filing ID sequence precedes date on ${rec.id}`,
        description: `Higher filing ID ${rec.id} (${rec.form}, filed ${iso}) is dated earlier than lower filing ID ${maxDateRecord.id} (${maxDateRecord.form}, filed ${maxDateSoFar}).`,
        handling: 'Sorted chronologicalRecords by normalized filing date rather than filing ID.',
        filingIds: [maxDateRecord.id, rec.id],
        sourceIndices: [maxDateRecord.sourceIndex, rec.sourceIndex],
        financialYears: [],
        requiresReview: false,
      });
    } else if (iso > maxDateSoFar) {
      maxDateSoFar = iso;
      maxDateRecord = rec;
    }
  }

  return issues;
}

export function validateFilingTimeliness(
  records: readonly NormalizedFiling[]
): UnindexedIssue[] {
  const issues: UnindexedIssue[] = [];

  for (const rec of records) {
    if (
      rec.form !== 'Accounts' ||
      rec.status !== 'active' ||
      rec.financialYear === null ||
      !rec.date.iso ||
      rec.accountMetrics?.isRevised
    ) {
      continue;
    }

    const fyEnd = getFinancialYearEndDate(rec.financialYear);
    if (!fyEnd) {
      continue;
    }

    const lagDays = daysBetweenIsoDates(fyEnd, rec.date.iso);
    if (lagDays !== null && lagDays > LATE_ACCOUNTS_DAYS_AFTER_FY_END) {
      issues.push({
        code: 'DELAYED_ACCOUNTS_FILING',
        category: 'filing-timeliness',
        severity: 'info',
        title: `Later-than-typical Accounts filing for FY ${rec.financialYear} (${rec.id})`,
        description: `Accounts filing ${rec.id} for FY ${rec.financialYear} (ended ${fyEnd}) was filed on ${rec.date.iso} (${lagDays} days after year-end), compared to typical late-October filings (~210–214 days).`,
        handling: 'Kept filing in normal FY sequence; noted filing lag for timeline context.',
        filingIds: [rec.id],
        sourceIndices: [rec.sourceIndex],
        financialYears: [rec.financialYear],
        requiresReview: false,
        metadata: {
          fyEndDate: fyEnd,
          filedDate: rec.date.iso,
          daysAfterFyEnd: lagDays,
        },
      });
    }
  }

  return issues;
}

export function runDatasetValidation(
  allRecords: readonly NormalizedFiling[],
  chronologicalRecords: readonly NormalizedFiling[]
): {
  issues: QualityIssue[];
  expectedYears: string[];
  missingAccountsYears: string[];
  missingAnnualReturnYears: string[];
} {
  const continuity = validateFinancialYearContinuity(allRecords);

  const rawIssues: UnindexedIssue[] = [
    ...validateRequiredFields(allRecords),
    ...validateDateFormats(allRecords),
    ...validateDuplicates(allRecords),
    ...validateRevisions(allRecords),
    ...validateUnitConsistency(allRecords),
    ...validateScaleAnomalies(allRecords),
    ...continuity.issues,
    ...validateLoanLifecycle(allRecords),
    ...validateDirectorTenure(chronologicalRecords),
    ...validateOrderingConsistency(allRecords),
    ...validateFilingTimeliness(allRecords),
  ];

  const severityOrder: Record<QualityIssue['severity'], number> = {
    high: 0,
    medium: 1,
    low: 2,
    info: 3,
  };

  const sorted = [...rawIssues].sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  const issues: QualityIssue[] = sorted.map((issue, idx) => ({
    ...issue,
    id: `DQ-${String(idx + 1).padStart(3, '0')}`,
  }));

  return {
    issues,
    expectedYears: continuity.expectedYears,
    missingAccountsYears: continuity.missingAccountsYears,
    missingAnnualReturnYears: continuity.missingAnnualReturnYears,
  };
}
