import { useEffect, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { DEFAULT_VIEW, getNavItem, isValidViewId } from './config/navigation';
import { datasetSummary } from './data/dataset';
import { CorporatePage } from './features/corporate/CorporatePage';
import { DataQualityPage } from './features/data-quality/DataQualityPage';
import { FilingsPage } from './features/filings/FilingsPage';
import { FinancialsPage } from './features/financials/FinancialsPage';
import { OverviewPage } from './features/overview/OverviewPage';
import { TimelinePage } from './features/timeline/TimelinePage';
import type { ViewId } from './types/navigation';

function readViewFromHash(): ViewId {
  const hash = window.location.hash.replace(/^#/, '');
  return isValidViewId(hash) ? hash : DEFAULT_VIEW;
}

export function App() {
  const [activeView, setActiveView] = useState<ViewId>(readViewFromHash);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveView(readViewFromHash());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const nav = getNavItem(activeView);
    document.title = `${nav.label} — ${datasetSummary.shortName} | FileSure`;
  }, [activeView]);

  const handleSelectView = (viewId: ViewId) => {
    setActiveView(viewId);
    if (window.location.hash !== `#${viewId}`) {
      window.location.hash = viewId;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'overview':
        return <OverviewPage onNavigate={handleSelectView} />;
      case 'financials':
        return <FinancialsPage />;
      case 'corporate':
        return <CorporatePage />;
      case 'timeline':
        return <TimelinePage />;
      case 'data-quality':
        return <DataQualityPage />;
      case 'filings':
        return <FilingsPage />;
    }
  };

  return (
    <AppShell activeView={activeView} onSelectView={handleSelectView}>
      {renderActiveView()}
    </AppShell>
  );
}

export default App;
