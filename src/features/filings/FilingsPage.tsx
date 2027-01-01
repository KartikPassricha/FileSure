import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PageHeader } from '../../components/ui/PageHeader';
import { formatInr, processedDataset } from '../../data';
import type { FilingForm } from '../../types/filings';
import type { NormalizedFiling, RecordStatus } from '../../types/processing';
import './filings.css';

type StatusFilter = 'all' | RecordStatus;
type SortMode = 'source' | 'date';

function buildSearchText(record: NormalizedFiling): string {
  const parts: string[] = [
    record.id,
    record.form,
    record.date.raw,
    record.date.iso ?? '',
    record.financialYear ?? '',
    record.status,
    JSON.stringify(record.raw),
    record.issueIds.join(' '),
  ];
  return parts.join(' ').toLowerCase();
}

function summarizeRecordValue(record: NormalizedFiling): string {
  const r = record.raw;
  switch (r.form) {
    case 'Incorporation':
      return `${formatInr(r.capital_inr)} capital`;
    case 'Accounts':
      return `${r.revenue} rev / ${r.profit} profit (${r.unit})`;
    case 'Annual return':
      return `${r.shareholders} shareholders`;
    case 'Share allotment':
      return `${r.shares.toLocaleString('en-IN')} shares · ${formatInr(r.raised_inr)}`;
    case 'Loan registered':
    case 'Loan repaid':
      return `${r.lender} · ${formatInr(r.amount_inr)}`;
    case 'Director left':
    case 'Director joined':
      return r.name;
  }
}

