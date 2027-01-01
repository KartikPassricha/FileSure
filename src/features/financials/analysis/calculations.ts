import {
  calculatePctChange,
  formatInr,
  formatInrCompact,
  parseFinancialYearStart,
  roundCurrency,
} from '../../../data/normalize';
import type {
  FinancialYearStatement,
  ProcessedDataset,
} from '../../../types/processing';
import type {
  FinancialAnalysisResult,
  FinancialAnalysisSummary,
  FinancialPerformanceEvent,
  FinancialYearMetrics,
  PerformanceStatus,
  PriorSpanComparison,
  ProfitChangeKind,
  RevisionImpact,
  UnitSensitivityRow,
  YearValueHighlight,
} from './types';
import { generateBusinessInsights } from './insights';

function classifyPerformanceStatus(
  status: FinancialYearStatement['status'],
  profitInr: number | null
): PerformanceStatus {
  if (status === 'missing' || profitInr === null) {
    return 'missing';
  }
  if (profitInr > 0) return 'profit';
  if (profitInr < 0) return 'loss';
  return 'breakeven';
}

function classifyProfitTransition(
  prevProfit: number | null,
  currProfit: number | null
): ProfitChangeKind {
  if (prevProfit === null || currProfit === null) {
    return 'not-comparable';
  }
  if (prevProfit > 0 && currProfit > 0) return 'profit-to-profit';
  if (prevProfit < 0 && currProfit > 0) return 'loss-to-profit';
  if (prevProfit > 0 && currProfit < 0) return 'profit-to-loss';
  if (prevProfit < 0 && currProfit < 0) return 'loss-to-loss';
  return 'breakeven-transition';
}

function calculateProfitMarginPct(
  revenueInr: number | null,
  profitInr: number | null
): number | null {
  if (revenueInr === null || profitInr === null || revenueInr <= 0) {
    return null;
  }
  return roundCurrency((profitInr / revenueInr) * 100);
}

function calculateMarginDeltaPp(
  prevMargin: number | null,
  currMargin: number | null
): number | null {
  if (prevMargin === null || currMargin === null) {
    return null;
  }
  return roundCurrency(currMargin - prevMargin);
}

function buildRevisionImpact(stmt: FinancialYearStatement): RevisionImpact | null {
  const active = stmt.activeFiling;
  const orig = stmt.supersededFilings[0];
  if (!active?.accountMetrics || !orig?.accountMetrics) {
    return null;
  }

  const origM = orig.accountMetrics;
  const revM = active.accountMetrics;
  const origMargin = calculateProfitMarginPct(origM.revenueInr, origM.profitInr);
  const revMargin = calculateProfitMarginPct(revM.revenueInr, revM.profitInr);

  return {
    originalFilingId: orig.id,
    revisedFilingId: active.id,
    originalRevenueInr: origM.revenueInr,
    revisedRevenueInr: revM.revenueInr,
    revenueDeltaInr: roundCurrency(revM.revenueInr - origM.revenueInr),
    revenueDeltaPct: calculatePctChange(origM.revenueInr, revM.revenueInr),
    originalProfitInr: origM.profitInr,
    revisedProfitInr: revM.profitInr,
    profitDeltaInr: roundCurrency(revM.profitInr - origM.profitInr),
    profitDeltaPct: calculatePctChange(origM.profitInr, revM.profitInr),
    originalMarginPct: origMargin,
    revisedMarginPct: revMargin,
    marginDeltaPp: calculateMarginDeltaPp(origMargin, revMargin),
  };
}

function yearsBetweenFy(startFy: string, endFy: string): number | null {
  const start = parseFinancialYearStart(startFy);
  const end = parseFinancialYearStart(endFy);
  if (start === null || end === null) {
    return null;
  }
  return end - start;
}

/**
 * Computes normalized per-year financial metrics using literal INR values.
 * Never calculates 1-year YoY growth across missing financial years and never
 * computes misleading % profit growth across negative/zero bases.
 */
