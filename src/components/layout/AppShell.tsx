import {useEffect} from 'react';
import {Outlet} from 'react-router-dom';
import {Sidebar} from '@/components/layout/Sidebar';
import {TopBar} from '@/components/layout/TopBar';
import {DetailsPanel} from '@/components/layout/DetailsPanel';
import {CommandPaletteModal} from '@/components/navigation/CommandPaletteModal';
import {GlobalSearchModal} from '@/components/navigation/GlobalSearchModal';
import {QuickAddTask} from '@/features/tasks/components/QuickAddTask';
import {FocusedTaskQuickActionHost} from '@/features/tasks/components/FocusedTaskQuickActionHost';
import {TaskEditor} from '@/features/tasks/components/TaskEditor';
import {RecurrenceDialogsHost} from '@/features/recurrence/components/RecurrenceDialogsHost';
import {AddProjectModal} from '@/components/navigation/AddProjectModal';
import {HelpModal} from '@/components/navigation/HelpModal';
import {NotificationActionHost} from '@/features/reminders/components/NotificationActionHost';
import {FilterBuilderDialog} from '@/features/filters/components/FilterBuilderDialog';
import {useKeyboardShortcuts} from '@/hooks/useKeyboardShortcuts';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useFilterStore} from '@/features/filters/stores/filterStore';

export function AppShell() {
  useKeyboardShortcuts();

  const refreshAllViews = useTaskStore((state) => state.refreshAllViews);
  const generateDueOccurrences = useTaskStore((state) => state.generateDueOccurrences);
  const refreshProjects = useProjectStore((state) => state.refreshProjects);
  const refreshLabels = useLabelStore((state) => state.refreshLabels);
  const fetchFilters = useFilterStore((state) => state.fetchFilters);

  useEffect(() => {
    void Promise.all([
      generateDueOccurrences(true).then(() => refreshAllViews()),
      refreshProjects(),
      refreshLabels(),
      fetchFilters(),
    ]);
  }, [generateDueOccurrences, refreshAllViews, refreshProjects, refreshLabels, fetchFilters]);

  useEffect(() => {
    const handleFocus = () => {
      void generateDueOccurrences();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void generateDueOccurrences();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [generateDueOccurrences]);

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

      <CommandPaletteModal />
      <GlobalSearchModal />
      <FilterBuilderDialog />
      <QuickAddTask />
      <FocusedTaskQuickActionHost />
      <TaskEditor />
      <RecurrenceDialogsHost />
      <AddProjectModal />
      <HelpModal />
      <NotificationActionHost />
    </div>
  );
}
