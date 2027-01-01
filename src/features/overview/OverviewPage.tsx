import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  FileText,
  History,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { formatInrCompact, processedDataset } from '../../data';
import type { ViewId } from '../../types/navigation';
import { financialAnalysis } from '../financials/analysis';
import { overviewData } from './overviewData';
import './overview.css';

interface OverviewPageProps {
  onNavigate: (viewId: ViewId) => void;
}

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const { stats } = processedDataset;
  const { yearlyMetrics } = financialAnalysis;

  const sectionLinks = [
    {
      id: 'financials' as ViewId,
      icon: TrendingUp,
      title: 'Financials',
      stat: `${stats.reportedAccountsYears}/${stats.totalFinancialYearsInSpan} FY`,
      desc: 'Interactive INR charts, profit margin trend, sensitivity toggle, and key insights.',
    },
    {
      id: 'timeline' as ViewId,
      icon: History,
      title: 'Company Timeline',
      stat: `${stats.activeRecordCount} events`,
      desc: 'Date-ordered history covering equity, debt, board changes, and audit copies.',
    },
    {
      id: 'data-quality' as ViewId,
      icon: ShieldCheck,
      title: 'Data Quality',
      stat: `${stats.issueCountTotal} flags`,
      desc: `${stats.issuesBySeverity.high} high-priority flags, continuity matrix, and expandable audit sheets.`,
    },
    {
      id: 'filings' as ViewId,
      icon: FileText,
      title: 'Source Filings',
      stat: `${stats.rawRecordCount} records`,
      desc: 'Searchable archive with original JSON inspection backed by filings.json.',
    },
  ];

  return (
    <div className="brief">
      {/* Masthead & Integrated Entity Metadata Strip */}
      <section className="brief-masthead" aria-labelledby="entity-title">
        <div className="brief-masthead__top">
          <div>
            <p className="brief-masthead__eyebrow">
              <span>Company Brief</span>
              <span className="brief-masthead__eyebrow-sep" aria-hidden="true">
                ·
              </span>
              <span className="brief-masthead__eyebrow-muted">
                {overviewData.entityType}
              </span>
              <span className="brief-masthead__eyebrow-sep" aria-hidden="true">
                ·
              </span>
              <span className="brief-masthead__eyebrow-muted">
                Normalized INR
              </span>
            </p>
            <h1 id="entity-title" className="brief-masthead__title">
              {overviewData.company}
            </h1>
            <p className="brief-masthead__subtitle">
              Corporate intelligence brief synthesized from{' '}
              <span className="tabular">{overviewData.totalFilings}</span> source
              filings spanning{' '}
              <span className="tabular">
                {financialAnalysis.summary.spanStartFy}
              </span>{' '}
              to{' '}
              <span className="tabular">
                {financialAnalysis.summary.spanEndFy}
              </span>
              .
            </p>
          </div>

          <div className="brief-masthead__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onNavigate('data-quality')}
            >
              <AlertTriangle
                size={14}
                strokeWidth={1.85}
                style={{ color: 'var(--amber-text)' }}
                aria-hidden="true"
              />
              <span>
                {overviewData.highSeverityCount} High-Priority Flags
              </span>
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onNavigate('financials')}
            >
              <span>Financials</span>
              <ArrowRight size={14} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </div>

        <dl className="entity-ledger" aria-label="Company profile metadata">
          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Incorporated</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.incorporationDateLabel}
            </dd>
            <dd className="entity-ledger__sub mono">
              {overviewData.incorporationDateIso ?? '—'}
            </dd>
          </div>

          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Registered Capital</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.registeredCapitalLabel}
            </dd>
            <dd className="entity-ledger__sub">At incorporation</dd>
          </div>

          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Total Filings</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.totalFilings} records
            </dd>
            <dd className="entity-ledger__sub tabular">
              {overviewData.activeFilings} active · {overviewData.duplicateFilings}{' '}
              dup · {overviewData.supersededFilings} rev
            </dd>
          </div>

          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Latest FY</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.latestFy}
            </dd>
            <dd className="entity-ledger__sub">
              {overviewData.latestFyFiledLabel}
            </dd>
          </div>

          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Active Directors</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.activeDirectors.length}
            </dd>
            <dd className="entity-ledger__sub">
              {overviewData.activeDirectors.join(', ')}
            </dd>
          </div>

          <div className="entity-ledger__item">
            <dt className="entity-ledger__label">Shareholders</dt>
            <dd className="entity-ledger__value tabular">
              {overviewData.latestShareholders ?? '—'}
            </dd>
            <dd className="entity-ledger__sub">
              {overviewData.latestShareholdersFy
                ? `As of ${overviewData.latestShareholdersFy}`
                : 'No annual return'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Unified Financial Highlights Band */}
      <section className="highlights-panel" aria-label="Latest financial highlights">
        <div className="highlights-panel__bar">
          <h2 className="highlights-panel__heading">
            {overviewData.latestFy} Financial Highlights
          </h2>
          <span className="highlights-panel__basis">
            Normalized INR · Literal basis · {overviewData.latestFilingId}
          </span>
        </div>

        <div className="highlights-grid">
          <div className="highlight-metric">
            <span className="highlight-metric__label">Latest Revenue</span>
            <span className="highlight-metric__value tabular">
              {overviewData.latestRevenueCompact}
            </span>
            <span className="highlight-metric__sub tabular">
              {overviewData.latestRevenueFull} · Peak reported year
            </span>
          </div>

          <div className="highlight-metric">
            <span className="highlight-metric__label">Latest Profit</span>
            <span className="highlight-metric__value highlight-metric__value--teal tabular">
              {overviewData.latestProfitCompact}
            </span>
            <span className="highlight-metric__sub tabular">
              {overviewData.latestProfitFull} ·{' '}
              {overviewData.profitableYearsSummary}
            </span>
          </div>

          <div className="highlight-metric">
            <span className="highlight-metric__label">Profit Margin</span>
            <span className="highlight-metric__value tabular">
              {overviewData.latestMarginLabel}
            </span>
            <span className="highlight-metric__sub tabular">
              {overviewData.latestMarginDeltaLabel}
            </span>
          </div>

          <div className="highlight-metric">
            <span className="highlight-metric__label">Revenue Growth</span>
            <span className="highlight-metric__value tabular">
              {overviewData.cagrLabel}
            </span>
            <span className="highlight-metric__sub tabular">
              {overviewData.cagrDetail}
            </span>
            <button
              type="button"
              className="highlight-metric__caveat"
              onClick={() => onNavigate('data-quality')}
            >
              <span>{overviewData.yoyCaveatLabel}</span>
              <ChevronRight size={12} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Editorial Two-Column Tearsheet */}
      <div className="brief-columns">
        {/* Left: Executive Summary + Reported Financial Arc Table */}
        <div className="brief-main">
          <section className="section-block" aria-labelledby="exec-summary-heading">
            <div className="section-head">
              <h2 id="exec-summary-heading" className="section-head__title">
                Executive Summary
              </h2>
              <Badge variant="navy">Filing-grounded</Badge>
            </div>

            <div className="exec-prose">
              {overviewData.executiveParagraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </section>

          <section className="section-block" aria-labelledby="arc-heading">
            <div className="section-head">
              <h2 id="arc-heading" className="section-head__title">
                Reported Financial Trajectory
              </h2>
              <button
                type="button"
                className="section-head__link"
                onClick={() => onNavigate('financials')}
              >
                <span>Open Financials</span>
                <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="ledger-wrap">
              <div className="ledger-scroll">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th scope="col">FY</th>
                      <th scope="col" className="num">
                        Revenue
                      </th>
                      <th scope="col" className="num">
                        Profit / Loss
                      </th>
                      <th scope="col" className="num">
                        Margin
                      </th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearlyMetrics.map((row) => {
                      const isMissing = row.status === 'missing';
                      const isLatest =
                        row.financialYear ===
                        financialAnalysis.summary.spanEndFy;
                      const profitClass =
                        row.profitInr === null
                          ? 'val-muted'
                          : row.profitInr < 0
                            ? 'val-loss'
                            : 'val-profit';

                      return (
                        <tr
                          key={row.financialYear}
                          className={
                            isMissing
                              ? 'row--missing'
                              : isLatest
                                ? 'row--latest'
                                : undefined
                          }
                        >
                          <td className="fy-cell">{row.financialYear}</td>
                          <td className="num">
                            {row.revenueInr !== null
                              ? `${formatInrCompact(row.revenueInr)}${row.hasUnitAnomaly ? '*' : ''}`
                              : '—'}
                          </td>
                          <td className={`num ${profitClass}`}>
                            {row.profitInr !== null
                              ? formatInrCompact(row.profitInr)
                              : '—'}
                          </td>
                          <td className="num">
                            {row.profitMarginPct !== null
                              ? `${row.profitMarginPct.toFixed(2)}%`
                              : '—'}
                          </td>
                          <td>
                            {isMissing ? (
                              <Badge variant="neutral">Missing</Badge>
                            ) : row.hasUnitAnomaly ? (
                              <Badge variant="amber">Unit flag*</Badge>
                            ) : row.hasRevision ? (
                              <Badge variant="teal">Revised</Badge>
                            ) : row.status === 'loss' ? (
                              <Badge variant="neutral">Loss</Badge>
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
              <p className="ledger-footnote">
                All figures converted literally to INR.
                {overviewData.unitAnomalyYear && overviewData.unitAnomalyFilingId && (
                  <>
                    {' '}*FY {overviewData.unitAnomalyYear} (
                    {overviewData.unitAnomalyFilingId}) is flagged for suspected
                    unit mislabeling (if crores: {overviewData.unitAnomalyHypRev}{' '}
                    revenue).
                  </>
                )}{' '}
                Revised filings replace originals in active rows while preserving
                superseded statements in Source Filings.
              </p>
            </div>
          </section>
        </div>

        {/* Right: Milestones, Data Quality Snapshot & Governance */}
        <aside className="brief-aside" aria-label="Entity highlights and flags">
          <section className="section-block" aria-labelledby="milestones-heading">
            <div className="section-head">
              <h2 id="milestones-heading" className="section-head__title">
                Key Developments
              </h2>
              <button
                type="button"
                className="section-head__link"
                onClick={() => onNavigate('timeline')}
              >
                <span>Timeline</span>
                <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <ol className="digest-list">
              {overviewData.milestones.map((item) => (
                <li key={`${item.dateLabel}-${item.filingRef}`} className="digest-item">
                  <span className="digest-item__date">{item.dateLabel}</span>
                  <div>
                    <p className="digest-item__title">
                      <span>{item.title}</span>
                      {item.isFlagged && (
                        <Badge variant="amber">Date conflict</Badge>
                      )}
                    </p>
                    <p className="digest-item__detail">{item.detail}</p>
                    <p className="digest-item__ref">Ref: {item.filingRef}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="section-block" aria-labelledby="dq-heading">
            <div className="section-head">
              <h2 id="dq-heading" className="section-head__title">
                Data Quality Brief
              </h2>
              <button
                type="button"
                className="section-head__link"
                onClick={() => onNavigate('data-quality')}
              >
                <span>All {overviewData.totalIssueCount}</span>
                <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="dq-summary-bar" aria-label="Issues by severity">
              <div className="dq-summary-cell">
                <span className="dq-summary-cell__count dq-summary-cell__count--high">
                  {overviewData.highSeverityCount}
                </span>
                <span className="dq-summary-cell__label">High</span>
              </div>
              <div className="dq-summary-cell">
                <span className="dq-summary-cell__count dq-summary-cell__count--medium">
                  {overviewData.mediumSeverityCount}
                </span>
                <span className="dq-summary-cell__label">Medium</span>
              </div>
              <div className="dq-summary-cell">
                <span className="dq-summary-cell__count">
                  {overviewData.lowSeverityCount}
                </span>
                <span className="dq-summary-cell__label">Low</span>
              </div>
              <div className="dq-summary-cell">
                <span className="dq-summary-cell__count">
                  {overviewData.infoSeverityCount}
                </span>
                <span className="dq-summary-cell__label">Info</span>
              </div>
            </div>

            <div className="dq-flags">
              {overviewData.highPriorityIssues.map((issue) => (
                <div key={issue.id} className="dq-flag-row">
                  <div className="dq-flag-row__top">
                    <p className="dq-flag-row__title">{issue.title}</p>
                    <span className="dq-flag-row__id">{issue.id}</span>
                  </div>
                  <p className="dq-flag-row__detail">{issue.summary}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="section-block" aria-labelledby="gov-heading">
            <div className="section-head">
              <h2 id="gov-heading" className="section-head__title">
                Governance & Ownership
              </h2>
              <button
                type="button"
                className="section-head__link"
                onClick={() => onNavigate('corporate')}
              >
                <span>Corporate Info</span>
                <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <dl className="mini-dl">
              <div className="mini-dl__row">
                <dt className="mini-dl__term">Current Directors</dt>
                <dd className="mini-dl__val">
                  {overviewData.activeDirectors.join(', ')}
                </dd>
              </div>
              <div className="mini-dl__row">
                <dt className="mini-dl__term">Former Directors</dt>
                <dd className="mini-dl__val">
                  {overviewData.resignedDirectors.length > 0
                    ? overviewData.resignedDirectors.join(', ')
                    : 'None recorded'}
                </dd>
              </div>
              <div className="mini-dl__row">
                <dt className="mini-dl__term">Latest Shareholders</dt>
                <dd className="mini-dl__val tabular">
                  {overviewData.latestShareholders ?? '—'} (
                  {overviewData.latestShareholdersFy ?? 'n/a'})
                </dd>
              </div>
              <div className="mini-dl__row">
                <dt className="mini-dl__term">Missing Annual Returns</dt>
                <dd className="mini-dl__val tabular">
                  {overviewData.missingAnnualReturnsCount} of{' '}
                  {stats.totalFinancialYearsInSpan} FY
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {/* Bottom Workspace Navigation Index */}
      <section className="workspace-index" aria-labelledby="explore-heading">
        <h2 id="explore-heading" className="workspace-index__eyebrow">
          Explore Analysis Sections
        </h2>

        <div className="workspace-index__grid">
          {sectionLinks.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.id}
                type="button"
                className="index-link"
                onClick={() => onNavigate(section.id)}
              >
                <div>
                  <div className="index-link__top">
                    <Icon
                      size={18}
                      strokeWidth={1.75}
                      className="index-link__icon"
                      aria-hidden="true"
                    />
                    <Badge variant="neutral">{section.stat}</Badge>
                  </div>
                  <h3 className="index-link__title">{section.title}</h3>
                  <p className="index-link__desc">{section.desc}</p>
                </div>

                <span className="index-link__cta">
                  <span>Open section</span>
                  <ArrowRight
                    size={13}
                    strokeWidth={2}
                    className="index-link__arrow"
                    aria-hidden="true"
                  />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