export function computeYearlyMetrics(
  statements: readonly FinancialYearStatement[]
): FinancialYearMetrics[] {
  const metrics: FinancialYearMetrics[] = [];
  let lastReported: FinancialYearMetrics | null = null;

  for (let i = 0; i < statements.length; i += 1) {
    const stmt = statements[i];
    const prevStmt = i > 0 ? statements[i - 1] : null;
    const prevMetrics = i > 0 ? metrics[i - 1] : null;

    const status = classifyPerformanceStatus(stmt.status, stmt.profitInr);
    const marginPct = calculateProfitMarginPct(stmt.revenueInr, stmt.profitInr);
    const revisionImpact = buildRevisionImpact(stmt);

    let yoyStatus: FinancialYearMetrics['yoyStatus'] = 'first-year';
    let priorFinancialYear: string | null = null;
    let yoyDistortedByDataQuality = false;
    let revenueDeltaInr: number | null = null;
    let revenueYoYPct: number | null = null;
    let profitDeltaInr: number | null = null;
    let profitYoYPct: number | null = null;
    let profitChangeKind: ProfitChangeKind = 'not-comparable';
    let marginDeltaPp: number | null = null;
    let spanComparison: PriorSpanComparison | null = null;

    if (stmt.status === 'missing') {
      yoyStatus = 'missing-current-year';
      priorFinancialYear = prevStmt?.financialYear ?? null;
    } else if (!prevStmt || !prevMetrics) {
      yoyStatus = 'first-year';
    } else if (prevStmt.status === 'missing') {
      yoyStatus = 'missing-prior-year';
      priorFinancialYear = prevStmt.financialYear;

      if (lastReported) {
        const elapsed = yearsBetweenFy(
          lastReported.financialYear,
          stmt.financialYear
        );
        if (elapsed !== null && elapsed > 0) {
          spanComparison = {
            priorFinancialYear: lastReported.financialYear,
            yearsElapsed: elapsed,
            revenueDeltaInr:
              stmt.revenueInr !== null && lastReported.revenueInr !== null
                ? roundCurrency(stmt.revenueInr - lastReported.revenueInr)
                : 0,
            revenueChangePct: calculatePctChange(
              lastReported.revenueInr,
              stmt.revenueInr
            ),
            profitDeltaInr:
              stmt.profitInr !== null && lastReported.profitInr !== null
                ? roundCurrency(stmt.profitInr - lastReported.profitInr)
                : 0,
            profitChangeKind: classifyProfitTransition(
              lastReported.profitInr,
              stmt.profitInr
            ),
            marginDeltaPp: calculateMarginDeltaPp(
              lastReported.profitMarginPct,
              marginPct
            ),
          };
        }
      }
    } else {
      yoyStatus = 'consecutive';
      priorFinancialYear = prevStmt.financialYear;
      yoyDistortedByDataQuality =
        stmt.hasUnitAnomaly || prevStmt.hasUnitAnomaly;

      if (stmt.revenueInr !== null && prevStmt.revenueInr !== null) {
        revenueDeltaInr = roundCurrency(stmt.revenueInr - prevStmt.revenueInr);
        revenueYoYPct = calculatePctChange(prevStmt.revenueInr, stmt.revenueInr);
      }

      if (stmt.profitInr !== null && prevStmt.profitInr !== null) {
        profitDeltaInr = roundCurrency(stmt.profitInr - prevStmt.profitInr);
        profitChangeKind = classifyProfitTransition(
          prevStmt.profitInr,
          stmt.profitInr
        );
        // Only compute percentage profit change when both years are strictly positive.
        if (profitChangeKind === 'profit-to-profit') {
          profitYoYPct = calculatePctChange(prevStmt.profitInr, stmt.profitInr);
        }
      }

      // Margin is unit-invariant (profit / revenue), so margin deltas remain
      // arithmetically valid even when a suspected unit mislabel scales both figures equally.
      marginDeltaPp = calculateMarginDeltaPp(
        prevMetrics.profitMarginPct,
        marginPct
      );
    }

    const row: FinancialYearMetrics = {
      financialYear: stmt.financialYear,
      status,
      filingId: stmt.activeFiling?.id ?? null,
      filedDate: stmt.activeFiling?.date.iso ?? null,
      sourceUnit: stmt.sourceUnit,
      revenueInr: stmt.revenueInr,
      profitInr: stmt.profitInr,
      profitMarginPct: marginPct,
      profitPer100Revenue: marginPct,
      yoyStatus,
      priorFinancialYear,
      yoyDistortedByDataQuality,
      revenueDeltaInr,
      revenueYoYPct,
      profitDeltaInr,
      profitYoYPct,
      profitChangeKind,
      marginDeltaPp,
      spanComparison,
      hasRevision: stmt.hasRevision,
      revisionImpact,
      hasUnitAnomaly: stmt.hasUnitAnomaly,
      suspectedUnit: stmt.suspectedUnit,
      hypothesizedRevenueInr: stmt.hypothesizedRevenueInr,
      hypothesizedProfitInr: stmt.hypothesizedProfitInr,
      issueIds: [...stmt.issueIds],
    };

    metrics.push(row);
    if (status !== 'missing') {
      lastReported = row;
    }
  }

  return metrics;
}

