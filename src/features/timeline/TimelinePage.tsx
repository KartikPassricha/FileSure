import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  FileSpreadsheet,
  FileWarning,
  Landmark,
  PieChart,
  UserMinus,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PageHeader } from '../../components/ui/PageHeader';
import { processedDataset } from '../../data';
import type { FilingForm } from '../../types/filings';
import {
  timelineDataset,
  type TimelineEntry,
  type TimelineFilterId,
} from './timelineData';
import './timeline.css';

const FILTER_OPTIONS: { id: TimelineFilterId; label: string }[] = [
  { id: 'all', label: 'All events' },
  { id: 'financials', label: 'Financials' },
  { id: 'capital-debt', label: 'Capital & Debt' },
  { id: 'governance', label: 'Governance' },
  { id: 'returns', label: 'Annual Returns' },
  { id: 'flagged', label: 'Flagged & Audit' },
];

const FORM_ICON_MAP: Record<FilingForm, LucideIcon> = {
  Incorporation: Building2,
  Accounts: FileSpreadsheet,
  'Annual return': Users,
  'Share allotment': PieChart,
  'Loan registered': Landmark,
  'Loan repaid': ArrowLeftRight,
  'Director left': UserMinus,
  'Director joined': UserPlus,
};

function matchesFilter(
  entry: TimelineEntry,
  filter: TimelineFilterId,
  showAuditCopies: boolean
): boolean {
  if (!showAuditCopies && entry.isAuditCopy) {
    return false;
  }
  if (filter === 'all') {
    return true;
  }
  if (filter === 'flagged') {
    return entry.isFlagged;
  }
  return entry.category === filter;
}

