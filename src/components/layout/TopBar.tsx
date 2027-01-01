import { ChevronRight, Menu } from 'lucide-react';
import { getNavItem } from '../../config/navigation';
import { datasetSummary } from '../../data/dataset';
import type { ViewId } from '../../types/navigation';

interface TopBarProps {
  activeView: ViewId;
  onOpenMenu: () => void;
}

export function TopBar({ activeView, onOpenMenu }: TopBarProps) {
  const currentNav = getNavItem(activeView);

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button
          type="button"
          className="topbar__menu-btn"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} strokeWidth={1.75} />
        </button>

        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <span className="breadcrumbs__root">FileSure</span>
          <ChevronRight
            size={14}
            className="breadcrumbs__sep breadcrumbs__sep--root"
            aria-hidden="true"
          />
          <span className="breadcrumbs__entity">{datasetSummary.shortName}</span>
          <ChevronRight
            size={14}
            className="breadcrumbs__sep"
            aria-hidden="true"
          />
          <span className="breadcrumbs__current">{currentNav.breadcrumbLabel}</span>
        </nav>
      </div>

      <div className="topbar__right">
        <span className="topbar__meta">src: filings.json</span>
      </div>
    </header>
  );
}
