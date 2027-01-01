import assert from 'node:assert/strict';
import { test } from 'node:test';
import rawFilingsJson from '../filings.json' with { type: 'json' };
import {
  convertToInr,
  daysBetweenIsoDates,
  deriveIndianFinancialYear,
  generateFinancialYearRange,
  normalizeDate,
  processFilingsDataset,
  validateDateFormats,
  validateDuplicates,
  validateLoanLifecycle,
  validateScaleAnomalies,
} from '../src/data/index.ts';
import type { FilingsDataset } from '../src/types/filings.ts';
import type {
  LoanConflictMetadata,
  RevisionMetadata,
  UnitAnomalyMetadata,
} from '../src/types/processing.ts';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

const sourceSnapshot = JSON.stringify(rawFilingsJson);
const frozenDataset = deepFreeze(
  JSON.parse(sourceSnapshot) as FilingsDataset
);

test('convertToInr converts rupees, lakhs, and crores without float drift', () => {
  assert.equal(convertToInr(1_840_000, 'rupees'), 1_840_000);
  assert.equal(convertToInr(-310_000, 'rupees'), -310_000);
  assert.equal(convertToInr(96.4, 'lakhs'), 9_640_000);
  assert.equal(convertToInr(29.8, 'lakhs'), 2_980_000);
  assert.equal(convertToInr(6.38, 'crores'), 63_800_000);
  assert.equal(convertToInr(0.54, 'crores'), 5_400_000);
  assert.equal(convertToInr(8.91, 'lakhs'), 891_000);
  assert.equal(convertToInr(1124.6, 'lakhs'), 112_460_000);
  assert.throws(() => convertToInr(Number.NaN, 'lakhs'), TypeError);
  assert.throws(
    () => convertToInr(10, 'billions' as never),
    RangeError
  );
});

test('normalizeDate handles ISO, DD/MM/YYYY, leap years, and invalid dates', () => {
  const iso = normalizeDate('2019-10-29');
  assert.equal(iso.isValid, true);
  assert.equal(iso.format, 'iso');
  assert.equal(iso.iso, '2019-10-29');

  const dmy = normalizeDate('29/10/2019');
  assert.equal(dmy.isValid, true);
  assert.equal(dmy.format, 'dmy-slash');
  assert.equal(dmy.iso, '2019-10-29');
  assert.equal(dmy.timestampMs, iso.timestampMs);

  const leap = normalizeDate('29/02/2020');
  assert.equal(leap.isValid, true);
  assert.equal(leap.iso, '2020-02-29');

  const badLeap = normalizeDate('29/02/2021');
  assert.equal(badLeap.isValid, false);
  assert.equal(badLeap.iso, null);

  const badDay = normalizeDate('31/04/2020');
  assert.equal(badDay.isValid, false);
});

test('Indian financial year helpers and day differences are exact', () => {
  assert.equal(deriveIndianFinancialYear('2016-07-11'), '2016-17');
  assert.equal(deriveIndianFinancialYear('2019-02-15'), '2018-19');
  assert.equal(deriveIndianFinancialYear('2020-03-31'), '2019-20');
  assert.equal(deriveIndianFinancialYear('2020-04-01'), '2020-21');
  assert.equal(daysBetweenIsoDates('2020-01-20', '2019-06-30'), -204);
  assert.deepEqual(generateFinancialYearRange('2016-17', '2018-19'), [
    '2016-17',
    '2017-18',
    '2018-19',
  ]);
});

test('processFilingsDataset does not mutate raw input dataset', () => {
  const result = processFilingsDataset(frozenDataset);
  assert.equal(JSON.stringify(frozenDataset), sourceSnapshot);
  assert.equal(JSON.stringify(rawFilingsJson), sourceSnapshot);
  assert.equal(result.stats.rawRecordCount, 19);
  assert.equal(result.stats.activeRecordCount, 17);
  assert.equal(result.stats.duplicateRecordCount, 1);
  assert.equal(result.stats.supersededRecordCount, 1);
  assert.equal(result.stats.invalidRecordCount, 0);
});

