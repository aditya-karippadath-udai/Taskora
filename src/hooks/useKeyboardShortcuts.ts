import {useEffect} from 'react';
import {useNavigate} from 'react-router-dom';
import {toast} from 'sonner';
import {useSearchStore} from '@/stores/searchStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useFilterStore} from '@/features/filters/stores/filterStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }
  return target.isContentEditable;
}

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (isEditableElement(target)) {
    return true;
  }
  return Boolean(
    target.closest(
      'button, a, [role="button"], [role="checkbox"], [role="menuitem"], [role="option"]',
    ),
  );
}

export function useKeyboardShortcuts(): void {
  const navigate = useNavigate();
  const isSearchOpen = useSearchStore((state) => state.isOpen);
  const toggleSearch = useSearchStore((state) => state.toggleSearch);
  const closeSearch = useSearchStore((state) => state.closeSearch);

  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const closeAllOverlays = useUIStore((state) => state.closeAllOverlays);
  const isQuickAddOpen = useUIStore((state) => state.isQuickAddOpen);
  const isTaskEditorOpen = useUIStore((state) => state.isTaskEditorOpen);
  const isAddProjectOpen = useUIStore((state) => state.isAddProjectOpen);
  const isHelpOpen = useUIStore((state) => state.isHelpOpen);
  const isShortcutsOpen = useUIStore((state) => state.isShortcutsOpen);

  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const closeDetails = useDetailsPanelStore((state) => state.closePanel);

  const focusedTaskId = useSelectionStore((state) => state.focusedTaskId);
  const allTasks = useTaskStore((state) => state.allTasks);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const builderOpen = useFilterStore((state) => state.builderOpen);
  const openBuilder = useFilterStore((state) => state.openBuilder);
  const closeBuilder = useFilterStore((state) => state.closeBuilder);

  useEffect(() => {
    const hasOpenModal =
      isSearchOpen ||
      builderOpen ||
      isQuickAddOpen ||
      isTaskEditorOpen ||
      isAddProjectOpen ||
      isHelpOpen ||
      isShortcutsOpen;

    const handleKeyDown = (event: KeyboardEvent) => {
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (event.key === 'Escape') {
        if (isSearchOpen) {
          event.preventDefault();
          closeSearch();
          return;
        }
        if (builderOpen) {
          event.preventDefault();
          closeBuilder();
          return;
        }
        if (
          isQuickAddOpen ||
          isTaskEditorOpen ||
          isAddProjectOpen ||
          isHelpOpen ||
          isShortcutsOpen
        ) {
          event.preventDefault();
          closeAllOverlays();
          return;
        }
        if (isDetailsOpen && !isEditableElement(event.target)) {
          event.preventDefault();
          closeDetails();
        }
        return;
      }

      // Focused task quick actions (Enter to open details, Space to complete/reopen)
      if (!hasPrimaryModifier && !event.altKey && !event.shiftKey && !hasOpenModal) {
        if (
          (event.key === 'Enter' || event.key === ' ') &&
          focusedTaskId &&
          !isInteractiveControl(event.target)
        ) {
          const focusedTask = allTasks.find((t) => t.id === focusedTaskId && !t.deletedAt);
          if (!focusedTask) {
            return;
          }

          if (event.key === 'Enter') {
            event.preventDefault();
            openTaskPanel(focusedTask);
            void loadSubtasks(focusedTask.id);
            void loadTaskActivity(focusedTask.id);
            return;
          }

          if (event.key === ' ') {
            event.preventDefault();
            if (focusedTask.status === 'completed') {
              void reopenTask(focusedTask.id)
                .then(() => toast.success(`Reopened "${focusedTask.title}"`))
                .catch((error: unknown) => {
                  toast.error(
                    error instanceof Error ? error.message : 'Unable to update task status.',
                  );
                });
            } else {
              void completeTask(focusedTask.id)
                .then(() => toast.success(`Completed "${focusedTask.title}"`))
                .catch((error: unknown) => {
                  toast.error(
                    error instanceof Error ? error.message : 'Unable to update task status.',
                  );
                });
            }
            return;
          }
        }
        return;
      }

      if (hasPrimaryModifier && event.shiftKey && !event.altKey && key === 'f') {
        event.preventDefault();
        closeSearch();
        closeAllOverlays();
        openBuilder();
        return;
      }

      if (!hasPrimaryModifier || event.altKey || event.shiftKey) {
        return;
      }

      // Allow Ctrl+K even if cursor is inside search or another non-modal input,
      // but guard navigation/action shortcuts while typing in text fields.
      if (key === 'k') {
        event.preventDefault();
        closeAllOverlays();
        toggleSearch();
        return;
      }

      if (isEditableElement(event.target)) {
        return;
      }

      switch (key) {
        case 'n':
          event.preventDefault();
          closeSearch();
          openQuickAdd(null);
          break;
        case '1':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/inbox');
          break;
        case '2':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/today');
          break;
        case '3':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/upcoming');
          break;
        case '4':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/anytime');
          break;
        case ',':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/settings');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    navigate,
    isSearchOpen,
    toggleSearch,
    closeSearch,
    openQuickAdd,
    closeAllOverlays,
    isQuickAddOpen,
    isTaskEditorOpen,
    isAddProjectOpen,
    isHelpOpen,
    isShortcutsOpen,
    isDetailsOpen,
    openTaskPanel,
    closeDetails,
    focusedTaskId,
    allTasks,
    completeTask,
    reopenTask,
    loadSubtasks,
    loadTaskActivity,
    builderOpen,
    openBuilder,
    closeBuilder,
  ]);
}