export function FilingsPage() {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formFilter, setFormFilter] = useState<'all' | FilingForm>('all');
  const [sortMode, setSortMode] = useState<SortMode>('source');
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  const formOptions = useMemo(() => {
    const map = new Map<FilingForm, number>();
    for (const r of processedDataset.allRecords) {
      map.set(r.form, (map.get(r.form) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([form, count]) => ({ form, count }))
      .sort((a, b) => b.count - a.count || a.form.localeCompare(b.form));
  }, []);

  const orderedRecords = useMemo(() => {
    return sortMode === 'source'
      ? processedDataset.allRecords
      : processedDataset.chronologicalRecords;
  }, [sortMode]);

  const filteredRecords = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return orderedRecords.filter((rec) => {
      if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false;
      }
      if (formFilter !== 'all' && rec.form !== formFilter) {
        return false;
      }
      if (trimmed && !buildSearchText(rec).includes(trimmed)) {
        return false;
      }
      return true;
    });
  }, [orderedRecords, statusFilter, formFilter, query]);

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setFormFilter('all');
  };

  const { stats } = processedDataset;

  return (
    <div className="filings-page">
      <PageHeader
        eyebrow="Source Data Ledger"
        title="Source Filings"
        subtitle={`Complete unmodified archive of all ${stats.rawRecordCount} records from filings.json. Select any row to inspect the original JSON alongside normalized fields and validation links.`}
        actions={
          <Badge variant="navy" dot>
            {stats.rawRecordCount} raw records
          </Badge>
        }
      />

      {/* Search, Filter & Sort Toolbar */}
      <section className="filings-toolbar" aria-label="Search and filter source filings">
        <div className="filings-toolbar__row">
          <div className="search-field">
            <Search
              size={14}
              strokeWidth={1.9}
              className="search-field__icon"
              aria-hidden="true"
            />
            <input
              type="search"
              className="search-field__input"
              placeholder="Search ID, form, FY, date, director, lender..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search source filings"
            />
            {query && (
              <button
                type="button"
                className="search-field__clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={13} strokeWidth={2} />
              </button>
            )}
          </div>

          <div className="filings-controls">
            <select
              className="filings-select"
              aria-label="Filter by form type"
              value={formFilter}
              onChange={(event) =>
                setFormFilter(event.target.value as 'all' | FilingForm)
              }
            >
              <option value="all">All forms ({stats.rawRecordCount})</option>
              {formOptions.map((opt) => (
                <option key={opt.form} value={opt.form}>
                  {opt.form} ({opt.count})
                </option>
              ))}
            </select>

            <select
              className="filings-select"
              aria-label="Sort filings"
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as SortMode)}
            >
              <option value="source">Order: Source JSON</option>
              <option value="date">Order: Normalized Date</option>
            </select>
          </div>
        </div>

        <div className="filings-toolbar__row">
          <div className="status-pills" role="group" aria-label="Filter by record status">
            {(
              [
                { id: 'all', label: 'All', count: stats.rawRecordCount },
                { id: 'active', label: 'Active', count: stats.activeRecordCount },
                {
                  id: 'duplicate',
                  label: 'Duplicate',
                  count: stats.duplicateRecordCount,
                },
                {
                  id: 'superseded',
                  label: 'Superseded',
                  count: stats.supersededRecordCount,
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`status-pill ${statusFilter === pill.id ? 'status-pill--active' : ''}`}
                aria-pressed={statusFilter === pill.id}
                onClick={() => setStatusFilter(pill.id)}
              >
                <span>{pill.label}</span>
                <span className="status-pill__count">{pill.count}</span>
              </button>
            ))}
          </div>

          <span className="filings-result-bar">
            Showing {filteredRecords.length} of {stats.rawRecordCount}
          </span>
        </div>
      </section>

      {/* Ledger Table */}
      {filteredRecords.length === 0 ? (
        <div className="filter-empty">
          <p className="filter-empty__title">No filings match your search</p>
          <p className="filter-empty__text">
            Try clearing the search query or resetting status and form filters to
            view all {stats.rawRecordCount} source records.
          </p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={resetFilters}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="ledger-panel">
          <div className="ledger-panel__scroll">
            <table className="raw-table">
              <thead>
                <tr>
                  <th scope="col" aria-label="Expand" />
                  <th scope="col">Idx</th>
                  <th scope="col">ID</th>
                  <th scope="col">Form</th>
                  <th scope="col">Raw Date</th>
                  <th scope="col">FY</th>
                  <th scope="col">Summary</th>
                  <th scope="col">Status</th>
                  <th scope="col">Flags</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec) => {
                  const isExpanded = expandedIndex === rec.sourceIndex;
                  const hasDateDiff =
                    rec.date.iso !== null && rec.date.raw !== rec.date.iso;
                  const isMuted =
                    rec.status === 'duplicate' || rec.status === 'superseded';
                  const hasHigh = processedDataset.issues.some(
                    (i) =>
                      i.severity === 'high' &&
                      (i.sourceIndices.length > 0
                        ? i.sourceIndices.includes(rec.sourceIndex)
                        : i.filingIds.includes(rec.id))
                  );

                  const rowClasses = [
                    'raw-row',
                    isExpanded ? 'raw-row--expanded' : '',
                    isMuted ? 'raw-row--muted' : '',
                    hasHigh && !isExpanded ? 'raw-row--flagged' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <Fragment key={`${rec.sourceIndex}-${rec.id}`}>
                      <tr
                        className={rowClasses}
                        onClick={() =>
                          setExpandedIndex(isExpanded ? null : rec.sourceIndex)
                        }
                      >
                        <td>
                          <button
                            type="button"
                            className="raw-row__toggle"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Collapse' : 'Inspect'} raw JSON for ${rec.id} at index ${rec.sourceIndex}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedIndex(
                                isExpanded ? null : rec.sourceIndex
                              );
                            }}
                          >
                            <ChevronDown size={15} strokeWidth={1.85} />
                          </button>
                        </td>
                        <td className="mono">{rec.sourceIndex}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {rec.id}
                        </td>
                        <td>{rec.form}</td>
                        <td
                          className="mono"
                          style={{
                            color: hasDateDiff ? 'var(--amber-text)' : undefined,
                          }}
                        >
                          {rec.date.raw}
                        </td>
                        <td className="mono">{rec.financialYear ?? '—'}</td>
                        <td>{summarizeRecordValue(rec)}</td>
                        <td>
                          <Badge
                            variant={
                              rec.status === 'active'
                                ? 'teal'
                                : rec.status === 'duplicate' ||
                                    rec.status === 'superseded'
                                  ? 'neutral'
                                  : 'amber'
                            }
                          >
                            {rec.status}
                          </Badge>
                        </td>
                        <td className="mono">
                          {rec.issueIds.length > 0
                            ? `${rec.issueIds.length} ${rec.issueIds.length === 1 ? 'note' : 'notes'}`
                            : '—'}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="raw-inspect-row">
                          <td colSpan={9}>
                            <div className="inspector-grid">
                              <div className="inspector-box">
                                <p className="inspector-box__head">
                                  Original JSON (filings[{rec.sourceIndex}])
                                </p>
                                <pre className="inspector-json">
                                  {JSON.stringify(rec.raw, null, 2)}
                                </pre>
                              </div>

                              <div className="inspector-box">
                                <p className="inspector-box__head">
                                  Processed Layer Metadata
                                </p>
                                <dl className="inspector-dl">
                                  <div className="inspector-dl__row">
                                    <dt className="inspector-dl__term">
                                      Normalized ISO Date
                                    </dt>
                                    <dd className="inspector-dl__val mono">
                                      {rec.date.iso ?? 'Invalid'} ({rec.date.format})
                                    </dd>
                                  </div>
                                  <div className="inspector-dl__row">
                                    <dt className="inspector-dl__term">
                                      Derived Indian FY
                                    </dt>
                                    <dd className="inspector-dl__val mono">
                                      {rec.derivedFinancialYear ?? '—'}
                                    </dd>
                                  </div>
                                  <div className="inspector-dl__row">
                                    <dt className="inspector-dl__term">
                                      Lifecycle Status
                                    </dt>
                                    <dd className="inspector-dl__val">
                                      {rec.status}
                                      {rec.supersededBy
                                        ? ` (by ${rec.supersededBy})`
                                        : rec.canonicalSourceIndex !== null
                                          ? ` (canonical: idx ${rec.canonicalSourceIndex})`
                                          : ''}
                                    </dd>
                                  </div>
                                  {rec.accountMetrics && (
                                    <>
                                      <div className="inspector-dl__row">
                                        <dt className="inspector-dl__term">
                                          Literal Revenue (INR)
                                        </dt>
                                        <dd className="inspector-dl__val mono">
                                          {formatInr(rec.accountMetrics.revenueInr)}
                                        </dd>
                                      </div>
                                      <div className="inspector-dl__row">
                                        <dt className="inspector-dl__term">
                                          Literal Profit (INR)
                                        </dt>
                                        <dd className="inspector-dl__val mono">
                                          {formatInr(rec.accountMetrics.profitInr)}
                                        </dd>
                                      </div>
                                    </>
                                  )}
                                  {rec.amountInr !== null && (
                                    <div className="inspector-dl__row">
                                      <dt className="inspector-dl__term">
                                        Amount (INR)
                                      </dt>
                                      <dd className="inspector-dl__val mono">
                                        {formatInr(rec.amountInr)}
                                      </dd>
                                    </div>
                                  )}
                                  <div className="inspector-dl__row">
                                    <dt className="inspector-dl__term">
                                      Linked Audit Notes
                                    </dt>
                                    <dd className="inspector-dl__val mono">
                                      {rec.issueIds.length > 0
                                        ? rec.issueIds.join(', ')
                                        : 'None'}
                                    </dd>
                                  </div>
                                </dl>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
