import { AlertTriangle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { PageHeader } from '../../components/ui/PageHeader';
import { corporateInfoData } from './corporateData';
import './corporate.css';

export function CorporatePage() {
  const data = corporateInfoData;

  return (
    <div className="corp-page">
      <PageHeader
        eyebrow="Ownership & Governance"
        title="Corporate Information"
        subtitle={`Directors, shareholder counts, share allotments, and debt filings recorded for ${data.company} since incorporation on ${data.incorporationDateLabel}. Only fields explicitly present in filings.json are shown.`}
        actions={
          data.hasLoanChronologyWarning ? (
            <Badge variant="amber" dot>
              Debt date conflict
            </Badge>
          ) : (
            <Badge variant="teal" dot>
              Verified sequence
            </Badge>
          )
        }
      />

      {/* Executive Summary Strip */}
      <section className="corp-kpi-strip" aria-label="Corporate summary metrics">
        <div className="corp-kpi">
          <span className="corp-kpi__label">Active Directors</span>
          <span className="corp-kpi__value">{data.activeDirectorCount}</span>
          <span className="corp-kpi__sub">
            {data.resignedDirectorCount} former director recorded
          </span>
        </div>

        <div className="corp-kpi">
          <span className="corp-kpi__label">Latest Shareholders</span>
          <span className="corp-kpi__value">
            {data.latestShareholders?.count ?? '—'}
          </span>
          <span className="corp-kpi__sub">
            {data.latestShareholders && data.earliestShareholders
              ? `FY ${data.latestShareholders.fy} (up from ${data.earliestShareholders.count} in FY ${data.earliestShareholders.fy})`
              : 'Based on annual returns'}
          </span>
        </div>

        <div className="corp-kpi">
          <span className="corp-kpi__label">Share Allotment Raised</span>
          <span className="corp-kpi__value">{data.allotmentRaisedCompact}</span>
          <span className="corp-kpi__sub">
            {data.allotmentShares.toLocaleString('en-IN')} shares · initial capital{' '}
            {data.initialCapitalCompact}
          </span>
        </div>

        <div className="corp-kpi">
          <span className="corp-kpi__label">Recorded Loan Amount</span>
          <span
            className={`corp-kpi__value ${data.hasLoanChronologyWarning ? 'corp-kpi__value--warning' : ''}`}
          >
            {data.totalLoanRegisteredCompact}
          </span>
          <span className="corp-kpi__sub">
            {data.hasLoanChronologyWarning
              ? 'Repayment dated prior to registration'
              : `${data.loans.length} loan pair recorded`}
          </span>
        </div>
      </section>

      {/* Board of Directors & Management Changes */}
      <section className="corp-section" aria-labelledby="directors-heading">
        <div className="corp-section__head">
          <h2 id="directors-heading" className="corp-section__title">
            Board of Directors
          </h2>
          <span className="corp-section__meta">
            {data.activeDirectorCount} active · {data.resignedDirectorCount} resigned
          </span>
        </div>

        <div className="directors-grid">
          {data.directors.map((director) => (
            <article
              key={director.name}
              className={`director-card ${director.status === 'resigned' ? 'director-card--resigned' : ''}`}
            >
              <div className="director-card__top">
                <div>
                  <h3 className="director-card__name">{director.name}</h3>
                  <p className="director-card__origin">
                    Via {director.appointedSource}
                  </p>
                </div>
                <Badge
                  variant={director.status === 'active' ? 'teal' : 'neutral'}
                  dot={director.status === 'active'}
                >
                  {director.status === 'active' ? 'Active' : 'Resigned'}
                </Badge>
              </div>

              <dl className="director-card__dl">
                <div className="director-card__row">
                  <dt className="director-card__term">Appointed</dt>
                  <dd className="director-card__val tabular">
                    {director.appointedDateLabel}
                  </dd>
                </div>
                {director.resignedDateLabel && (
                  <div className="director-card__row">
                    <dt className="director-card__term">Resigned</dt>
                    <dd className="director-card__val tabular">
                      {director.resignedDateLabel}
                    </dd>
                  </div>
                )}
                <div className="director-card__row">
                  <dt className="director-card__term">Recorded tenure</dt>
                  <dd className="director-card__val tabular">
                    {director.tenureLabel}
                  </dd>
                </div>
                <div className="director-card__row">
                  <dt className="director-card__term">Filing refs</dt>
                  <dd className="director-card__val mono">
                    {director.filingRefs.join(', ')}
                  </dd>
                </div>
              </dl>

              {director.transitionNote && (
                <p className="director-card__note">{director.transitionNote}</p>
              )}
            </article>
          ))}
        </div>

        {/* Director Movement Table */}
        <div className="corp-table-panel">
          <div className="corp-table-scroll">
            <table className="corp-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Filing ID</th>
                  <th scope="col">Action</th>
                  <th scope="col">Director(s)</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {data.directorEvents.map((ev) => (
                  <tr key={ev.filingId}>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                      {ev.dateLabel}
                    </td>
                    <td className="mono">{ev.filingId}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Badge
                        variant={
                          ev.action === 'Resigned'
                            ? 'neutral'
                            : ev.action === 'Appointed'
                              ? 'teal'
                              : 'navy'
                        }
                      >
                        {ev.action}
                      </Badge>
                    </td>
                    <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                      {ev.names}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{ev.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Ownership (Shareholder Count) & Capital Raised Split */}
      <div className="corp-split">
        <section className="corp-section" aria-labelledby="shareholders-heading">
          <div className="corp-section__head">
            <h2 id="shareholders-heading" className="corp-section__title">
              Shareholder Count History
            </h2>
            <span className="corp-section__meta">
              {data.reportedReturnsCount} of {data.totalFySlots} FY filed
            </span>
          </div>

          <div className="corp-table-panel">
            <div className="corp-table-scroll">
              <table className="corp-table">
                <thead>
                  <tr>
                    <th scope="col">FY</th>
                    <th scope="col">Count</th>
                    <th scope="col">Change</th>
                    <th scope="col">Filing</th>
                  </tr>
                </thead>
                <tbody>
                  {data.shareholderRows.map((row) => (
                    <tr
                      key={row.financialYear}
                      className={row.status === 'missing' ? 'row--missing' : undefined}
                    >
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {row.financialYear}
                      </td>
                      <td>
                        <div className="sh-bar-cell">
                          <div
                            className={`sh-bar-track ${row.status === 'missing' ? 'sh-bar-track--missing' : ''}`}
                            aria-hidden="true"
                          >
                            {row.count !== null && (
                              <div
                                className="sh-bar-fill"
                                style={{ width: `${row.barPct}%` }}
                              />
                            )}
                          </div>
                          <span className="sh-bar-val">
                            {row.count ?? '—'}
                          </span>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.changeLabel}</td>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {row.filingId ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="corp-table-foot">
              {data.missingReturnsCount} annual returns are missing; missing years
              are left blank rather than carrying forward prior shareholder counts.
              Individual shareholder names and ownership percentages are not in the
              source JSON.
            </p>
          </div>
        </section>

        <section className="corp-section" aria-labelledby="capital-heading">
          <div className="corp-section__head">
            <h2 id="capital-heading" className="corp-section__title">
              Capital &amp; Share Allotment
            </h2>
            <span className="corp-section__meta">Normalized INR</span>
          </div>

          <div className="corp-table-panel">
            <div className="capital-summary-bar">
              <div className="capital-summary-cell">
                <span className="capital-summary-cell__label">
                  Initial Capital
                </span>
                <span className="capital-summary-cell__val">
                  {data.initialCapitalCompact}
                </span>
                <span className="capital-summary-cell__sub mono">
                  {data.initialCapitalFull}
                </span>
              </div>
              <div className="capital-summary-cell">
                <span className="capital-summary-cell__label">
                  Allotment Raised
                </span>
                <span className="capital-summary-cell__val">
                  {data.allotmentRaisedCompact}
                </span>
                <span className="capital-summary-cell__sub mono">
                  {data.allotmentShares.toLocaleString('en-IN')} shares
                </span>
              </div>
              <div className="capital-summary-cell">
                <span className="capital-summary-cell__label">
                  Recorded Total
                </span>
                <span className="capital-summary-cell__val">
                  {data.combinedRecordedCapitalCompact}
                </span>
                <span className="capital-summary-cell__sub mono">
                  {data.impliedAllotmentPerShare
                    ? `~${data.impliedAllotmentPerShare}/share*`
                    : data.combinedRecordedCapitalFull}
                </span>
              </div>
            </div>

            <div className="corp-table-scroll">
              <table className="corp-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Event</th>
                    <th scope="col" className="num">
                      Shares
                    </th>
                    <th scope="col" className="num">
                      Amount (INR)
                    </th>
                    <th scope="col">Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {data.capitalEntries.map((entry) => (
                    <tr key={entry.filingId}>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {entry.dateLabel}
                      </td>
                      <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {entry.event}
                      </td>
                      <td className="num mono" style={{ whiteSpace: 'nowrap' }}>
                        {entry.sharesLabel}
                      </td>
                      <td className="num mono" style={{ whiteSpace: 'nowrap' }}>
                        {entry.amountLabel}
                      </td>
                      <td className="mono">{entry.filingId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="corp-table-foot">
              *Implied value per share is computed strictly as{' '}
              <code className="mono">raised_inr ÷ shares</code> (
              {data.impliedAllotmentPerShare ?? '—'}). Authorized vs. paid-up
              capital splits, face value, premium, and allottee names are not
              specified in the filings.
            </p>
          </div>
        </section>
      </div>

      {/* Borrowing & Repayment Records */}
      <section className="corp-section" aria-labelledby="loans-heading">
        <div className="corp-section__head">
          <h2 id="loans-heading" className="corp-section__title">
            Borrowing &amp; Repayment Records
          </h2>
          <span className="corp-section__meta">
            {data.loans.length} paired {data.loans.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {data.loans
          .filter((loan) => loan.warningHeadline && loan.warningDetail)
          .map((loan) => (
            <div
              key={`${loan.lender}-${loan.registeredId}-${loan.repaidId}`}
              className="corp-warning"
              role="alert"
            >
              <AlertTriangle
                size={18}
                strokeWidth={1.9}
                className="corp-warning__icon"
                aria-hidden="true"
              />
              <div>
                <p className="corp-warning__title">
                  Chronology Warning: {loan.warningHeadline} ({loan.issueIds.join(', ')})
                </p>
                <p className="corp-warning__text">{loan.warningDetail}</p>
              </div>
            </div>
          ))}

        <div className="corp-table-panel">
          <div className="corp-table-scroll">
            <table className="corp-table">
              <thead>
                <tr>
                  <th scope="col">Lender</th>
                  <th scope="col" className="num">
                    Amount (INR)
                  </th>
                  <th scope="col">Loan Registered</th>
                  <th scope="col">Loan Repaid</th>
                  <th scope="col" className="num">
                    Gap
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.loans.map((loan) => (
                  <tr
                    key={`${loan.lender}-${loan.registeredId}-${loan.repaidId}`}
                    className={
                      loan.status === 'chronological-conflict' ||
                      loan.status === 'unmatched-repayment'
                        ? 'row--warning'
                        : undefined
                    }
                  >
                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {loan.lender}
                    </td>
                    <td className="num mono" style={{ whiteSpace: 'nowrap' }}>
                      {loan.amountFormatted}
                    </td>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                      {loan.registeredId
                        ? `${loan.registeredId} · ${loan.registeredDateLabel}`
                        : 'Missing'}
                    </td>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                      {loan.repaidId
                        ? `${loan.repaidId} · ${loan.repaidDateLabel}`
                        : 'None recorded'}
                    </td>
                    <td
                      className="num mono"
                      style={{
                        whiteSpace: 'nowrap',
                        color:
                          (loan.daysBetween ?? 0) < 0
                            ? 'var(--amber-text)'
                            : undefined,
                        fontWeight: (loan.daysBetween ?? 0) < 0 ? 600 : 400,
                      }}
                    >
                      {loan.daysBetween !== null ? `${loan.daysBetween} days` : '—'}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Badge
                        variant={
                          loan.status === 'chronological-conflict' ||
                          loan.status === 'unmatched-repayment'
                            ? 'amber'
                            : loan.status === 'repaid'
                              ? 'teal'
                              : 'navy'
                        }
                      >
                        {loan.statusLabel}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="corp-table-foot">
            Outstanding debt status is not asserted as zero when a paired loan
            carries a chronology conflict; verify source documentation before
            drawing balance-sheet conclusions.
          </p>
        </div>
      </section>

      {/* Complete Chronological Non-Financial Corporate Filing Log */}
      <section className="corp-section" aria-labelledby="corp-events-heading">
        <div className="corp-section__head">
          <h2 id="corp-events-heading" className="corp-section__title">
            Corporate &amp; Ownership Event Log
          </h2>
          <span className="corp-section__meta">
            {data.corporateEvents.length} active non-Accounts filings · date-ordered
          </span>
        </div>

        <div className="corp-table-panel">
          <div className="corp-table-scroll">
            <table className="corp-table">
              <thead>
                <tr>
                  <th scope="col">Filed Date</th>
                  <th scope="col">ID</th>
                  <th scope="col">Category</th>
                  <th scope="col">Event</th>
                  <th scope="col">Recorded Detail</th>
                </tr>
              </thead>
              <tbody>
                {data.corporateEvents.map((ev) => (
                  <tr
                    key={`${ev.filingId}-${ev.sourceIndex}`}
                    className={ev.isFlagged ? 'row--warning' : undefined}
                  >
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                      {ev.dateLabel}
                    </td>
                    <td className="mono">{ev.filingId}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Badge variant={ev.isFlagged ? 'amber' : 'navy'}>
                        {ev.category}
                      </Badge>
                    </td>
                    <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                      {ev.summary}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{ev.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