export function TimelinePage() {
  const [activeFilter, setActiveFilter] = useState<TimelineFilterId>('all');
  const [showAuditCopies, setShowAuditCopies] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(['filing-0-S1001'])
  );

  const visibleGroups = useMemo(() => {
    return timelineDataset.yearGroups
      .map((group) => ({
        ...group,
        entries: group.entries.filter((e) =>
          matchesFilter(e, activeFilter, showAuditCopies)
        ),
      }))
      .filter((group) => group.entries.length > 0);
  }, [activeFilter, showAuditCopies]);

  const visibleEntryKeys = useMemo(
    () => visibleGroups.flatMap((g) => g.entries.map((e) => e.key)),
    [visibleGroups]
  );

  const filterCounts = useMemo(() => {
    const base = showAuditCopies
      ? timelineDataset.allEntries
      : timelineDataset.allEntries.filter((e) => !e.isAuditCopy);

    const counts: Record<TimelineFilterId, number> = {
      all: base.length,
      financials: 0,
      'capital-debt': 0,
      governance: 0,
      returns: 0,
      flagged: 0,
    };

    for (const entry of base) {
      counts[entry.category] += 1;
      if (entry.isFlagged) {
        counts.flagged += 1;
      }
    }
    return counts;
  }, [showAuditCopies]);

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const allVisibleExpanded =
    visibleEntryKeys.length > 0 &&
    visibleEntryKeys.every((key) => expandedKeys.has(key));

  const handleToggleAll = () => {
    if (allVisibleExpanded) {
      setExpandedKeys(new Set());
    } else {
      setExpandedKeys(new Set(visibleEntryKeys));
    }
  };

  const scrollToYear = (year: number) => {
    const target = document.getElementById(`timeline-year-${year}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const { stats } = timelineDataset;

  return (
    <div className="timeline-page">
      <PageHeader
        eyebrow="Corporate History"
        title="Company Timeline"
        subtitle={`Chronological filing history for ${processedDataset.company} ordered by normalized ISO filing date. Duplicate, superseded, non-ISO, and conflicting records remain preserved and transparently flagged.`}
        actions={
          <Badge variant="teal" dot>
            {stats.spanLabel}
          </Badge>
        }
      />

      {/* Compact Metrics Strip */}
      <section className="tl-stats" aria-label="Timeline coverage metrics">
        <div className="tl-stat">
          <span className="tl-stat__label">Source Filings</span>
          <span className="tl-stat__value">{stats.rawTotal}</span>
          <span className="tl-stat__meta">
            {stats.activeTotal} active · {stats.duplicateTotal} dup ·{' '}
            {stats.supersededTotal} superseded
          </span>
        </div>

        <div className="tl-stat">
          <span className="tl-stat__label">Years Covered</span>
          <span className="tl-stat__value">{stats.spanLabel}</span>
          <span className="tl-stat__meta">
            {timelineDataset.years.length} calendar years
          </span>
        </div>

        <div className="tl-stat">
          <span className="tl-stat__label">Date Format Fixed</span>
          <span className="tl-stat__value">{stats.dateFormatAnomalyCount}</span>
          <span className="tl-stat__meta">DD/MM/YYYY normalized to ISO</span>
        </div>

        <div className="tl-stat">
          <span className="tl-stat__label">Flagged / Gaps</span>
          <span className="tl-stat__value">{stats.flaggedEntryCount}</span>
          <span className="tl-stat__meta">
            Includes {stats.missingGapCount} missing FY marker
          </span>
        </div>
      </section>

      {/* Filter Toolbar & Year Jump Bar */}
      <section className="tl-toolbar" aria-label="Timeline filters and navigation">
        <div className="tl-toolbar__row">
          <div className="tl-filters" role="group" aria-label="Filter by category">
            {FILTER_OPTIONS.map((option) => {
              const isActive = option.id === activeFilter;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`tl-filter-btn ${isActive ? 'tl-filter-btn--active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveFilter(option.id)}
                >
                  <span>{option.label}</span>
                  <span className="tl-filter-btn__count">
                    {filterCounts[option.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="tl-actions">
            <label className="tl-toggle">
              <input
                type="checkbox"
                checked={showAuditCopies}
                onChange={(event) => setShowAuditCopies(event.target.checked)}
              />
              <span>
                Show audit copies ({stats.duplicateTotal + stats.supersededTotal})
              </span>
            </label>

            <button
              type="button"
              className="tl-ghost-btn"
              onClick={handleToggleAll}
            >
              {allVisibleExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          </div>
        </div>

        {visibleGroups.length > 0 && (
          <div className="tl-toolbar__row">
            <nav className="tl-year-rail" aria-label="Jump to year">
              <span className="tl-year-rail__label">Jump to year</span>
              {visibleGroups.map((group) => (
                <button
                  key={group.year}
                  type="button"
                  className={`tl-year-chip ${group.flaggedCount > 0 ? 'tl-year-chip--flagged' : ''}`}
                  onClick={() => scrollToYear(group.year)}
                >
                  {group.year}
                </button>
              ))}
            </nav>
          </div>
        )}
      </section>

      {/* Visual Legend */}
      <div className="tl-legend" aria-label="Timeline marker legend">
        <span className="tl-legend__item">
          <span className="tl-legend__dot" aria-hidden="true" />
          Active filing
        </span>
        <span className="tl-legend__item">
          <span
            className="tl-legend__dot tl-legend__dot--highlight"
            aria-hidden="true"
          />
          Milestone / revised
        </span>
        <span className="tl-legend__item">
          <span
            className="tl-legend__dot tl-legend__dot--flagged"
            aria-hidden="true"
          />
          High-priority flag
        </span>
        <span className="tl-legend__item">
          <span
            className="tl-legend__dot tl-legend__dot--muted"
            aria-hidden="true"
          />
          Duplicate / superseded
        </span>
        <span className="tl-legend__item">
          <span
            className="tl-legend__dot tl-legend__dot--gap"
            aria-hidden="true"
          />
          Missing FY gap marker
        </span>
      </div>

      {/* Grouped Year Sections */}
      {visibleGroups.length === 0 ? (
        <div className="filter-empty">
          <p className="filter-empty__title">No matching timeline events</p>
          <p className="filter-empty__text">
            Adjust the category filter or re-enable audit copies to view all{' '}
            {stats.rawTotal} source filings.
          </p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setActiveFilter('all');
              setShowAuditCopies(true);
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="tl-years">
          {visibleGroups.map((group) => (
            <section
              key={group.year}
              id={`timeline-year-${group.year}`}
              className="tl-year-group"
              aria-labelledby={`tl-year-heading-${group.year}`}
            >
              <div className="tl-year-anchor">
                <h2
                  id={`tl-year-heading-${group.year}`}
                  className="tl-year-anchor__year"
                >
                  {group.year}
                </h2>
                <span className="tl-year-anchor__count tabular">
                  {group.entries.length}{' '}
                  {group.entries.length === 1 ? 'entry' : 'entries'}
                </span>
                {group.flaggedCount > 0 && (
                  <span className="tl-year-anchor__flag tabular">
                    {group.flaggedCount} flagged
                  </span>
                )}
              </div>

              <ol className="tl-track">
                {group.entries.map((entry) => {
                  const isExpanded = expandedKeys.has(entry.key);
                  const detailId = `tl-detail-${entry.key}`;
                  const Icon = entry.form
                    ? FORM_ICON_MAP[entry.form]
                    : FileWarning;

                  const itemClasses = [
                    'tl-item',
                    isExpanded ? 'tl-item--expanded' : '',
                    entry.nodeTone === 'flagged' ? 'tl-item--flagged' : '',
                    entry.isAuditCopy ? 'tl-item--muted' : '',
                    entry.entryType === 'gap' ? 'tl-item--gap' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <li key={entry.key} className={itemClasses}>
                      <span
                        className={`tl-node tl-node--${entry.nodeTone}`}
                        aria-hidden="true"
                      />

                      <button
                        type="button"
                        className="tl-item__trigger"
                        aria-expanded={isExpanded}
                        aria-controls={detailId}
                        onClick={() => toggleExpanded(entry.key)}
                      >
                        <div className="tl-item__date-col">
                          <span className="tl-item__date">
                            {entry.dateShortLabel}
                          </span>
                          <span className="tl-item__id">
                            {entry.filingId ?? 'GAP'}
                          </span>
                        </div>

                        <div className="tl-item__body">
                          <div className="tl-item__title-row">
                            <span className="tl-item__title">{entry.title}</span>
                            {entry.badges.map((badge) => (
                              <Badge key={badge.label} variant={badge.variant}>
                                {badge.label}
                              </Badge>
                            ))}
                          </div>
                          <p className="tl-item__subtitle">{entry.subtitle}</p>
                        </div>

                        <div className="tl-item__chevron-col" aria-hidden="true">
                          <span className="tl-item__form-icon">
                            <Icon size={15} strokeWidth={1.75} />
                          </span>
                          <ChevronDown
                            size={16}
                            strokeWidth={1.85}
                            className="tl-item__chevron"
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div id={detailId} className="tl-detail">
                          <p className="tl-detail__narrative">{entry.narrative}</p>

                          <div className="tl-detail__grids">
                            <div className="tl-dl-box">
                              <p className="tl-dl-box__label">Filing Metadata</p>
                              <dl className="tl-dl">
                                {entry.metadataRows.map((row) => (
                                  <div key={row.label} className="tl-dl__row">
                                    <dt className="tl-dl__term">{row.label}</dt>
                                    <dd
                                      className={`tl-dl__val ${row.mono ? 'mono tabular' : ''} ${row.tone ? `tl-dl__val--${row.tone}` : ''}`}
                                    >
                                      {row.value}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                            </div>

                            <div className="tl-dl-box">
                              <p className="tl-dl-box__label">Record Details</p>
                              <dl className="tl-dl">
                                {entry.detailRows.map((row) => (
                                  <div key={row.label} className="tl-dl__row">
                                    <dt className="tl-dl__term">{row.label}</dt>
                                    <dd
                                      className={`tl-dl__val ${row.mono ? 'mono tabular' : ''} ${row.tone ? `tl-dl__val--${row.tone}` : ''}`}
                                    >
                                      {row.value}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                            </div>
                          </div>

                          {entry.linkedIssues.length > 0 && (
                            <div className="tl-issues">
                              <p className="tl-issues__label">
                                Associated Validation Notes ({entry.linkedIssues.length})
                              </p>
                              {entry.linkedIssues.map((issue) => (
                                <div
                                  key={issue.id}
                                  className={`tl-issue-card ${issue.severity === 'info' ? 'tl-issue-card--info' : ''}`}
                                >
                                  <div className="tl-issue-card__head">
                                    <span>
                                      {issue.id} · {issue.title}
                                    </span>
                                    <Badge
                                      variant={
                                        issue.severity === 'high' ||
                                        issue.severity === 'medium'
                                          ? 'amber'
                                          : 'neutral'
                                      }
                                    >
                                      {issue.severity}
                                    </Badge>
                                  </div>
                                  <p className="tl-issue-card__handling">
                                    Handling: {issue.handling}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
