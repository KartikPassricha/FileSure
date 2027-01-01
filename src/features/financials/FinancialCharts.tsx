import { useState } from 'react';
import { formatInrCompact } from '../../data';
import type { FinancialYearMetrics, UnitSensitivityRow } from './analysis';

interface ChartPoint {
  fy: string;
  shortFy: string;
  filingId: string | null;
  status: FinancialYearMetrics['status'];
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  yoyPct: number | null;
  yoyNote: string;
  isFlagged: boolean;
  isHypothesized: boolean;
  hasRevision: boolean;
}

function buildChartPoints(
  yearlyMetrics: readonly FinancialYearMetrics[],
  unitSensitivity: readonly UnitSensitivityRow[],
  mode: 'literal' | 'sensitivity'
): ChartPoint[] {
  const sensMap = new Map(unitSensitivity.map((r) => [r.financialYear, r]));

  return yearlyMetrics.map((m) => {
    const sens = sensMap.get(m.financialYear);
    const useAlt = mode === 'sensitivity' && Boolean(sens);
    const rev = useAlt ? sens!.revenueInr : m.revenueInr;
    const prof = useAlt ? sens!.profitInr : m.profitInr;
    const margin = useAlt ? sens!.profitMarginPct : m.profitMarginPct;
    const yoy = useAlt ? sens!.hypothesizedRevenueYoYPct : m.revenueYoYPct;

    let yoyNote = '—';
    if (m.status === 'missing') {
      yoyNote = 'Missing Accounts filing';
    } else if (m.yoyStatus === 'first-year') {
      yoyNote = 'Baseline reported year';
    } else if (m.yoyStatus === 'missing-prior-year') {
      yoyNote = m.spanComparison
        ? `Prior FY missing (${m.spanComparison.yearsElapsed}-yr Δ +${m.spanComparison.revenueChangePct}%)`
        : 'Prior FY missing';
    } else if (useAlt && sens) {
      yoyNote = `Est. ${yoy !== null && yoy >= 0 ? '+' : ''}${yoy}% (unverified crores basis)`;
    } else if (m.yoyDistortedByDataQuality) {
      yoyNote = `Literal ${yoy !== null && yoy >= 0 ? '+' : ''}${yoy}% (skewed by unit flag)`;
    } else if (yoy !== null) {
      yoyNote = `${yoy >= 0 ? '+' : ''}${yoy}% vs. FY ${m.priorFinancialYear}`;
    }

    return {
      fy: m.financialYear,
      shortFy: `'${m.financialYear.slice(2, 4)}–${m.financialYear.slice(5)}`,
      filingId: m.filingId,
      status: m.status,
      revenueInr: rev,
      profitInr: prof,
      marginPct: margin,
      yoyPct: yoy,
      yoyNote,
      isFlagged: m.hasUnitAnomaly,
      isHypothesized: Boolean(useAlt && sens?.isHypothesizedYear),
      hasRevision: m.hasRevision,
    };
  });
}

function formatAxisInr(value: number): string {
  if (value === 0) return '₹0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10_000_000) {
    const cr = abs / 10_000_000;
    return `${sign}₹${Number.isInteger(cr) ? cr : cr.toFixed(1)}Cr`;
  }
  return `${sign}₹${Math.round(abs / 100_000)}L`;
}

