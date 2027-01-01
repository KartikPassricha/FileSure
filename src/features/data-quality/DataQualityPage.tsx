import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PageHeader } from '../../components/ui/PageHeader';
import { processedDataset } from '../../data';
import type { IssueCategory, IssueSeverity } from '../../types/processing';
import { dataQualityAudit, type AuditFinding } from './dataQualityData';
import './dataQuality.css';

type ResolutionFilter = 'all' | 'review' | 'auto';
type SeverityFilter = 'all' | IssueSeverity;

function FindingCard({
  finding,
  isExpanded,
  onToggle,
}: {
  finding: AuditFinding;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const detailId = `dq-detail-${finding.id}`;

  return (
    <article
      className={`dq-card dq-card--${finding.severity} ${isExpanded ? 'dq-card--expanded' : ''}`}
    >
      <button
        type="button"
        className="dq-card__trigger"
        aria-expanded={isExpanded}
        aria-controls={detailId}
        onClick={onToggle}
      >
        <div className="dq-card__main">
          <div className="dq-card__meta-row">
            <span className="dq-card__id">{finding.id}</span>
            <span className={`sev-pill sev-pill--${finding.severity}`}>
              {finding.severityLabel}
            </span>
            <Badge variant={finding.requiresReview ? 'amber' : 'teal'}>
              {finding.resolutionLabel}
            </Badge>
            <span className="dq-card__category">{finding.categoryLabel}</span>
          </div>

          <h3 className="dq-card__title">{finding.title}</h3>
          <p className="dq-card__summary">{finding.plainEnglishSummary}</p>

          {(finding.affectedFilingIds.length > 0 ||
            finding.affectedFinancialYears.length > 0) && (
            <div className="dq-card__refs">
              {finding.affectedFilingIds.length > 0 && (
                <span className="dq-ref-pill">
                  {finding.affectedFilingIds.length <= 4
                    ? finding.affectedFilingIds.join(', ')
                    : `${finding.affectedFilingIds.length} Accounts filings`}
                </span>
              )}
              {finding.affectedFinancialYears.length > 0 && (
                <span className="dq-ref-pill">
                  {finding.affectedFinancialYears.length <= 3
                    ? `FY ${finding.affectedFinancialYears.join(', ')}`
                    : `${finding.affectedFinancialYears.length} financial years`}
                </span>
              )}
            </div>
          )}
        </div>

        <ChevronDown
          size={17}
          strokeWidth={1.85}
          className="dq-card__chevron"
          aria-hidden="true"
        />
      </button>

      {isExpanded && (
        <div id={detailId} className="dq-detail">
          <div className="dq-detail__two-col">
            <div className="dq-box">
              <p className="dq-box__label">What Happened</p>
              <p className="dq-box__text">{finding.description}</p>
            </div>
            <div className="dq-box">
              <p className="dq-box__label">How FileSure Handled It</p>
              <p className="dq-box__text">{finding.handling}</p>
            </div>
          </div>

          {finding.evidenceTable && (
            <div className="dq-table-wrap">
              <p className="dq-table-caption">
                {finding.evidenceTable.caption}
              </p>
              <div className="dq-table-scroll">
                <table className="dq-table">
                  <thead>
                    <tr>
                      {finding.evidenceTable.headers.map((header) => (
                        <th key={header} scope="col">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {finding.evidenceTable.rows.map((row) => (
                      <tr
                        key={row.label}
                        className={
                          row.tone && row.tone !== 'default'
                            ? `ev-${row.tone}`
                            : undefined
                        }
                      >
                        <td style={{ fontWeight: 500 }}>{row.label}</td>
                        {row.values.map((val, idx) => (
                          <td key={idx} className="mono">
                            {val}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {finding.coverageYears && (
            <div className="dq-box">
              <p className="dq-box__label">
                Financial Year Presence ({finding.categoryLabel})
              </p>
              <div className="dq-fy-chips">
                {finding.coverageYears.map((item) => (
                  <span
                    key={item.fy}
                    className={`dq-fy-chip ${item.present ? 'dq-fy-chip--present' : 'dq-fy-chip--missing'}`}
                  >
                    {item.fy} · {item.present ? 'Present' : 'Missing'}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="dq-box">
            <p className="dq-box__label">
              Detection Rule · <span className="mono">{finding.code}</span>
            </p>
            <p className="dq-box__text">{finding.ruleExplanation}</p>
          </div>
        </div>
      )}
    </article>
  );
}

export function DataQualityPage() {
  const [resolutionFilter, setResolutionFilter] =
    useState<ResolutionFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IssueCategory>(
    'all'
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () =>
      new Set(
        dataQualityAudit.findings
          .filter((f) => f.severity === 'high')
          .map((f) => f.id)
      )
  );

  const filteredFindings = useMemo(() => {
    return dataQualityAudit.findings.filter((f) => {
      if (resolutionFilter === 'review' && !f.requiresReview) return false;
      if (resolutionFilter === 'auto' && f.requiresReview) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [resolutionFilter, severityFilter, categoryFilter]);

  const reviewGroup = useMemo(
    () => filteredFindings.filter((f) => f.requiresReview),
    [filteredFindings]
  );
  const autoGroup = useMemo(
    () => filteredFindings.filter((f) => !f.requiresReview),
    [filteredFindings]
  );

  const allExpanded =
    filteredFindings.length > 0 &&
    filteredFindings.every((f) => expandedIds.has(f.id));

  const toggleId = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredFindings.map((f) => f.id)));
    }
  };

  const { stats } = dataQualityAudit;

  const statusCellLabel = (status: 'reported' | 'revised' | 'flagged' | 'missing') => {
    switch (status) {
      case 'reported':
        return 'Filed';
      case 'revised':
        return 'Revised';
      case 'flagged':
        return 'Unit?';
      case 'missing':
        return 'Missing';
    }
  };

  return (
    <div className="dq-page">
      <PageHeader
        eyebrow="Financial Data Audit"
        title="Data Quality"
        subtitle={`Automated validation findings across all ${stats.rawRecordCount} filings for ${processedDataset.company}. Every anomaly is preserved transparently alongside how the pipeline handled it.`}
        actions={
          <Badge variant="amber" dot>
            {stats.reviewCount} need review
          </Badge>
        }
      />

      {/* Executive Audit Summary Strip */}
      <section className="dq-kpi-strip" aria-label="Audit summary metrics">
        <div className="dq-kpi">
          <span className="dq-kpi__label">Total Findings</span>
          <span className="dq-kpi__value">{stats.total}</span>
          <span className="dq-kpi__sub">
            {stats.highCount} high · {stats.mediumCount} medium ·{' '}
            {stats.lowCount} low · {stats.infoCount} info
          </span>
        </div>

        <div className="dq-kpi">
          <span className="dq-kpi__label">Manual Verification</span>
          <span className="dq-kpi__value dq-kpi__value--review">
            {stats.reviewCount}
          </span>
          <span className="dq-kpi__sub">
            Unresolved gaps or conflicts left untouched
          </span>
        </div>

        <div className="dq-kpi">
          <span className="dq-kpi__label">Auto-Handled</span>
          <span className="dq-kpi__value dq-kpi__value--auto">
            {stats.autoCount}
          </span>
          <span className="dq-kpi__sub">
            Normalized or ordered safely in audit layer
          </span>
        </div>

        <div className="dq-kpi">
          <span className="dq-kpi__label">Invalid Records</span>
          <span className="dq-kpi__value">{stats.invalidRecordCount}</span>
          <span className="dq-kpi__sub">
            Zero silent deletions across {stats.rawRecordCount} rows
          </span>
        </div>
      </section>

      {/* Filing Continuity Matrix */}
      <section className="coverage-panel" aria-labelledby="coverage-heading">
        <div className="coverage-panel__header">
          <h2 id="coverage-heading" className="coverage-panel__title">
            Filing Continuity Matrix (FY by FY)
          </h2>
          <div className="coverage-legend">
            <span className="coverage-legend__item">
              <span className="cov-swatch cov-swatch--reported" aria-hidden="true" />
              Filed
            </span>
            <span className="coverage-legend__item">
              <span className="cov-swatch cov-swatch--revised" aria-hidden="true" />
              Revised
            </span>
            <span className="coverage-legend__item">
              <span className="cov-swatch cov-swatch--flagged" aria-hidden="true" />
              Unit flagged
            </span>
            <span className="coverage-legend__item">
              <span className="cov-swatch cov-swatch--missing" aria-hidden="true" />
              Missing
            </span>
          </div>
        </div>

        <div className="coverage-scroll">
          <table className="coverage-table">
            <thead>
              <tr>
                <th scope="col">Filing Type</th>
                {dataQualityAudit.coverageRows.map((row) => (
                  <th key={row.fy} scope="col">
                    {row.fy}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Accounts</th>
                {dataQualityAudit.coverageRows.map((row) => (
                  <td key={row.fy}>
                    <span className={`cov-cell cov-cell--${row.accounts}`}>
                      {statusCellLabel(row.accounts)}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Annual Return</th>
                {dataQualityAudit.coverageRows.map((row) => (
                  <td key={row.fy}>
                    <span className={`cov-cell cov-cell--${row.annualReturn}`}>
                      {statusCellLabel(row.annualReturn)}
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="dq-toolbar" aria-label="Filter audit findings">
        <div className="dq-toolbar__row">
          <div className="dq-tabs" role="group" aria-label="Filter by resolution">
            {(
              [
                { id: 'all', label: 'All findings', count: stats.total },
                {
                  id: 'review',
                  label: 'Needs manual review',
                  count: stats.reviewCount,
                },
                {
                  id: 'auto',
                  label: 'Automatically handled',
                  count: stats.autoCount,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`dq-tab ${resolutionFilter === tab.id ? 'dq-tab--active' : ''}`}
                aria-pressed={resolutionFilter === tab.id}
                onClick={() => setResolutionFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="dq-tab__count">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="dq-toolbar__right">
            <select
              className="dq-select"
              aria-label="Filter by issue category"
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value as 'all' | IssueCategory)
              }
            >
              <option value="all">All categories ({stats.total})</option>
              {dataQualityAudit.categories.map((cat) => (
                <option key={cat.category} value={cat.category}>
                  {cat.label} ({cat.count})
                </option>
              ))}
            </select>

            <button
              type="button"
              className="dq-ghost-btn"
              onClick={handleToggleAll}
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          </div>
        </div>

        <div className="dq-toolbar__row">
          <div className="dq-sev-pills" role="group" aria-label="Filter by severity">
            {(
              [
                { id: 'all', label: 'All severities' },
                { id: 'high', label: `High (${stats.highCount})` },
                { id: 'medium', label: `Medium (${stats.mediumCount})` },
                { id: 'low', label: `Low (${stats.lowCount})` },
                { id: 'info', label: `Info (${stats.infoCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`dq-sev-pill ${severityFilter === pill.id ? 'dq-sev-pill--active' : ''}`}
                aria-pressed={severityFilter === pill.id}
                onClick={() => setSeverityFilter(pill.id)}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Audit Findings Register */}
      {filteredFindings.length === 0 ? (
        <div className="filter-empty">
          <p className="filter-empty__title">No matching audit findings</p>
          <p className="filter-empty__text">
            Clear severity, resolution, or category filters to inspect all{' '}
            {stats.total} live validation findings.
          </p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setResolutionFilter('all');
              setSeverityFilter('all');
              setCategoryFilter('all');
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="dq-sections">
          {reviewGroup.length > 0 && (
            <section className="dq-section" aria-labelledby="dq-review-heading">
              <div className="dq-section__head">
                <h2 id="dq-review-heading" className="dq-section__title">
                  <AlertCircle
                    size={17}
                    strokeWidth={1.9}
                    style={{ color: 'var(--amber-text)' }}
                    aria-hidden="true"
                  />
                  <span>Needs Manual Verification ({reviewGroup.length})</span>
                </h2>
                <span className="dq-section__sub">
                  Flagged without altering underlying figures or dates
                </span>
              </div>

              <div className="dq-list">
                {reviewGroup.map((finding) => (
                  <FindingCard
                    key={finding.id}
                    finding={finding}
                    isExpanded={expandedIds.has(finding.id)}
                    onToggle={() => toggleId(finding.id)}
                  />
                ))}
              </div>
            </section>
          )}

          {autoGroup.length > 0 && (
            <section className="dq-section" aria-labelledby="dq-auto-heading">
              <div className="dq-section__head">
                <h2 id="dq-auto-heading" className="dq-section__title">
                  <CheckCircle2
                    size={17}
                    strokeWidth={1.9}
                    style={{ color: 'var(--teal-700)' }}
                    aria-hidden="true"
                  />
                  <span>Automatically Handled ({autoGroup.length})</span>
                </h2>
                <span className="dq-section__sub">
                  Resolved safely in the processed layer; raw records retained
                </span>
              </div>

              <div className="dq-list">
                {autoGroup.map((finding) => (
                  <FindingCard
                    key={finding.id}
                    finding={finding}
                    isExpanded={expandedIds.has(finding.id)}
                    onToggle={() => toggleId(finding.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
