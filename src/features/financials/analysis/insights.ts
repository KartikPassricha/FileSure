import { formatInrCompact } from '../../../data/normalize';
import type {
  BusinessInsight,
  FinancialAnalysisSummary,
  FinancialYearMetrics,
  UnitSensitivityRow,
} from './types';

interface InsightInput {
  yearlyMetrics: readonly FinancialYearMetrics[];
  unitSensitivity: readonly UnitSensitivityRow[];
  summary: FinancialAnalysisSummary;
}

/**
 * Produces concise, plain-English business insights grounded strictly in
 * calculated filing data. Never speculates on unrecorded external causes.
 */
export function generateBusinessInsights({
  yearlyMetrics,
  unitSensitivity,
  summary,
}: InsightInput): BusinessInsight[] {
  const insights: BusinessInsight[] = [];
  let seq = 1;
  const nextId = () => `BI-${String(seq++).padStart(3, '0')}`;

  const reported = yearlyMetrics.filter((r) => r.status !== 'missing');
  const first = reported[0] ?? null;
  const last = reported[reported.length - 1] ?? null;

  // 1. Overall multi-year scale (only when endpoints are unflagged).
  if (
    first &&
    last &&
    summary.endpointRevenueMultiple !== null &&
    summary.endpointRevenueCagrPct !== null &&
    summary.endpointYearsElapsed !== null
  ) {
    const formatOutcome = (amount: number | null) =>
      amount === null
        ? 'n/a'
        : amount < 0
          ? `${formatInrCompact(Math.abs(amount))} loss`
          : `${formatInrCompact(amount)} profit`;
    insights.push({
      id: nextId(),
      category: 'overview',
      tone: 'positive',
      headline: `Revenue expanded ${summary.endpointRevenueMultiple.toFixed(1)}× across reported endpoints`,
      summary: `Between FY ${first.financialYear} (${formatInrCompact(first.revenueInr ?? 0)} revenue, ${formatOutcome(first.profitInr)}) and FY ${last.financialYear} (${formatInrCompact(last.revenueInr ?? 0)} revenue, ${formatOutcome(last.profitInr)}), revenue grew at an average annual rate of ${summary.endpointRevenueCagrPct}% across ${summary.endpointYearsElapsed} years. ${summary.profitableYears.length} of ${summary.reportedYearsCount} reported years were profitable.`,
      financialYears: [first.financialYear, last.financialYear],
      filingIds: [first.filingId, last.filingId].filter(
        (id): id is string => id !== null
      ),
      evidence: {
        startRevenueInr: first.revenueInr,
        endRevenueInr: last.revenueInr,
        startProfitInr: first.profitInr,
        endProfitInr: last.profitInr,
        multiple: summary.endpointRevenueMultiple,
        cagrPct: summary.endpointRevenueCagrPct,
        profitableYearCount: summary.profitableYears.length,
        reportedYearCount: summary.reportedYearsCount,
      },
    });
  }

  // 2. First turnaround from loss to profit (consecutive year).
  const firstTurnaround = yearlyMetrics.find(
    (r) =>
      r.yoyStatus === 'consecutive' &&
      !r.yoyDistortedByDataQuality &&
      r.profitChangeKind === 'loss-to-profit'
  );
  if (firstTurnaround) {
    const prev = yearlyMetrics.find(
      (r) => r.financialYear === firstTurnaround.priorFinancialYear
    );
    insights.push({
      id: nextId(),
      category: 'turnaround',
      tone: 'positive',
      headline: `Moved from loss to profit in FY ${firstTurnaround.financialYear}`,
      summary: `After losing ${formatInrCompact(Math.abs(prev?.profitInr ?? 0))} on ${formatInrCompact(prev?.revenueInr ?? 0)} revenue in FY ${prev?.financialYear}, the company earned ${formatInrCompact(firstTurnaround.profitInr ?? 0)} in FY ${firstTurnaround.financialYear} as revenue climbed ${firstTurnaround.revenueYoYPct}% to ${formatInrCompact(firstTurnaround.revenueInr ?? 0)}.`,
      financialYears: prev
        ? [prev.financialYear, firstTurnaround.financialYear]
        : [firstTurnaround.financialYear],
      filingIds: [prev?.filingId, firstTurnaround.filingId].filter(
        (id): id is string => Boolean(id)
      ),
      evidence: {
        priorProfitInr: prev?.profitInr ?? null,
        profitInr: firstTurnaround.profitInr,
        revenueYoYPct: firstTurnaround.revenueYoYPct,
        profitDeltaInr: firstTurnaround.profitDeltaInr,
      },
    });
  }

  // 3. Consecutive-year move from profit into loss.
  for (const row of yearlyMetrics) {
    if (
      row.yoyStatus === 'consecutive' &&
      !row.yoyDistortedByDataQuality &&
      row.profitChangeKind === 'profit-to-loss'
    ) {
      const prev = yearlyMetrics.find(
        (r) => r.financialYear === row.priorFinancialYear
      );
      const revClause =
        row.revenueYoYPct !== null && row.revenueYoYPct < 0
          ? `revenue dipped ${Math.abs(row.revenueYoYPct)}% to ${formatInrCompact(row.revenueInr ?? 0)}`
          : `revenue was ${formatInrCompact(row.revenueInr ?? 0)}`;
      insights.push({
        id: nextId(),
        category: 'profitability',
        tone: 'negative',
        headline: `Returned to a loss in FY ${row.financialYear}`,
        summary: `In FY ${row.financialYear}, ${revClause} and profit swung from ${formatInrCompact(prev?.profitInr ?? 0)} in FY ${prev?.financialYear} to a loss of ${formatInrCompact(Math.abs(row.profitInr ?? 0))} (${row.marginDeltaPp} pp margin drop). The filings do not specify the underlying cause.`,
        financialYears: prev
          ? [prev.financialYear, row.financialYear]
          : [row.financialYear],
        filingIds: [prev?.filingId, row.filingId].filter(
          (id): id is string => Boolean(id)
        ),
        evidence: {
          priorRevenueInr: prev?.revenueInr ?? null,
          revenueInr: row.revenueInr,
          revenueYoYPct: row.revenueYoYPct,
          priorProfitInr: prev?.profitInr ?? null,
          profitInr: row.profitInr,
          marginDeltaPp: row.marginDeltaPp,
        },
      });
    }
  }

  // 4. Missing financial year gap & multi-year recovery.
  for (const row of yearlyMetrics) {
    if (row.yoyStatus === 'missing-prior-year' && row.spanComparison) {
      const span = row.spanComparison;
      const missingFy = row.priorFinancialYear;
      const recoveryNote =
        span.profitChangeKind === 'loss-to-profit'
          ? `and returned to a ${formatInrCompact(row.profitInr ?? 0)} profit (compared with a loss in FY ${span.priorFinancialYear}).`
          : `with ${formatInrCompact(row.profitInr ?? 0)} in profit.`;
      insights.push({
        id: nextId(),
        category: 'turnaround',
        tone: 'caution',
        headline: `Missing FY ${missingFy} gap before FY ${row.financialYear} recovery`,
        summary: `No accounts filing exists for FY ${missingFy}, so one-year growth cannot be calculated for FY ${missingFy} or FY ${row.financialYear}. Over the ${span.yearsElapsed}-year span from FY ${span.priorFinancialYear} to FY ${row.financialYear}, revenue rose ${span.revenueChangePct}% to ${formatInrCompact(row.revenueInr ?? 0)} ${recoveryNote}`,
        financialYears: [
          span.priorFinancialYear,
          ...(missingFy ? [missingFy] : []),
          row.financialYear,
        ],
        filingIds: row.filingId ? [row.filingId] : [],
        evidence: {
          missingYear: missingFy,
          priorReportedYear: span.priorFinancialYear,
          yearsElapsed: span.yearsElapsed,
          revenueChangePct: span.revenueChangePct,
          profitInr: row.profitInr,
        },
      });
    }
  }

  // 5. Revised financial statements.
  for (const row of yearlyMetrics) {
    if (row.hasRevision && row.revisionImpact) {
      const rev = row.revisionImpact;
      const revDir = rev.revenueDeltaInr >= 0 ? 'raised' : 'lowered';
      const profDir = rev.profitDeltaInr >= 0 ? 'raised' : 'reduced';
      insights.push({
        id: nextId(),
        category: 'revision',
        tone: 'neutral',
        headline: `FY ${row.financialYear} revision trimmed reported profit`,
        summary: `The revised FY ${row.financialYear} filing (${rev.revisedFilingId}) ${revDir} revenue by ${formatInrCompact(Math.abs(rev.revenueDeltaInr))} (${rev.revenueDeltaPct !== null ? `${rev.revenueDeltaPct > 0 ? '+' : ''}${rev.revenueDeltaPct}%` : 'n/a'}) versus ${rev.originalFilingId}, while it ${profDir} profit by ${formatInrCompact(Math.abs(rev.profitDeltaInr))} (${rev.profitDeltaPct !== null ? `${rev.profitDeltaPct > 0 ? '+' : ''}${rev.profitDeltaPct}%` : 'n/a'}). Profit margin moved from ${rev.originalMarginPct}% to ${rev.revisedMarginPct}%.`,
        financialYears: [row.financialYear],
        filingIds: [rev.originalFilingId, rev.revisedFilingId],
        evidence: {
          originalRevenueInr: rev.originalRevenueInr,
          revisedRevenueInr: rev.revisedRevenueInr,
          originalProfitInr: rev.originalProfitInr,
          revisedProfitInr: rev.revisedProfitInr,
          originalMarginPct: rev.originalMarginPct,
          revisedMarginPct: rev.revisedMarginPct,
        },
      });
    }
  }

  // 6. Recent consecutive margin streak (unit-invariant profitability trend).
  const trailingPositiveMargins: FinancialYearMetrics[] = [];
  for (let i = yearlyMetrics.length - 1; i >= 0; i -= 1) {
    const r = yearlyMetrics[i];
    if (r.status === 'missing' || r.profitMarginPct === null) {
      break;
    }
    if (trailingPositiveMargins.length === 0) {
      trailingPositiveMargins.unshift(r);
    } else if (
      r.profitMarginPct <= (trailingPositiveMargins[0].profitMarginPct ?? -Infinity)
    ) {
      trailingPositiveMargins.unshift(r);
    } else {
      break;
    }
  }

  if (trailingPositiveMargins.length >= 3) {
    const start = trailingPositiveMargins[0];
    const end = trailingPositiveMargins[trailingPositiveMargins.length - 1];
    const chain = trailingPositiveMargins
      .map((r) => `${r.financialYear}: ${(r.profitMarginPct ?? 0).toFixed(2)}%`)
      .join(' → ');
    insights.push({
      id: nextId(),
      category: 'profitability',
      tone: 'positive',
      headline: `Profit margin rose for ${trailingPositiveMargins.length} straight reported years`,
      summary: `Because margin divides profit by revenue, it stays reliable regardless of reporting unit. Out of every ₹100 of revenue, the company kept ₹${(start.profitMarginPct ?? 0).toFixed(2)} in FY ${start.financialYear} rising steadily to ₹${(end.profitMarginPct ?? 0).toFixed(2)} in FY ${end.financialYear} (${chain}).`,
      financialYears: trailingPositiveMargins.map((r) => r.financialYear),
      filingIds: trailingPositiveMargins
        .map((r) => r.filingId)
        .filter((id): id is string => Boolean(id)),
      evidence: {
        startMarginPct: start.profitMarginPct,
        endMarginPct: end.profitMarginPct,
        yearsInStreak: trailingPositiveMargins.length,
      },
    });
  }

  // 7. Data-quality caveat for suspected unit mislabeling (with sensitivity preview).
  if (unitSensitivity.length > 0) {
    const flagged = unitSensitivity.find((r) => r.isHypothesizedYear);
    const nextRow = unitSensitivity.find((r) => !r.isHypothesizedYear);
    if (flagged) {
      const flaggedMetrics = yearlyMetrics.find(
        (r) => r.financialYear === flagged.financialYear
      );
      const nextPart = nextRow
        ? ` and ${nextRow.literalRevenueYoYPct !== null ? `+${nextRow.literalRevenueYoYPct}%` : 'n/a'} in FY ${nextRow.financialYear} (${nextRow.hypothesizedRevenueYoYPct !== null ? `+${nextRow.hypothesizedRevenueYoYPct}%` : 'n/a'} under the ${flaggedMetrics?.suspectedUnit} assumption)`
        : '';
      insights.push({
        id: nextId(),
        category: 'data-caveat',
        tone: 'caution',
        headline: `FY ${flagged.financialYear} unit label distorts literal YoY growth`,
        summary: `Filing ${flagged.filingId} tags ${flaggedMetrics?.sourceUnit} values yielding ${formatInrCompact(flaggedMetrics?.revenueInr ?? 0)} revenue (a literal ${flagged.literalRevenueYoYPct}% YoY change)${nextPart}. Do not treat those swings as confirmed business performance; if ${flagged.filingId} was actually filed in ${flaggedMetrics?.suspectedUnit} (${formatInrCompact(flagged.revenueInr)} revenue, ${formatInrCompact(flagged.profitInr)} profit), FY ${flagged.financialYear} growth would be ${flagged.hypothesizedRevenueYoYPct !== null ? `+${flagged.hypothesizedRevenueYoYPct}%` : 'n/a'}.`,
        financialYears: unitSensitivity.map((r) => r.financialYear),
        filingIds: unitSensitivity.map((r) => r.filingId),
        evidence: {
          literalRevenueInr: flaggedMetrics?.revenueInr ?? null,
          literalRevenueYoYPct: flagged.literalRevenueYoYPct,
          hypothesizedRevenueInr: flagged.revenueInr,
          hypothesizedRevenueYoYPct: flagged.hypothesizedRevenueYoYPct,
          nextYearLiteralYoYPct: nextRow?.literalRevenueYoYPct ?? null,
          nextYearHypothesizedYoYPct: nextRow?.hypothesizedRevenueYoYPct ?? null,
        },
      });
    }
  }

  return insights;
}
