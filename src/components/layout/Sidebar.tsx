import {
  Building2,
  FileText,
  History,
  LayoutDashboard,
  ShieldCheck,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { NAV_ITEMS, NAV_SECTIONS } from '../../config/navigation';
import { datasetSummary } from '../../data/dataset';
import type { ViewId } from '../../types/navigation';

const NAV_ICON_MAP: Record<ViewId, LucideIcon> = {
  overview: LayoutDashboard,
  financials: TrendingUp,
  corporate: Building2,
  timeline: History,
  'data-quality': ShieldCheck,
  filings: FileText,
};

interface SidebarProps {
  activeView: ViewId;
  isOpen: boolean;
  onSelectView: (viewId: ViewId) => void;
  onClose: () => void;
}

export function Sidebar({
  activeView,
  isOpen,
  onSelectView,
  onClose,
}: SidebarProps) {
  return (
    <aside
      className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}
      aria-label="Primary navigation"
    >
      <div className="sidebar__header">
        <a
          href="#overview"
          className="brand"
          onClick={(event) => {
            event.preventDefault();
            onSelectView('overview');
          }}
        >
          <svg
            className="brand__mark"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="6" fill="#132844" />
            <rect
              x="0.75"
              y="0.75"
              width="30.5"
              height="30.5"
              rx="5.25"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
            />
            <path
              d="M9.5 8.5h8.75L22.5 12.75V22.5a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M12 16h8M12 19.75h5"
              stroke="#2DD4BF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span className="brand__text">
            <span className="brand__name">FileSure</span>
            <span className="brand__tagline">Filing Intelligence</span>
          </span>
        </a>

        <button
          type="button"
          className="sidebar__close"
          onClick={onClose}
          aria-label="Close navigation menu"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="sidebar__entity">
        <p className="sidebar__entity-eyebrow">Active Entity</p>
        <p className="sidebar__entity-name">{datasetSummary.shortName}</p>
        <p className="sidebar__entity-meta">
          <span>{datasetSummary.entityType}</span>
          <span className="sidebar__entity-dot" aria-hidden="true" />
          <span className="tabular">{datasetSummary.totalRecords} records</span>
        </p>
      </div>

      <nav className="sidebar__nav">
        {NAV_SECTIONS.map((section) => {
          const sectionItems = NAV_ITEMS.filter(
            (item) => item.section === section.id
          );
          return (
            <div key={section.id} className="nav-section">
              <p className="nav-section__label">{section.label}</p>
              <ul>
                {sectionItems.map((item) => {
                  const Icon = NAV_ICON_MAP[item.id];
                  const isActive = item.id === activeView;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`nav-item ${isActive ? 'nav-item--active' : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => onSelectView(item.id)}
                      >
                        <span className="nav-item__main">
                          <Icon className="nav-item__icon" strokeWidth={1.75} />
                          <span>{item.label}</span>
                        </span>
                        {item.isModuleSlot && (
                          <span className="nav-item__tag">Next</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__source">
          <span>Dataset</span>
          <span className="sidebar__source-file">filings.json</span>
        </div>
        <div className="sidebar__status">
          <span className="sidebar__status-dot" aria-hidden="true" />
          <span>INR normalized · {datasetSummary.dateSpanLabel}</span>
        </div>
      </div>
    </aside>
  );
}
