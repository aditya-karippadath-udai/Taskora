import {useEffect} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
import {toast} from 'sonner';
import {eventMatchesShortcut} from '@/config/shortcuts';
import {useShortcutStore} from '@/stores/shortcutStore';
import {useCommandPaletteStore} from '@/stores/commandPaletteStore';
import {useSearchStore} from '@/stores/searchStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import {
  performRedoWithFeedback,
  performUndoWithFeedback,
  toastWithUndo,
} from '@/features/undo/utils/undoToast';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }
  return target.isContentEditable;
}

export function isInteractiveControl(target: EventTarget | null): boolean {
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
  const location = useLocation();

  const customBindings = useShortcutStore((s) => s.customBindings);
  const getKeys = useShortcutStore((s) => s.getKeys);

  const isPaletteOpen = useCommandPaletteStore((s) => s.isOpen);
  const togglePalette = useCommandPaletteStore((s) => s.togglePalette);
  const closePalette = useCommandPaletteStore((s) => s.closePalette);

  const isSearchOpen = useSearchStore((s) => s.isOpen);
  const openSearch = useSearchStore((s) => s.openSearch);
  const closeSearch = useSearchStore((s) => s.closeSearch);

  const openQuickAdd = useUIStore((s) => s.openQuickAdd);
  const openTaskEditor = useUIStore((s) => s.openTaskEditor);
  const openFocusedQuickAction = useUIStore((s) => s.openFocusedQuickAction);
  const openRecurringDeleteDialog = useUIStore((s) => s.openRecurringDeleteDialog);
  const closeAllOverlays = useUIStore((s) => s.closeAllOverlays);
  const isQuickAddOpen = useUIStore((s) => s.isQuickAddOpen);
  const isTaskEditorOpen = useUIStore((s) => s.isTaskEditorOpen);
  const isAddProjectOpen = useUIStore((s) => s.isAddProjectOpen);
  const isHelpOpen = useUIStore((s) => s.isHelpOpen);
  const isShortcutsOpen = useUIStore((s) => s.isShortcutsOpen);
  const focusedQuickAction = useUIStore((s) => s.focusedQuickAction);
  const confirmExitOpen = useUIStore((s) => s.confirmExitOpen);

  const isDetailsOpen = useDetailsPanelStore((s) => s.isOpen);
  const selectedTask = useDetailsPanelStore((s) => s.selectedTask);
  const openTaskPanel = useDetailsPanelStore((s) => s.openTaskPanel);
  const closeDetails = useDetailsPanelStore((s) => s.closePanel);

  const focusedTaskId = useSelectionStore((s) => s.focusedTaskId);
  const allTasks = useTaskStore((s) => s.allTasks);
  const completeTask = useTaskStore((s) => s.completeTask);
  const reopenTask = useTaskStore((s) => s.reopenTask);
  const updateTask = useTaskStore((s) => s.updateTask);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const loadSubtasks = useTaskStore((s) => s.loadSubtasks);
  const loadTaskActivity = useTaskStore((s) => s.loadTaskActivity);

  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);

  const builderOpen = useFilterStore((s) => s.builderOpen);
  const openBuilder = useFilterStore((s) => s.openBuilder);
  const closeBuilder = useFilterStore((s) => s.closeBuilder);

  useEffect(() => {
    const hasOpenModal =
      isPaletteOpen ||
      isSearchOpen ||
      builderOpen ||
      isQuickAddOpen ||
      isTaskEditorOpen ||
      isAddProjectOpen ||
      isHelpOpen ||
      isShortcutsOpen ||
      Boolean(focusedQuickAction) ||
      confirmExitOpen;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Allow shortcut capture inputs inside Settings to capture raw keys uninterrupted
      if (event.target instanceof HTMLElement && event.target.dataset.shortcutRecorder === 'true') {
        return;
      }

      if (event.key === 'Escape') {
        if (isPaletteOpen) {
          event.preventDefault();
          closePalette();
          return;
        }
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
          isShortcutsOpen ||
          focusedQuickAction ||
          confirmExitOpen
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

      // Command Palette (Ctrl+K) works even inside standard search/text inputs
      if (eventMatchesShortcut(event, getKeys('command-palette'))) {
        event.preventDefault();
        closeSearch();
        closeAllOverlays();
        togglePalette();
        return;
      }

      // Global Search (Ctrl+F) overrides browser find cleanly unless user is inside a modal text editor
      if (eventMatchesShortcut(event, getKeys('global-search'))) {
        event.preventDefault();
        closePalette();
        closeAllOverlays();
        openSearch();
        return;
      }

      // Never trigger remaining global/task shortcuts while typing inside editable fields
      if (isEditableElement(event.target)) {
        return;
      }

      if (eventMatchesShortcut(event, getKeys('undo'))) {
        if (hasOpenModal) return;
        event.preventDefault();
        void performUndoWithFeedback();
        return;
      }

      if (eventMatchesShortcut(event, getKeys('redo'))) {
        if (hasOpenModal) return;
        event.preventDefault();
        void performRedoWithFeedback();
        return;
      }

      if (eventMatchesShortcut(event, getKeys('open-filter-builder'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        openBuilder();
        return;
      }

      if (eventMatchesShortcut(event, getKeys('quick-add'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        const ctx = resolveQuickAddContextFromLocation(
          location.pathname,
          location.search,
          projects,
          labels,
        );
        openQuickAdd(
          ctx.defaultDueDate,
          ctx.defaultProjectId,
          ctx.defaultSectionId,
          null,
          ctx.defaultLabelIds,
          ctx.contextLabel,
        );
        return;
      }

      if (eventMatchesShortcut(event, getKeys('nav-inbox'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        navigate('/inbox');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('nav-today'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        navigate('/today');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('nav-upcoming'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        navigate('/upcoming');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('nav-anytime'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        navigate('/anytime');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('nav-settings'))) {
        event.preventDefault();
        closePalette();
        closeSearch();
        closeAllOverlays();
        navigate('/settings');
        return;
      }

      // Focused Task single-key actions (blocked when modals open or focus sits on a button/link/menu)
      if (hasOpenModal || isInteractiveControl(event.target)) {
        return;
      }

      const activeId = focusedTaskId ?? selectedTask?.id ?? null;
      if (!activeId) return;
      const activeTask = allTasks.find((t) => t.id === activeId && !t.deletedAt);
      if (!activeTask) return;

      if (eventMatchesShortcut(event, getKeys('task-open'))) {
        event.preventDefault();
        openTaskPanel(activeTask);
        void loadSubtasks(activeTask.id);
        void loadTaskActivity(activeTask.id);
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-toggle'))) {
        event.preventDefault();
        const isRecurring = Boolean(activeTask.isRecurring || activeTask.recurrenceRuleId);
        if (activeTask.status === 'completed') {
          void reopenTask(activeTask.id)
            .then(() => toastWithUndo(`Reopened "${activeTask.title}"`))
            .catch((error: unknown) => {
              toast.error(error instanceof Error ? error.message : 'Unable to update task status.');
            });
        } else {
          void completeTask(activeTask.id)
            .then(() => {
              if (isRecurring) {
                toast.success(`Completed "${activeTask.title}"`);
              } else {
                toastWithUndo(`Completed "${activeTask.title}"`);
              }
            })
            .catch((error: unknown) => {
              toast.error(error instanceof Error ? error.message : 'Unable to update task status.');
            });
        }
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-edit'))) {
        event.preventDefault();
        openTaskEditor(activeTask);
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-delete'))) {
        event.preventDefault();
        if (activeTask.isRecurring || activeTask.recurrenceRuleId) {
          openRecurringDeleteDialog(activeTask);
        } else {
          void deleteTask(activeTask.id)
            .then(() => toastWithUndo(`Moved "${activeTask.title}" to Trash`))
            .catch((error: unknown) => {
              toast.error(error instanceof Error ? error.message : 'Unable to delete task.');
            });
        }
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-priority'))) {
        event.preventDefault();
        openFocusedQuickAction(activeTask.id, 'priority');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-favorite'))) {
        event.preventDefault();
        void updateTask({id: activeTask.id, isFavorite: !activeTask.isFavorite})
          .then(() =>
            toastWithUndo(activeTask.isFavorite ? 'Removed from favorites' : 'Marked as favorite'),
          )
          .catch((error: unknown) => {
            toast.error(error instanceof Error ? error.message : 'Unable to toggle favorite.');
          });
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-due-date'))) {
        event.preventDefault();
        openFocusedQuickAction(activeTask.id, 'dueDate');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-label'))) {
        event.preventDefault();
        openFocusedQuickAction(activeTask.id, 'labels');
        return;
      }

      if (eventMatchesShortcut(event, getKeys('task-move'))) {
        event.preventDefault();
        openTaskPanel(activeTask);
        toast.info('Choose a project or section in the task details panel.');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    customBindings,
    getKeys,
    navigate,
    location.pathname,
    location.search,
    isPaletteOpen,
    togglePalette,
    closePalette,
    isSearchOpen,
    openSearch,
    closeSearch,
    openQuickAdd,
    openTaskEditor,
    openFocusedQuickAction,
    openRecurringDeleteDialog,
    closeAllOverlays,
    isQuickAddOpen,
    isTaskEditorOpen,
    isAddProjectOpen,
    isHelpOpen,
    isShortcutsOpen,
    focusedQuickAction,
    confirmExitOpen,
    isDetailsOpen,
    selectedTask,
    openTaskPanel,
    closeDetails,
    focusedTaskId,
    allTasks,
    completeTask,
    reopenTask,
    updateTask,
    deleteTask,
    loadSubtasks,
    loadTaskActivity,
    projects,
    labels,
    builderOpen,
    openBuilder,
    closeBuilder,
  ]);
}
