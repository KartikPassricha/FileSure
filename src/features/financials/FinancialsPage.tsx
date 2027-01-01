import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PageHeader } from '../../components/ui/PageHeader';
import { formatInr, formatInrCompact } from '../../data';
import { financialAnalysis } from './analysis';
import { MarginTrendChart, RevenueProfitChart } from './FinancialCharts';
import './financials.css';

export function FinancialsPage() {
  const [basisMode, setBasisMode] = useState<'literal' | 'sensitivity'>(
    'literal'
  );
  const { summary, yearlyMetrics, unitSensitivity, insights } =
    financialAnalysis;

  const sensMap = new Map(unitSensitivity.map((s) => [s.financialYear, s]));
  const flaggedYear = yearlyMetrics.find((r) => r.hasUnitAnomaly) ?? null;

  return (
    <div className="fin-page">
      <PageHeader
        eyebrow="Financial Performance"
        title="Financials"
        subtitle={`Normalized INR revenue, profit/loss, margin trends, and filing-grounded insights for ${financialAnalysis.company} (${summary.spanStartFy} to ${summary.spanEndFy}).`}
        actions={
          <Badge variant="teal" dot>
            {summary.reportedYearsCount} of {summary.totalYearsInSpan} FY reported
          </Badge>
        }
      />

      {/* Executive KPI Strip */}
      <section className="fin-kpi-strip" aria-label="Financial summary highlights">
        <div className="fin-kpi">
          <span className="fin-kpi__label">Peak Revenue</span>
          <span className="fin-kpi__value">
            {summary.peakRevenueYear
              ? formatInrCompact(summary.peakRevenueYear.value)
              : '—'}
          </span>
          <span className="fin-kpi__sub">
            {summary.peakRevenueYear
              ? `FY ${summary.peakRevenueYear.financialYear} (${summary.peakRevenueYear.filingId})`
              : '—'}
          </span>
        </div>

        <div className="fin-kpi">
          <span className="fin-kpi__label">Peak Net Profit</span>
          <span className="fin-kpi__value fin-kpi__value--teal">
            {summary.peakProfitYear
              ? formatInrCompact(summary.peakProfitYear.value)
              : '—'}
          </span>
          <span className="fin-kpi__sub">
            {summary.bestMarginYear
              ? `${summary.bestMarginYear.value.toFixed(2)}% best margin (FY ${summary.bestMarginYear.financialYear})`
              : '—'}
          </span>
        </div>

        <div className="fin-kpi">
          <span className="fin-kpi__label">Revenue CAGR</span>
          <span className="fin-kpi__value">
            {summary.endpointRevenueCagrPct !== null
              ? `${summary.endpointRevenueCagrPct.toFixed(2)}%`
              : '—'}
          </span>
          <span className="fin-kpi__sub">
            {summary.endpointRevenueMultiple !== null &&
            summary.endpointYearsElapsed !== null
              ? `${summary.endpointRevenueMultiple.toFixed(1)}× across ${summary.endpointYearsElapsed} years (clean endpoints)`
              : '—'}
          </span>
        </div>

        <div className="fin-kpi">
          <span className="fin-kpi__label">Profitable Years</span>
          <span className="fin-kpi__value">
            {summary.profitableYears.length} / {summary.reportedYearsCount}
          </span>
          <span className="fin-kpi__sub">
            {summary.lossYears.length} loss year
            {summary.lossYears.length === 1 ? '' : 's'} ·{' '}
            {summary.missingYears.length} missing FY
          </span>
        </div>
      </section>

      {/* Unit Basis Toggle (for transparent S1239 review) */}
      {flaggedYear && (
        <div className="fin-basis-bar" role="region" aria-label="Unit basis selector">
          <div className="fin-basis-bar__left">
            <span className="fin-basis-bar__label">Display Basis</span>
            <div className="segmented" role="group" aria-label="Chart data basis">
              <button
                type="button"
                className={`segmented__btn ${basisMode === 'literal' ? 'segmented__btn--active' : ''}`}
                aria-pressed={basisMode === 'literal'}
                onClick={() => setBasisMode('literal')}
              >
                Literal INR (reported)
              </button>
              <button
                type="button"
                className={`segmented__btn ${basisMode === 'sensitivity' ? 'segmented__btn--active' : ''}`}
                aria-pressed={basisMode === 'sensitivity'}
                onClick={() => setBasisMode('sensitivity')}
              >
                Sensitivity: {flaggedYear.filingId} as {flaggedYear.suspectedUnit}
              </button>
            </div>
          </div>

          {basisMode === 'sensitivity' ? (
            <Badge variant="amber">
              <AlertTriangle size={11} strokeWidth={2} aria-hidden="true" />
              Unverified hypothesis — not official filing data
            </Badge>
          ) : (
            <span
              className="mono"
              style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}
            >
              Raw {flaggedYear.filingId} unit kept untouched
            </span>
          )}
        </div>
      )}

      {/* Charts */}
      <div className="fin-charts">
        <RevenueProfitChart
          yearlyMetrics={yearlyMetrics}
          unitSensitivity={unitSensitivity}
          mode={basisMode}
        />
        <MarginTrendChart yearlyMetrics={yearlyMetrics} />
      </div>

      {/* Normalized Statements Table */}
      <section className="fin-section" aria-labelledby="statements-heading">
        <div className="fin-section__head">
          <h2 id="statements-heading" className="fin-section__title">
            Normalized Annual Statements
          </h2>
          <span className="fin-section__meta">
            {basisMode === 'sensitivity'
              ? `Sensitivity view (${flaggedYear?.filingId} × 100)`
              : 'Literal INR · Revised statements active'}
          </span>
        </div>

        <div className="fin-table-wrap">
          <div className="fin-table-scroll">
            <table className="fin-table">
              <thead>
                <tr>
                  <th scope="col">FY</th>
                  <th scope="col">Filing</th>
                  <th scope="col">Orig. Unit</th>
                  <th scope="col" className="num">
                    Revenue (INR)
                  </th>
                  <th scope="col" className="num">
                    Profit / Loss (INR)
                  </th>
                  <th scope="col" className="num">
                    Margin
                  </th>
                  <th scope="col" className="num">
                    Rev YoY
                  </th>
                  <th scope="col">Profit Transition</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {yearlyMetrics.map((row) => {
                  const sens = sensMap.get(row.financialYear);
                  const useAlt = basisMode === 'sensitivity' && Boolean(sens);
                  const rev = useAlt ? sens!.revenueInr : row.revenueInr;
                  const prof = useAlt ? sens!.profitInr : row.profitInr;
                  const yoy = useAlt
                    ? sens!.hypothesizedRevenueYoYPct
                    : row.revenueYoYPct;
                  const isMissing = row.status === 'missing';
                  const isLatest = row.financialYear === summary.spanEndFy;

                  const profitLabel = (() => {
                    if (isMissing) return '—';
                    if (row.yoyStatus === 'first-year') return 'Baseline';
                    if (row.yoyStatus === 'missing-prior-year') {
                      return row.spanComparison?.profitChangeKind ===
                        'loss-to-profit'
                        ? `Return to profit (${row.spanComparison.yearsElapsed}-yr)`
                        : 'Prior FY missing';
                    }
                    if (row.profitChangeKind === 'loss-to-profit') {
                      return 'Loss → Profit';
                    }
                    if (row.profitChangeKind === 'profit-to-loss') {
                      return 'Profit → Loss';
                    }
                    const pYoY = useAlt
                      ? sens!.hypothesizedProfitYoYPct
                      : row.profitYoYPct;
                    if (pYoY !== null) {
                      if (!useAlt && row.yoyDistortedByDataQuality) {
                        return `${pYoY >= 0 ? '+' : ''}${pYoY}% (skewed*)`;
                      }
                      return `${pYoY >= 0 ? '+' : ''}${pYoY}%`;
                    }
                    return '—';
                  })();

                  return (
                    <tr
                      key={row.financialYear}
                      className={
                        isMissing
                          ? 'row--missing'
                          : row.hasUnitAnomaly
                            ? 'row--flagged'
                            : isLatest
                              ? 'row--latest'
                              : undefined
                      }
                    >
                      <td className="mono" style={{ fontWeight: 500 }}>
                        {row.financialYear}
                      </td>
                      <td className="mono">{row.filingId ?? '—'}</td>
                      <td className="mono">{row.sourceUnit ?? '—'}</td>
                      <td className="num mono">
                        {rev !== null
                          ? `${formatInr(rev)}${useAlt && sens?.isHypothesizedYear ? '*' : ''}`
                          : '—'}
                      </td>
                      <td
                        className={`num mono ${
                          prof === null
                            ? ''
                            : prof < 0
                              ? 'val-loss'
                              : 'val-profit'
                        }`}
                      >
                        {prof !== null ? formatInr(prof) : '—'}
                      </td>
                      <td className="num mono">
                        {row.profitMarginPct !== null
                          ? `${row.profitMarginPct.toFixed(2)}%`
                          : '—'}
                      </td>
                      <td
                        className="num mono"
                        style={{
                          color:
                            !useAlt && row.yoyDistortedByDataQuality
                              ? 'var(--amber-text)'
                              : undefined,
                        }}
                      >
                        {yoy !== null
                          ? `${yoy >= 0 ? '+' : ''}${yoy}%${!useAlt && row.yoyDistortedByDataQuality ? '*' : ''}`
                          : '—'}
                      </td>
                      <td>{profitLabel}</td>
                      <td>
                        {isMissing ? (
                          <Badge variant="neutral">Missing</Badge>
                        ) : row.hasUnitAnomaly ? (
                          <Badge variant="amber">
                            {useAlt ? `Alt: ${row.suspectedUnit}*` : 'Unit flag*'}
                          </Badge>
                        ) : row.hasRevision ? (
                          <Badge variant="teal">
                            Revised ({row.revisionImpact?.originalFilingId} kept)
                          </Badge>
                        ) : row.status === 'loss' ? (
                          <Badge variant="neutral">Loss year</Badge>
                        ) : (
                          <Badge variant="navy">Filed</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="fin-table-foot">
            One-year YoY growth is withheld across missing FY{' '}
            {summary.missingYears.join(', ')}. Profit % changes are withheld on
            loss-to-profit and profit-to-loss turns. Cumulative literal total
            across reported years: {formatInr(summary.cumulativeRevenueInr)}{' '}
            revenue, {formatInr(summary.cumulativeProfitInr)} profit (
            {summary.cumulativeMarginPct?.toFixed(2)}% margin)
            {summary.cumulativeIncludesFlaggedData
              ? ' — includes flagged FY 2023-24 literal figures.'
              : '.'}
          </p>
        </div>
      </section>

      {/* Plain-English Insights */}
      <section className="fin-section" aria-labelledby="insights-heading">
        <div className="fin-section__head">
          <h2 id="insights-heading" className="fin-section__title">
            Key Business Insights
          </h2>
          <span className="fin-section__meta">
            {insights.length} filing-grounded findings
          </span>
        </div>

        <div className="insights-grid">
          {insights.map((ins) => (
            <article
              key={ins.id}
              className={`insight-card insight-card--${ins.tone}`}
            >
              <div className="insight-card__top">
                <Badge
                  variant={
                    ins.tone === 'positive'
                      ? 'teal'
                      : ins.tone === 'caution'
                        ? 'amber'
                        : 'neutral'
                  }
                >
                  {ins.category.replace('-', ' ')}
                </Badge>
                <span className="insight-card__refs">
                  {ins.filingIds.join(', ')}
                </span>
              </div>
              <h3 className="insight-card__title">{ins.headline}</h3>
              <p className="insight-card__text">{ins.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
