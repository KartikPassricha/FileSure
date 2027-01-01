import { useEffect, useState, type ReactNode } from 'react';
import type { ViewId } from '../../types/navigation';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppShellProps {
  activeView: ViewId;
  onSelectView: (viewId: ViewId) => void;
  children: ReactNode;
}

export function AppShell({ activeView, onSelectView, children }: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const handleSelectView = (viewId: ViewId) => {
    onSelectView(viewId);
    setSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        activeView={activeView}
        isOpen={sidebarOpen}
        onSelectView={handleSelectView}
        onClose={() => setSidebarOpen(false)}
      />

      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'sidebar-backdrop--open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <div className="workspace">
        <TopBar
          activeView={activeView}
          onOpenMenu={() => setSidebarOpen(true)}
        />
        <main className="main-content" id="main-content" tabIndex={-1}>
          <ErrorBoundary
            key={activeView}
            onReset={() => handleSelectView('overview')}
          >
            <div key={activeView} className="view-enter">
              {children}
            </div>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