test('deduplication keeps ISO copy of S1081 and retains DMY copy in audit trail', () => {
  const result = processFilingsDataset(frozenDataset);
  assert.equal(result.duplicateRecords.length, 1);

  const dup = result.duplicateRecords[0];
  assert.equal(dup.id, 'S1081');
  assert.equal(dup.sourceIndex, 6);
  assert.equal(dup.date.raw, '29/10/2019');
  assert.equal(dup.date.iso, '2019-10-29');
  assert.equal(dup.canonicalSourceIndex, 7);

  const canonical = result.allRecords[7];
  assert.equal(canonical.status, 'active');
  assert.equal(canonical.date.raw, '2019-10-29');
  assert.deepEqual(canonical.duplicateSourceIndices, [6]);

  const dateIssues = validateDateFormats(result.allRecords);
  assert.equal(dateIssues.length, 1);
  assert.equal(dateIssues[0].code, 'NON_ISO_DATE_FORMAT');
  assert.deepEqual(dateIssues[0].sourceIndices, [6]);

  const dupIssues = validateDuplicates(result.allRecords);
  assert.equal(dupIssues.length, 1);
  assert.equal(dupIssues[0].code, 'DUPLICATE_FILING_ID');
});

test('revision resolution selects S1171 for FY 2021-22 while preserving S1166', () => {
  const result = processFilingsDataset(frozenDataset);
  const fy2122 = result.financialStatements.find(
    (s) => s.financialYear === '2021-22'
  );
  assert.ok(fy2122);
  assert.equal(fy2122.status, 'reported');
  assert.equal(fy2122.activeFiling?.id, 'S1171');
  assert.equal(fy2122.revenueInr, 41_290_000);
  assert.equal(fy2122.profitInr, 2_980_000);
  assert.equal(fy2122.hasRevision, true);
  assert.equal(fy2122.supersededFilings.length, 1);
  assert.equal(fy2122.supersededFilings[0].id, 'S1166');
  assert.equal(fy2122.supersededFilings[0].status, 'superseded');
  assert.equal(fy2122.supersededFilings[0].supersededBy, 'S1171');

  const revIssue = result.issues.find(
    (i) => i.code === 'REVISED_ACCOUNTS_STATEMENT'
  );
  assert.ok(revIssue);
  const meta = revIssue.metadata as RevisionMetadata;
  assert.equal(meta.revenueDeltaInr, 1_000_000);
  assert.equal(meta.profitDeltaInr, -170_000);
});

test('all financial figures are converted literally to INR and S1239 unit anomaly is flagged without overwriting', () => {
  const result = processFilingsDataset(frozenDataset);
  const byFy = new Map(
    result.financialStatements.map((s) => [s.financialYear, s])
  );

  assert.equal(byFy.get('2016-17')?.revenueInr, 1_840_000);
  assert.equal(byFy.get('2016-17')?.profitInr, -310_000);
  assert.equal(byFy.get('2017-18')?.revenueInr, 9_640_000);
  assert.equal(byFy.get('2018-19')?.revenueInr, 21_470_000);
  assert.equal(byFy.get('2019-20')?.revenueInr, 19_830_000);
  assert.equal(byFy.get('2019-20')?.profitInr, -2_260_000);
  assert.equal(byFy.get('2020-21')?.status, 'missing');
  assert.equal(byFy.get('2020-21')?.revenueInr, null);
  assert.equal(byFy.get('2021-22')?.revenueInr, 41_290_000);
  assert.equal(byFy.get('2022-23')?.revenueInr, 63_800_000);
  assert.equal(byFy.get('2023-24')?.revenueInr, 891_000);
  assert.equal(byFy.get('2023-24')?.profitInr, 77_000);
  assert.equal(byFy.get('2023-24')?.hasUnitAnomaly, true);
  assert.equal(byFy.get('2023-24')?.suspectedUnit, 'crores');
  assert.equal(byFy.get('2023-24')?.hypothesizedRevenueInr, 89_100_000);
  assert.equal(byFy.get('2023-24')?.hypothesizedProfitInr, 7_700_000);
  assert.equal(byFy.get('2024-25')?.revenueInr, 112_460_000);
  assert.equal(byFy.get('2024-25')?.profitInr, 10_230_000);

  const scaleIssues = validateScaleAnomalies(result.allRecords);
  assert.equal(scaleIssues.length, 1);
  assert.equal(scaleIssues[0].code, 'SUSPECTED_UNIT_MISLABEL');
  const meta = scaleIssues[0].metadata as UnitAnomalyMetadata;
  assert.equal(meta.reportedUnit, 'lakhs');
  assert.equal(meta.suspectedUnit, 'crores');
  assert.equal(meta.literalRevenueInr, 891_000);
  assert.equal(meta.hypothesizedRevenueInr, 89_100_000);
});