/**
 * Produces an explicitly separated side-by-side sensitivity comparison for years
 * affected by a suspected unit mislabeling flag (and their immediate next year).
 * Never overwrites literal INR figures in yearlyMetrics.
 */
export function computeUnitSensitivity(
  yearlyMetrics: readonly FinancialYearMetrics[]
): UnitSensitivityRow[] {
  const rows: UnitSensitivityRow[] = [];

  for (let i = 0; i < yearlyMetrics.length; i += 1) {
    const curr = yearlyMetrics[i];
    const prev = i > 0 ? yearlyMetrics[i - 1] : null;
    if (curr.status === 'missing' || !curr.filingId) {
      continue;
    }

    const affectedBySelf =
      curr.hasUnitAnomaly &&
      curr.hypothesizedRevenueInr !== null &&
      curr.hypothesizedProfitInr !== null;
    const affectedByPrev =
      Boolean(prev?.hasUnitAnomaly) &&
      prev?.hypothesizedRevenueInr !== null &&
      prev?.hypothesizedProfitInr !== null;

    if (!affectedBySelf && !affectedByPrev) {
      continue;
    }

    const effectiveCurrRev = affectedBySelf
      ? curr.hypothesizedRevenueInr!
      : curr.revenueInr!;
    const effectiveCurrProfit = affectedBySelf
      ? curr.hypothesizedProfitInr!
      : curr.profitInr!;

    const effectivePrevRev =
      prev && prev.status !== 'missing'
        ? affectedByPrev
          ? prev.hypothesizedRevenueInr!
          : prev.revenueInr
        : null;
    const effectivePrevProfit =
      prev && prev.status !== 'missing'
        ? affectedByPrev
          ? prev.hypothesizedProfitInr!
          : prev.profitInr
        : null;

    const hypProfitKind = classifyProfitTransition(
      effectivePrevProfit,
      effectiveCurrProfit
    );

    rows.push({
      financialYear: curr.financialYear,
      filingId: curr.filingId,
      basisNote: affectedBySelf
        ? `Assumes ${curr.filingId} unit "${curr.suspectedUnit}" instead of reported "${curr.sourceUnit}" (unverified).`
        : `Uses literal ${curr.filingId} figures compared against hypothesized "${prev?.suspectedUnit}" prior year (${prev?.financialYear}).`,
      isHypothesizedYear: affectedBySelf,
      revenueInr: effectiveCurrRev,
      profitInr: effectiveCurrProfit,
      profitMarginPct: calculateProfitMarginPct(
        effectiveCurrRev,
        effectiveCurrProfit
      ),
      literalRevenueYoYPct: curr.revenueYoYPct,
      hypothesizedRevenueYoYPct: calculatePctChange(
        effectivePrevRev,
        effectiveCurrRev
      ),
      literalProfitYoYPct: curr.profitYoYPct,
      hypothesizedProfitYoYPct:
        hypProfitKind === 'profit-to-profit'
          ? calculatePctChange(effectivePrevProfit, effectiveCurrProfit)
          : null,
    });
  }

  return rows;
}

