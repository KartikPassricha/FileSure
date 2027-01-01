import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processedDataset } from '../src/data/index.ts';
import {
  analyzeFinancialPerformance,
  financialAnalysis,
} from '../src/features/financials/analysis/index.ts';

test('yearlyMetrics tracks literal normalized INR across all 9 FY slots including missing 2020-21', () => {
  const rows = financialAnalysis.yearlyMetrics;
  assert.equal(rows.length, 9);

  const byFy = new Map(rows.map((r) => [r.financialYear, r]));

  // FY 2016-17: baseline loss year
  const fy16 = byFy.get('2016-17')!;
  assert.equal(fy16.status, 'loss');
  assert.equal(fy16.revenueInr, 1_840_000);
  assert.equal(fy16.profitInr, -310_000);
  assert.equal(fy16.profitMarginPct, -16.85);
  assert.equal(fy16.yoyStatus, 'first-year');
  assert.equal(fy16.revenueYoYPct, null);

  // FY 2017-18: turnaround from negative profit — no misleading % profit change
  const fy17 = byFy.get('2017-18')!;
  assert.equal(fy17.status, 'profit');
  assert.equal(fy17.revenueInr, 9_640_000);
  assert.equal(fy17.profitInr, 410_000);
  assert.equal(fy17.profitMarginPct, 4.25);
  assert.equal(fy17.revenueYoYPct, 423.91);
  assert.equal(fy17.profitChangeKind, 'loss-to-profit');
  assert.equal(fy17.profitYoYPct, null);
  assert.equal(fy17.profitDeltaInr, 720_000);
  assert.equal(fy17.marginDeltaPp, 21.1);

  // FY 2018-19: profit-to-profit growth
  const fy18 = byFy.get('2018-19')!;
  assert.equal(fy18.revenueInr, 21_470_000);
  assert.equal(fy18.profitInr, 1_820_000);
  assert.equal(fy18.profitMarginPct, 8.48);
  assert.equal(fy18.revenueYoYPct, 122.72);
  assert.equal(fy18.profitChangeKind, 'profit-to-profit');
  assert.equal(fy18.profitYoYPct, 343.9);
  assert.equal(fy18.marginDeltaPp, 4.23);

  // FY 2019-20: revenue drop and swing to loss
  const fy19 = byFy.get('2019-20')!;
  assert.equal(fy19.status, 'loss');
  assert.equal(fy19.revenueInr, 19_830_000);
  assert.equal(fy19.profitInr, -2_260_000);
  assert.equal(fy19.profitMarginPct, -11.4);
  assert.equal(fy19.revenueYoYPct, -7.64);
  assert.equal(fy19.profitChangeKind, 'profit-to-loss');
  assert.equal(fy19.profitYoYPct, null);
  assert.equal(fy19.profitDeltaInr, -4_080_000);
  assert.equal(fy19.marginDeltaPp, -19.88);

  // FY 2020-21: missing year placeholder
  const fy20 = byFy.get('2020-21')!;
  assert.equal(fy20.status, 'missing');
  assert.equal(fy20.revenueInr, null);
  assert.equal(fy20.profitInr, null);
  assert.equal(fy20.profitMarginPct, null);
  assert.equal(fy20.revenueYoYPct, null);
  assert.equal(fy20.yoyStatus, 'missing-current-year');

  // FY 2021-22: uses revised S1171; no false 1-year YoY across missing FY 2020-21
  const fy21 = byFy.get('2021-22')!;
  assert.equal(fy21.filingId, 'S1171');
  assert.equal(fy21.revenueInr, 41_290_000);
  assert.equal(fy21.profitInr, 2_980_000);
  assert.equal(fy21.profitMarginPct, 7.22);
  assert.equal(fy21.yoyStatus, 'missing-prior-year');
  assert.equal(fy21.revenueYoYPct, null);
  assert.ok(fy21.spanComparison);
  assert.equal(fy21.spanComparison.priorFinancialYear, '2019-20');
  assert.equal(fy21.spanComparison.yearsElapsed, 2);
  assert.equal(fy21.spanComparison.revenueChangePct, 108.22);
  assert.equal(fy21.spanComparison.profitChangeKind, 'loss-to-profit');
  assert.ok(fy21.revisionImpact);
  assert.equal(fy21.revisionImpact.originalFilingId, 'S1166');
  assert.equal(fy21.revisionImpact.revenueDeltaInr, 1_000_000);
  assert.equal(fy21.revisionImpact.profitDeltaInr, -170_000);
  assert.equal(fy21.revisionImpact.originalMarginPct, 7.82);
  assert.equal(fy21.revisionImpact.revisedMarginPct, 7.22);
  assert.equal(fy21.revisionImpact.marginDeltaPp, -0.6);

  // FY 2022-23: crores converted to INR
  const fy22 = byFy.get('2022-23')!;
  assert.equal(fy22.revenueInr, 63_800_000);
  assert.equal(fy22.profitInr, 5_400_000);
  assert.equal(fy22.profitMarginPct, 8.46);
  assert.equal(fy22.revenueYoYPct, 54.52);
  assert.equal(fy22.profitYoYPct, 81.21);
  assert.equal(fy22.marginDeltaPp, 1.24);

  // FY 2023-24: literal INR preserved, YoY marked distorted
  const fy23 = byFy.get('2023-24')!;
  assert.equal(fy23.revenueInr, 891_000);
  assert.equal(fy23.profitInr, 77_000);
  assert.equal(fy23.profitMarginPct, 8.64);
  assert.equal(fy23.hasUnitAnomaly, true);
  assert.equal(fy23.yoyDistortedByDataQuality, true);
  assert.equal(fy23.revenueYoYPct, -98.6);
  assert.equal(fy23.marginDeltaPp, 0.18);

  // FY 2024-25: prior FY flagged, margin still valid
  const fy24 = byFy.get('2024-25')!;
  assert.equal(fy24.revenueInr, 112_460_000);
  assert.equal(fy24.profitInr, 10_230_000);
  assert.equal(fy24.profitMarginPct, 9.1);
  assert.equal(fy24.hasUnitAnomaly, false);
  assert.equal(fy24.yoyDistortedByDataQuality, true);
  assert.equal(fy24.marginDeltaPp, 0.46);
});