export function RevenueProfitChart({
  yearlyMetrics,
  unitSensitivity,
  mode,
}: {
  yearlyMetrics: readonly FinancialYearMetrics[];
  unitSensitivity: readonly UnitSensitivityRow[];
  mode: 'literal' | 'sensitivity';
}) {
  const points = buildChartPoints(yearlyMetrics, unitSensitivity, mode);
  const defaultIdx = points.length - 1;
  const [activeIdx, setActiveIdx] = useState<number>(defaultIdx);
  const active = points[activeIdx] ?? points[defaultIdx];

  // Geometry
  const W = 740;
  const H = 290;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yMin = -10_000_000; // -₹1 Cr accommodates negative profit (-₹22.6 L) cleanly
  const yMax = 120_000_000; // ₹12 Cr covers peak ₹11.25 Cr with headroom
  const yRange = yMax - yMin;
  const yPos = (val: number) => padT + ((yMax - val) / yRange) * plotH;
  const zeroY = yPos(0);

  const ticks = [120_000_000, 90_000_000, 60_000_000, 30_000_000, 0];
  const slotW = plotW / points.length;
  const barW = Math.min(22, slotW * 0.3);

  return (
    <div className="chart-card">
      <div className="chart-card__head">
        <div>
          <h3 className="chart-card__title">Revenue &amp; Net Profit / Loss</h3>
          <p className="chart-card__sub">
            Normalized INR across all {points.length} FY slots · hover or tap any year
          </p>
        </div>
        <div className="chart-legend">
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--navy" aria-hidden="true" />
            Revenue
          </span>
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--teal" aria-hidden="true" />
            Profit
          </span>
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--loss" aria-hidden="true" />
            Loss
          </span>
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--alt" aria-hidden="true" />
            {mode === 'sensitivity' ? 'Alt unit*' : 'Flagged*'}
          </span>
        </div>
      </div>

      {/* Responsive fixed readout bar — zero clipped tooltips on mobile */}
      {active && (
        <div className="chart-readout" aria-live="polite">
          <span className="chart-readout__fy">
            FY {active.fy}
            {active.filingId ? ` · ${active.filingId}` : ''}
          </span>
          {active.status === 'missing' ? (
            <span className="chart-readout__muted">
              No Accounts filing recorded for this year
            </span>
          ) : (
            <span className="chart-readout__stats">
              <span>
                Rev:{' '}
                <strong>
                  {active.revenueInr !== null
                    ? `${formatInrCompact(active.revenueInr)}${active.isFlagged ? '*' : ''}`
                    : '—'}
                </strong>
              </span>
              <span>
                {active.profitInr !== null && active.profitInr < 0
                  ? 'Loss: '
                  : 'Profit: '}
                <strong
                  style={{
                    color:
                      active.profitInr !== null && active.profitInr < 0
                        ? '#9b2c2c'
                        : 'var(--teal-700)',
                  }}
                >
                  {active.profitInr !== null
                    ? formatInrCompact(Math.abs(active.profitInr))
                    : '—'}
                </strong>
              </span>
              <span>
                Margin:{' '}
                <strong>
                  {active.marginPct !== null
                    ? `${active.marginPct.toFixed(2)}%`
                    : '—'}
                </strong>
              </span>
              <span className="chart-readout__note">{active.yoyNote}</span>
            </span>
          )}
        </div>
      )}

      <div className="chart-scroll">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Bar chart showing normalized INR revenue and profit or loss by financial year from 2016-17 to 2024-25"
        >
          {/* Horizontal gridlines */}
          {ticks.map((tick) => {
            const y = yPos(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke={isZero ? '#94a3b8' : '#e6edf4'}
                  strokeWidth={isZero ? 1.2 : 1}
                  strokeDasharray={isZero ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="chart-axis-text"
                >
                  {formatAxisInr(tick)}
                </text>
              </g>
            );
          })}

          {/* Year slots */}
          {points.map((pt, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const isActive = idx === activeIdx;

            return (
              <g
                key={pt.fy}
                className="chart-slot"
                tabIndex={0}
                role="button"
                aria-label={`Inspect FY ${pt.fy}: ${
                  pt.status === 'missing'
                    ? 'missing filing'
                    : `revenue ${pt.revenueInr !== null ? formatInrCompact(pt.revenueInr) : 'n/a'}, profit ${pt.profitInr !== null ? formatInrCompact(pt.profitInr) : 'n/a'}`
                }`}
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveIdx(idx);
                  }
                }}
              >
                {/* Hover highlight column */}
                <rect
                  x={padL + slotW * idx + 3}
                  y={padT - 4}
                  width={slotW - 6}
                  height={plotH + 8}
                  rx={5}
                  fill={isActive ? 'rgba(13, 148, 136, 0.065)' : 'transparent'}
                />

                {pt.status === 'missing' ? (
                  <g>
                    <rect
                      x={cx - barW}
                      y={zeroY - 46}
                      width={barW * 2}
                      height={46}
                      rx={3}
                      fill="none"
                      stroke="#cbd5e1"
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={cx}
                      y={zeroY - 20}
                      textAnchor="middle"
                      className="chart-missing-label"
                    >
                      N/A
                    </text>
                  </g>
                ) : (
                  <g>
                    {/* Revenue bar */}
                    {pt.revenueInr !== null && (
                      <rect
                        x={cx - barW - 2}
                        y={Math.min(yPos(pt.revenueInr), zeroY)}
                        width={barW}
                        height={Math.max(
                          2.5,
                          Math.abs(zeroY - yPos(pt.revenueInr))
                        )}
                        rx={2.5}
                        fill={
                          pt.isHypothesized
                            ? '#fef3c7'
                            : pt.isFlagged
                              ? '#b45309'
                              : '#0e2038'
                        }
                        stroke={pt.isHypothesized ? '#b45309' : undefined}
                        strokeWidth={pt.isHypothesized ? 1.4 : undefined}
                        strokeDasharray={pt.isHypothesized ? '3 2' : undefined}
                      />
                    )}

                    {/* Profit / Loss bar */}
                    {pt.profitInr !== null && (
                      <rect
                        x={cx + 2}
                        y={Math.min(yPos(pt.profitInr), zeroY)}
                        width={barW}
                        height={Math.max(
                          2.5,
                          Math.abs(zeroY - yPos(pt.profitInr))
                        )}
                        rx={2.5}
                        fill={
                          pt.profitInr < 0
                            ? '#b91c1c'
                            : pt.isHypothesized
                              ? '#ccfbf1'
                              : '#0d9488'
                        }
                        stroke={pt.isHypothesized ? '#0f766e' : undefined}
                        strokeWidth={pt.isHypothesized ? 1.3 : undefined}
                        strokeDasharray={pt.isHypothesized ? '3 2' : undefined}
                      />
                    )}

                    {/* Subtle top marker for flagged/revised */}
                    {(pt.isFlagged || pt.hasRevision) && (
                      <text
                        x={cx}
                        y={
                          Math.min(
                            yPos(pt.revenueInr ?? 0),
                            zeroY - 12
                          ) - 5
                        }
                        textAnchor="middle"
                        className={
                          pt.isFlagged
                            ? 'chart-tag chart-tag--amber'
                            : 'chart-tag chart-tag--teal'
                        }
                      >
                        {pt.isFlagged ? (pt.isHypothesized ? 'Alt*' : '*') : 'Rev'}
                      </text>
                    )}
                  </g>
                )}

                {/* X-axis FY label */}
                <text
                  x={cx}
                  y={H - 14}
                  textAnchor="middle"
                  className={`chart-axis-text ${isActive ? 'chart-axis-text--active' : ''}`}
                >
                  {pt.shortFy}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function MarginTrendChart({
  yearlyMetrics,
}: {
  yearlyMetrics: readonly FinancialYearMetrics[];
}) {
  const defaultIdx = yearlyMetrics.length - 1;
  const [activeIdx, setActiveIdx] = useState<number>(defaultIdx);
  const active = yearlyMetrics[activeIdx] ?? yearlyMetrics[defaultIdx];

  const W = 740;
  const H = 225;
  const padL = 54;
  const padR = 20;
  const padT = 20;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yMin = -20;
  const yMax = 12;
  const yPos = (val: number) => padT + ((yMax - val) / (yMax - yMin)) * plotH;
  const zeroY = yPos(0);
  const ticks = [10, 5, 0, -10, -20];

  const slotW = plotW / yearlyMetrics.length;
  const xPos = (idx: number) => padL + slotW * idx + slotW / 2;

  // Build separate path segments broken explicitly across missing FY 2020-21.
  const segments: string[] = [];
  let currentSegment: string[] = [];
  yearlyMetrics.forEach((m, idx) => {
    if (m.status === 'missing' || m.profitMarginPct === null) {
      if (currentSegment.length > 0) {
        segments.push(currentSegment.join(' '));
        currentSegment = [];
      }
      return;
    }
    const cmd = currentSegment.length === 0 ? 'M' : 'L';
    currentSegment.push(`${cmd} ${xPos(idx).toFixed(1)} ${yPos(m.profitMarginPct).toFixed(1)}`);
  });
  if (currentSegment.length > 0) {
    segments.push(currentSegment.join(' '));
  }

  return (
    <div className="chart-card">
      <div className="chart-card__head">
        <div>
          <h3 className="chart-card__title">Net Profit Margin (%)</h3>
          <p className="chart-card__sub">
            Unit-invariant ratio (profit ÷ revenue) · line intentionally breaks across missing FY 2020-21
          </p>
        </div>
        <div className="chart-legend">
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--teal" aria-hidden="true" />
            Positive margin
          </span>
          <span className="chart-legend__item">
            <span className="chart-swatch chart-swatch--loss" aria-hidden="true" />
            Negative margin
          </span>
        </div>
      </div>

      {active && (
        <div className="chart-readout" aria-live="polite">
          <span className="chart-readout__fy">
            FY {active.financialYear}
            {active.filingId ? ` · ${active.filingId}` : ''}
          </span>
          {active.status === 'missing' ? (
            <span className="chart-readout__muted">
              Missing filing — line not interpolated
            </span>
          ) : (
            <span className="chart-readout__stats">
              <span>
                Margin:{' '}
                <strong
                  style={{
                    color:
                      (active.profitMarginPct ?? 0) < 0
                        ? '#9b2c2c'
                        : 'var(--teal-700)',
                  }}
                >
                  {active.profitMarginPct !== null
                    ? `${active.profitMarginPct.toFixed(2)}%`
                    : '—'}
                </strong>
              </span>
              <span>
                Kept per ₹100:{' '}
                <strong>
                  {active.profitPer100Revenue !== null
                    ? `${active.profitPer100Revenue < 0 ? '-' : ''}₹${Math.abs(active.profitPer100Revenue).toFixed(2)}`
                    : '—'}
                </strong>
              </span>
              {active.marginDeltaPp !== null && (
                <span className="chart-readout__note">
                  {active.marginDeltaPp >= 0 ? '+' : ''}
                  {active.marginDeltaPp.toFixed(2)} pp vs. FY{' '}
                  {active.priorFinancialYear}
                </span>
              )}
            </span>
          )}
        </div>
      )}

      <div className="chart-scroll">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Line chart of net profit margin percentage by financial year, broken across missing year 2020-21"
        >
          {ticks.map((tick) => {
            const y = yPos(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke={isZero ? '#94a3b8' : '#e6edf4'}
                  strokeWidth={isZero ? 1.25 : 1}
                  strokeDasharray={isZero ? '4 3' : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="chart-axis-text"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {segments.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="#0e2038"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {yearlyMetrics.map((m, idx) => {
            const cx = xPos(idx);
            const isActive = idx === activeIdx;
            const cy =
              m.profitMarginPct !== null ? yPos(m.profitMarginPct) : zeroY;

            return (
              <g
                key={m.financialYear}
                className="chart-slot"
                tabIndex={0}
                role="button"
                aria-label={`Inspect FY ${m.financialYear} margin: ${
                  m.profitMarginPct !== null
                    ? `${m.profitMarginPct.toFixed(2)}%`
                    : 'missing'
                }`}
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveIdx(idx);
                  }
                }}
              >
                <rect
                  x={padL + slotW * idx + 3}
                  y={padT - 6}
                  width={slotW - 6}
                  height={plotH + 10}
                  rx={5}
                  fill={isActive ? 'rgba(13, 148, 136, 0.065)' : 'transparent'}
                />

                {m.status === 'missing' ? (
                  <text
                    x={cx}
                    y={zeroY - 8}
                    textAnchor="middle"
                    className="chart-missing-label"
                  >
                    gap
                  </text>
                ) : (
                  <g>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isActive ? 6 : 4.5}
                      fill={
                        (m.profitMarginPct ?? 0) < 0 ? '#b91c1c' : '#0d9488'
                      }
                      stroke={m.hasUnitAnomaly ? '#b45309' : '#ffffff'}
                      strokeWidth={m.hasUnitAnomaly ? 2.5 : 2}
                    />
                    <text
                      x={cx}
                      y={(m.profitMarginPct ?? 0) < 0 ? cy + 17 : cy - 11}
                      textAnchor="middle"
                      className="chart-value-label"
                    >
                      {m.profitMarginPct !== null
                        ? `${m.profitMarginPct.toFixed(1)}%`
                        : ''}
                    </text>
                  </g>
                )}

                <text
                  x={cx}
                  y={H - 12}
                  textAnchor="middle"
                  className={`chart-axis-text ${isActive ? 'chart-axis-text--active' : ''}`}
                >
                  '{m.financialYear.slice(2, 4)}–{m.financialYear.slice(5)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