/**
 * Identifies notable financial transitions and reporting milestones directly
 * from calculated metrics without inventing external causes.
 */
export function detectFinancialEvents(
  yearlyMetrics: readonly FinancialYearMetrics[]
): FinancialPerformanceEvent[] {
  const events: FinancialPerformanceEvent[] = [];
  let seq = 1;
  const nextId = () => `FE-${String(seq++).padStart(3, '0')}`;

  for (const row of yearlyMetrics) {
    if (row.status === 'missing') {
      events.push({
        id: nextId(),
        kind: 'missing-period',
        financialYear: row.financialYear,
        comparedToYear: row.priorFinancialYear,
        spansMissingYear: false,
        title: `No Accounts filing for FY ${row.financialYear}`,
        description: `FY ${row.financialYear} is absent from the filing dataset; year-over-year growth cannot be calculated across this gap.`,
        filingIds: [],
        metrics: {},
      });
      continue;
    }

    if (row.hasUnitAnomaly) {
      events.push({
        id: nextId(),
        kind: 'data-quality-caveat',
        financialYear: row.financialYear,
        comparedToYear: row.priorFinancialYear,
        spansMissingYear: false,
        title: `FY ${row.financialYear} YoY flagged due to suspected unit mismatch`,
        description: `${row.filingId} reports ${formatInrCompact(row.revenueInr ?? 0)} tagged as "${row.sourceUnit}". Literal YoY change (${row.revenueYoYPct !== null ? `${row.revenueYoYPct}%` : 'n/a'}) is excluded from operational growth/decline events pending unit verification.`,
        filingIds: row.filingId ? [row.filingId] : [],
        metrics: {
          literalRevenueInr: row.revenueInr,
          literalRevenueYoYPct: row.revenueYoYPct,
          suspectedUnit: row.suspectedUnit,
          hypothesizedRevenueInr: row.hypothesizedRevenueInr,
        },
      });
    } else if (row.yoyDistortedByDataQuality && row.priorFinancialYear) {
      events.push({
        id: nextId(),
        kind: 'data-quality-caveat',
        financialYear: row.financialYear,
        comparedToYear: row.priorFinancialYear,
        spansMissingYear: false,
        title: `FY ${row.financialYear} YoY affected by flagged FY ${row.priorFinancialYear} unit`,
        description: `Although ${row.filingId} is unflagged, its literal YoY revenue change (${row.revenueYoYPct !== null ? `+${row.revenueYoYPct}%` : 'n/a'}) compares against flagged FY ${row.priorFinancialYear} and is not treated as confirmed operational growth.`,
        filingIds: row.filingId ? [row.filingId] : [],
        metrics: {
          revenueInr: row.revenueInr,
          literalRevenueYoYPct: row.revenueYoYPct,
          profitMarginPct: row.profitMarginPct,
        },
      });
    }

    if (row.hasRevision && row.revisionImpact) {
      const rev = row.revisionImpact;
      const revSign = rev.revenueDeltaInr >= 0 ? '+' : '';
      const profSign = rev.profitDeltaInr >= 0 ? '+' : '';
      events.push({
        id: nextId(),
        kind: 'revised-statement',
        financialYear: row.financialYear,
        comparedToYear: null,
        spansMissingYear: false,
        title: `FY ${row.financialYear} accounts revised (${rev.revisedFilingId})`,
        description: `Revised filing ${rev.revisedFilingId} changed revenue by ${revSign}${formatInr(rev.revenueDeltaInr)} (${rev.revenueDeltaPct !== null ? `${revSign}${rev.revenueDeltaPct}%` : 'n/a'}) and profit by ${profSign}${formatInr(rev.profitDeltaInr)} (${rev.profitDeltaPct !== null ? `${profSign}${rev.profitDeltaPct}%` : 'n/a'}) relative to ${rev.originalFilingId}.`,
        filingIds: [rev.originalFilingId, rev.revisedFilingId],
        metrics: {
          revenueDeltaInr: rev.revenueDeltaInr,
          revenueDeltaPct: rev.revenueDeltaPct,
          profitDeltaInr: rev.profitDeltaInr,
          profitDeltaPct: rev.profitDeltaPct,
          marginDeltaPp: rev.marginDeltaPp,
        },
      });
    }

    // Consecutive-year performance transitions (skip distorted YoY).
    if (row.yoyStatus === 'consecutive' && !row.yoyDistortedByDataQuality) {
      if (row.profitChangeKind === 'loss-to-profit') {
        events.push({
          id: nextId(),
          kind: 'loss-to-profit',
          financialYear: row.financialYear,
          comparedToYear: row.priorFinancialYear,
          spansMissingYear: false,
          title: `Turned profitable in FY ${row.financialYear}`,
          description: `Moved from a loss in FY ${row.priorFinancialYear} to a profit of ${formatInrCompact(row.profitInr ?? 0)} in FY ${row.financialYear} (swing of +${formatInrCompact(row.profitDeltaInr ?? 0)}).`,
          filingIds: row.filingId ? [row.filingId] : [],
          metrics: {
            profitInr: row.profitInr,
            profitDeltaInr: row.profitDeltaInr,
            marginDeltaPp: row.marginDeltaPp,
          },
        });
      } else if (row.profitChangeKind === 'profit-to-loss') {
        events.push({
          id: nextId(),
          kind: 'profit-to-loss',
          financialYear: row.financialYear,
          comparedToYear: row.priorFinancialYear,
          spansMissingYear: false,
          title: `Swung to a loss in FY ${row.financialYear}`,
          description: `Moved from profit in FY ${row.priorFinancialYear} to a loss of ${formatInrCompact(Math.abs(row.profitInr ?? 0))} in FY ${row.financialYear} (decline of ${formatInrCompact(Math.abs(row.profitDeltaInr ?? 0))}).`,
          filingIds: row.filingId ? [row.filingId] : [],
          metrics: {
            profitInr: row.profitInr,
            profitDeltaInr: row.profitDeltaInr,
            marginDeltaPp: row.marginDeltaPp,
          },
        });
      }

      if (row.revenueYoYPct !== null) {
        if (row.revenueYoYPct > 0) {
          events.push({
            id: nextId(),
            kind: 'revenue-growth',
            financialYear: row.financialYear,
            comparedToYear: row.priorFinancialYear,
            spansMissingYear: false,
            title: `Revenue grew ${row.revenueYoYPct}% in FY ${row.financialYear}`,
            description: `Normalized revenue rose by ${formatInrCompact(row.revenueDeltaInr ?? 0)} to ${formatInrCompact(row.revenueInr ?? 0)} compared with FY ${row.priorFinancialYear}.`,
            filingIds: row.filingId ? [row.filingId] : [],
            metrics: {
              revenueInr: row.revenueInr,
              revenueDeltaInr: row.revenueDeltaInr,
              revenueYoYPct: row.revenueYoYPct,
            },
          });
        } else if (row.revenueYoYPct < 0) {
          events.push({
            id: nextId(),
            kind: 'revenue-decline',
            financialYear: row.financialYear,
            comparedToYear: row.priorFinancialYear,
            spansMissingYear: false,
            title: `Revenue declined ${Math.abs(row.revenueYoYPct)}% in FY ${row.financialYear}`,
            description: `Normalized revenue fell by ${formatInrCompact(Math.abs(row.revenueDeltaInr ?? 0))} to ${formatInrCompact(row.revenueInr ?? 0)} compared with FY ${row.priorFinancialYear}.`,
            filingIds: row.filingId ? [row.filingId] : [],
            metrics: {
              revenueInr: row.revenueInr,
              revenueDeltaInr: row.revenueDeltaInr,
              revenueYoYPct: row.revenueYoYPct,
            },
          });
        }
      }
    }

    // Multi-year transition across a missing filing year (e.g., FY 2019-20 -> FY 2021-22).
    if (
      row.yoyStatus === 'missing-prior-year' &&
      row.spanComparison &&
      !row.hasUnitAnomaly
    ) {
      const span = row.spanComparison;
      if (span.profitChangeKind === 'loss-to-profit') {
        events.push({
          id: nextId(),
          kind: 'loss-to-profit',
          financialYear: row.financialYear,
          comparedToYear: span.priorFinancialYear,
          spansMissingYear: true,
          title: `Returned to profit by FY ${row.financialYear} (vs. FY ${span.priorFinancialYear})`,
          description: `After the missing FY ${row.priorFinancialYear} filing, FY ${row.financialYear} reported a profit of ${formatInrCompact(row.profitInr ?? 0)} compared with a loss in FY ${span.priorFinancialYear} (a ${span.yearsElapsed}-year span).`,
          filingIds: row.filingId ? [row.filingId] : [],
          metrics: {
            profitInr: row.profitInr,
            profitDeltaInr: span.profitDeltaInr,
            yearsElapsed: span.yearsElapsed,
            revenueChangePct: span.revenueChangePct,
          },
        });
      }
    }

    // Unit-invariant profit margin shifts (valid even across suspected unit-mislabeled years).
    if (row.yoyStatus === 'consecutive' && row.marginDeltaPp !== null) {
      if (row.marginDeltaPp >= 1) {
        events.push({
          id: nextId(),
          kind: 'profitability-improvement',
          financialYear: row.financialYear,
          comparedToYear: row.priorFinancialYear,
          spansMissingYear: false,
          title: `Profit margin expanded +${row.marginDeltaPp} pp in FY ${row.financialYear}`,
          description: `Profit margin improved to ${row.profitMarginPct}% in FY ${row.financialYear} (+${row.marginDeltaPp} percentage points vs. FY ${row.priorFinancialYear}).`,
          filingIds: row.filingId ? [row.filingId] : [],
          metrics: {
            profitMarginPct: row.profitMarginPct,
            marginDeltaPp: row.marginDeltaPp,
          },
        });
      } else if (row.marginDeltaPp <= -1) {
        events.push({
          id: nextId(),
          kind: 'profitability-decline',
          financialYear: row.financialYear,
          comparedToYear: row.priorFinancialYear,
          spansMissingYear: false,
          title: `Profit margin fell ${row.marginDeltaPp} pp in FY ${row.financialYear}`,
          description: `Profit margin dropped to ${row.profitMarginPct}% in FY ${row.financialYear} (${row.marginDeltaPp} percentage points vs. FY ${row.priorFinancialYear}).`,
          filingIds: row.filingId ? [row.filingId] : [],
          metrics: {
            profitMarginPct: row.profitMarginPct,
            marginDeltaPp: row.marginDeltaPp,
          },
        });
      }
    }
  }

  return events;
}