test('unitSensitivity isolates hypothesized crores view for FY 2023-24 and FY 2024-25', () => {
  const sens = financialAnalysis.unitSensitivity;
  assert.equal(sens.length, 2);

  assert.equal(sens[0].financialYear, '2023-24');
  assert.equal(sens[0].isHypothesizedYear, true);
  assert.equal(sens[0].revenueInr, 89_100_000);
  assert.equal(sens[0].profitInr, 7_700_000);
  assert.equal(sens[0].profitMarginPct, 8.64);
  assert.equal(sens[0].hypothesizedRevenueYoYPct, 39.66);
  assert.equal(sens[0].hypothesizedProfitYoYPct, 42.59);

  assert.equal(sens[1].financialYear, '2024-25');
  assert.equal(sens[1].isHypothesizedYear, false);
  assert.equal(sens[1].revenueInr, 112_460_000);
  assert.equal(sens[1].hypothesizedRevenueYoYPct, 26.22);
  assert.equal(sens[1].hypothesizedProfitYoYPct, 32.86);
});

test('events exclude distorted S1239 swings from operational growth/decline events', () => {
  const { events } = financialAnalysis;
  const opRevEvents = events.filter(
    (e) => e.kind === 'revenue-growth' || e.kind === 'revenue-decline'
  );
  assert.deepEqual(
    opRevEvents.map((e) => e.financialYear),
    ['2017-18', '2018-19', '2019-20', '2022-23']
  );

  const caveats = events.filter((e) => e.kind === 'data-quality-caveat');
  assert.deepEqual(
    caveats.map((e) => e.financialYear),
    ['2023-24', '2024-25']
  );

  const turnarounds = events.filter(
    (e) => e.kind === 'loss-to-profit' || e.kind === 'profit-to-loss'
  );
  assert.deepEqual(
    turnarounds.map((e) => [e.financialYear, e.kind, e.spansMissingYear]),
    [
      ['2017-18', 'loss-to-profit', false],
      ['2019-20', 'profit-to-loss', false],
      ['2021-22', 'loss-to-profit', true],
    ]
  );
});

test('summary computes accurate endpoint CAGR, counts, and extremes', () => {
  const s = financialAnalysis.summary;
  assert.equal(s.totalYearsInSpan, 9);
  assert.equal(s.reportedYearsCount, 8);
  assert.deepEqual(s.missingYears, ['2020-21']);
  assert.deepEqual(s.lossYears, ['2016-17', '2019-20']);
  assert.equal(s.profitableYears.length, 6);
  assert.equal(s.cumulativeIncludesFlaggedData, true);
  assert.equal(s.endpointYearsElapsed, 8);
  assert.equal(s.endpointRevenueMultiple, 61.12);
  assert.equal(s.endpointRevenueCagrPct, 67.21);
  assert.equal(s.peakRevenueYear?.financialYear, '2024-25');
  assert.equal(s.peakProfitYear?.financialYear, '2024-25');
  assert.equal(s.lowestProfitYear?.financialYear, '2019-20');
  assert.equal(s.bestMarginYear?.financialYear, '2024-25');
  assert.equal(s.worstMarginYear?.financialYear, '2016-17');
});

test('insights remain strictly grounded with no fabricated external reasons', () => {
  const { insights } = financialAnalysis;
  assert.ok(insights.length >= 6);

  const combinedText = insights
    .map((i) => `${i.headline} ${i.summary}`)
    .join(' ')
    .toLowerCase();

  for (const banned of [
    'covid',
    'pandemic',
    'lockdown',
    'supply chain',
    'inflation',
    'demand',
    'expansion',
    'marketing',
    'packaging market',
  ]) {
    assert.equal(
      combinedText.includes(banned),
      false,
      `Insight text should not speculate using "${banned}"`
    );
  }

  // Re-running is pure and deterministic.
  const rerun = analyzeFinancialPerformance(processedDataset);
  assert.deepEqual(rerun, financialAnalysis);
});