test('missing financial years and annual returns are explicitly surfaced', () => {
  const result = processFilingsDataset(frozenDataset);
  assert.equal(result.stats.totalFinancialYearsInSpan, 9);
  assert.equal(result.stats.reportedAccountsYears, 8);
  assert.deepEqual(result.stats.missingAccountsYears, ['2020-21']);
  assert.equal(result.stats.reportedAnnualReturnYears, 3);
  assert.deepEqual(result.stats.missingAnnualReturnYears, [
    '2018-19',
    '2019-20',
    '2020-21',
    '2021-22',
    '2023-24',
    '2024-25',
  ]);
});

test('loan repayment prior to registration (S1190 vs S1102) is preserved and flagged', () => {
  const result = processFilingsDataset(frozenDataset);
  assert.equal(result.loans.length, 1);
  assert.equal(result.loans[0].status, 'chronological-conflict');
  assert.equal(result.loans[0].registered?.id, 'S1102');
  assert.equal(result.loans[0].repaid?.id, 'S1190');
  assert.equal(result.loans[0].daysBetween, -204);

  const loanIssues = validateLoanLifecycle(result.allRecords);
  assert.equal(loanIssues.length, 1);
  assert.equal(loanIssues[0].code, 'LOAN_REPAID_BEFORE_REGISTRATION');
  assert.equal(loanIssues[0].severity, 'high');
  const meta = loanIssues[0].metadata as LoanConflictMetadata;
  assert.equal(meta.daysDifference, -204);
});

test('chronological sorting, director roster, and ordering anomalies work cleanly', () => {
  const result = processFilingsDataset(frozenDataset);
  const dates = result.chronologicalRecords.map((r) => r.date.iso!);
  for (let i = 1; i < dates.length; i += 1) {
    assert.ok(dates[i] >= dates[i - 1], `Expected sorted dates at ${i}`);
  }

  assert.equal(result.directors.length, 3);
  const byName = new Map(result.directors.map((d) => [d.name, d]));
  assert.equal(byName.get('Meera Joshi')?.status, 'active');
  assert.equal(byName.get('Arvind Rao')?.status, 'resigned');
  assert.equal(byName.get('Arvind Rao')?.resignedDate, '2020-12-02');
  assert.equal(byName.get('Farah Khan')?.status, 'active');
  assert.equal(byName.get('Farah Khan')?.appointedDate, '2020-12-02');

  const govIssues = result.issues.filter(
    (i) => i.category === 'governance-anomaly'
  );
  assert.equal(govIssues.length, 0);

  const arrayInversions = result.issues.filter(
    (i) => i.code === 'ARRAY_ORDER_INVERSION'
  );
  assert.equal(arrayInversions.length, 2);

  const lateFiling = result.issues.filter(
    (i) => i.code === 'DELAYED_ACCOUNTS_FILING'
  );
  assert.equal(lateFiling.length, 1);
  assert.deepEqual(lateFiling[0].filingIds, ['S1129']);
});
