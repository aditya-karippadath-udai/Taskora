import {Outlet} from 'react-router-dom';
import {Sidebar} from '@/components/layout/Sidebar';
import {TopBar} from '@/components/layout/TopBar';
import {DetailsPanel} from '@/components/layout/DetailsPanel';
import {GlobalSearchModal} from '@/components/navigation/GlobalSearchModal';
import {QuickAddModal} from '@/components/navigation/QuickAddModal';
import {AddProjectModal} from '@/components/navigation/AddProjectModal';
import {HelpModal} from '@/components/navigation/HelpModal';
import {useKeyboardShortcuts} from '@/hooks/useKeyboardShortcuts';

export function AppShell() {
  useKeyboardShortcuts();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface-main text-content-main">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar />

        <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>

      <DetailsPanel />

      <GlobalSearchModal />
      <QuickAddModal />
      <AddProjectModal />
      <HelpModal />
    </div>
  );
}