function findExtreme(
  rows: readonly FinancialYearMetrics[],
  getter: (r: FinancialYearMetrics) => number | null,
  mode: 'max' | 'min'
): YearValueHighlight | null {
  let best: YearValueHighlight | null = null;
  for (const row of rows) {
    const val = getter(row);
    if (val === null || !row.filingId) {
      continue;
    }
    if (
      best === null ||
      (mode === 'max' ? val > best.value : val < best.value)
    ) {
      best = {
        financialYear: row.financialYear,
        filingId: row.filingId,
        value: val,
        hasUnitAnomaly: row.hasUnitAnomaly,
      };
    }
  }
  return best;
}

export function computeSummaryMetrics(
  company: string,
  yearlyMetrics: readonly FinancialYearMetrics[]
): FinancialAnalysisSummary {
  const reported = yearlyMetrics.filter((r) => r.status !== 'missing');
  const missingYears = yearlyMetrics
    .filter((r) => r.status === 'missing')
    .map((r) => r.financialYear);
  const profitableYears = reported
    .filter((r) => r.status === 'profit')
    .map((r) => r.financialYear);
  const lossYears = reported
    .filter((r) => r.status === 'loss')
    .map((r) => r.financialYear);
  const breakevenYears = reported
    .filter((r) => r.status === 'breakeven')
    .map((r) => r.financialYear);
  const flaggedUnitAnomalyYears = reported
    .filter((r) => r.hasUnitAnomaly)
    .map((r) => r.financialYear);

  const cumulativeRevenueInr = roundCurrency(
    reported.reduce((sum, r) => sum + (r.revenueInr ?? 0), 0)
  );
  const cumulativeProfitInr = roundCurrency(
    reported.reduce((sum, r) => sum + (r.profitInr ?? 0), 0)
  );

  const first = reported[0] ?? null;
  const last = reported[reported.length - 1] ?? null;
  let endpointRevenueMultiple: number | null = null;
  let endpointRevenueCagrPct: number | null = null;
  let endpointYearsElapsed: number | null = null;

  if (
    first &&
    last &&
    first.financialYear !== last.financialYear &&
    !first.hasUnitAnomaly &&
    !last.hasUnitAnomaly &&
    first.revenueInr !== null &&
    last.revenueInr !== null &&
    first.revenueInr > 0 &&
    last.revenueInr > 0
  ) {
    const elapsed = yearsBetweenFy(first.financialYear, last.financialYear);
    if (elapsed !== null && elapsed > 0) {
      endpointYearsElapsed = elapsed;
      endpointRevenueMultiple = roundCurrency(last.revenueInr / first.revenueInr);
      endpointRevenueCagrPct = roundCurrency(
        (Math.pow(last.revenueInr / first.revenueInr, 1 / elapsed) - 1) * 100
      );
    }
  }

  return {
    company,
    spanStartFy: yearlyMetrics[0]?.financialYear ?? null,
    spanEndFy: yearlyMetrics[yearlyMetrics.length - 1]?.financialYear ?? null,
    totalYearsInSpan: yearlyMetrics.length,
    reportedYearsCount: reported.length,
    missingYears,
    profitableYears,
    lossYears,
    breakevenYears,
    flaggedUnitAnomalyYears,
    cumulativeRevenueInr,
    cumulativeProfitInr,
    cumulativeMarginPct: calculateProfitMarginPct(
      cumulativeRevenueInr,
      cumulativeProfitInr
    ),
    cumulativeIncludesFlaggedData: flaggedUnitAnomalyYears.length > 0,
    endpointRevenueMultiple,
    endpointRevenueCagrPct,
    endpointYearsElapsed,
    peakRevenueYear: findExtreme(reported, (r) => r.revenueInr, 'max'),
    lowestRevenueYear: findExtreme(reported, (r) => r.revenueInr, 'min'),
    peakProfitYear: findExtreme(reported, (r) => r.profitInr, 'max'),
    lowestProfitYear: findExtreme(reported, (r) => r.profitInr, 'min'),
    bestMarginYear: findExtreme(reported, (r) => r.profitMarginPct, 'max'),
    worstMarginYear: findExtreme(reported, (r) => r.profitMarginPct, 'min'),
  };
}

/**
 * Pure entry point that converts a ProcessedDataset into complete normalized
 * financial metrics, unit-sensitivity comparisons, transition events, summary
 * highlights, and grounded plain-English business insights.
 */
export function analyzeFinancialPerformance(
  processed: ProcessedDataset
): FinancialAnalysisResult {
  const yearlyMetrics = computeYearlyMetrics(processed.financialStatements);
  const unitSensitivity = computeUnitSensitivity(yearlyMetrics);
  const events = detectFinancialEvents(yearlyMetrics);
  const summary = computeSummaryMetrics(processed.company, yearlyMetrics);
  const insights = generateBusinessInsights({
    yearlyMetrics,
    unitSensitivity,
    summary,
  });

  return {
    company: processed.company,
    currency: 'INR',
    yearlyMetrics,
    unitSensitivity,
    events,
    summary,
    insights,
  };
}
