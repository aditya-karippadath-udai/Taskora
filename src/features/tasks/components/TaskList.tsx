import {useEffect, useMemo, useRef, useState} from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {ChevronDown, ChevronRight, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {TaskItem} from '@/features/tasks/components/TaskItem';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {useTaskActions} from '@/features/tasks/hooks/useTaskActions';
import type {
  PriorityFilter,
  SortDirection,
  Task,
  TaskGroupBy,
  TaskSortField,
  ViewDensity,
} from '@/features/tasks/types/task';
import {filterTasksByPriority, groupTasks, sortTasks} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';

const WINDOW_THRESHOLD = 120;
const WINDOW_STEP = 100;

export interface TaskListProps {
  tasks: Task[];
  scopeKey?: string;
  sortBy?: TaskSortField;
  sortDirection?: SortDirection;
  groupBy?: TaskGroupBy;
  priorityFilter?: PriorityFilter;
  enableReorder?: boolean;
  enableSelection?: boolean;
  enableWindowing?: boolean;
  showProjectContext?: boolean;
  density?: ViewDensity;
  showDescriptions?: boolean;
  showLabels?: boolean;
  showDueTimes?: boolean;
  highlightQuery?: string;
  sectionNamesById?: Record<string, string>;
  onInlineCreate?: (title: string) => Promise<void>;
  inlineCreatePlaceholder?: string;
}

export function TaskList({
  tasks,
  scopeKey,
  sortBy = 'manual',
  sortDirection = 'asc',
  groupBy = 'none',
  priorityFilter = 'all',
  enableReorder = true,
  enableSelection = true,
  enableWindowing = true,
  showProjectContext = true,
  density = 'comfortable',
  showDescriptions = true,
  showLabels = true,
  showDueTimes = true,
  highlightQuery,
  sectionNamesById,
  onInlineCreate,
  inlineCreatePlaceholder = 'Add a task...',
}: TaskListProps) {
  const [visibleLimit, setVisibleLimit] = useState(WINDOW_STEP);
  const [inlineTitle, setInlineTitle] = useState('');
  const [isCreatingInline, setIsCreatingInline] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);

  const selectedBulkIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const focusedTaskId = useSelectionStore((state) => state.focusedTaskId);
  const setFocusedTaskId = useSelectionStore((state) => state.setFocusedTaskId);
  const toggleTaskSelection = useSelectionStore((state) => state.toggleTaskSelection);

  const collapsedGroupsByScope = useViewPreferencesStore((state) => state.collapsedGroupsByScope);
  const toggleGroupCollapsed = useViewPreferencesStore((state) => state.toggleGroupCollapsed);

  const projects = useProjectStore((state) => state.projects);
  const reorderTasks = useTaskStore((state) => state.reorderTasks);

  const {
    deleteTarget,
    setDeleteTarget,
    moveTarget,
    setMoveTarget,
    handleSelectTask,
    handleToggleComplete,
    handlePriorityChange,
    handleToggleFavorite,
    confirmSoftDelete,
    menuHandlers,
  } = useTaskActions();

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  const {projectNamesById, projectColorsById} = useMemo(() => {
    const names: Record<string, string> = {};
    const colors: Record<string, string> = {};
    for (const p of projects) {
      names[p.id] = p.name;
      colors[p.id] = p.color;
    }
    return {projectNamesById: names, projectColorsById: colors};
  }, [projects]);

  const filteredAndSorted = useMemo(() => {
    const filtered = filterTasksByPriority(tasks, priorityFilter);
    return sortTasks(filtered, sortBy, sortDirection, {projectNamesById});
  }, [tasks, priorityFilter, sortBy, sortDirection, projectNamesById]);

  useEffect(() => {
    setVisibleLimit(WINDOW_STEP);
  }, [tasks.length, sortBy, sortDirection, groupBy, priorityFilter]);

  const isWindowed = enableWindowing && filteredAndSorted.length > WINDOW_THRESHOLD;
  const windowedTasks = useMemo(
    () => (isWindowed ? filteredAndSorted.slice(0, visibleLimit) : filteredAndSorted),
    [filteredAndSorted, isWindowed, visibleLimit],
  );
  const remainingCount = filteredAndSorted.length - windowedTasks.length;

  useEffect(() => {
    if (!isWindowed || remainingCount <= 0 || !sentinelRef.current) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleLimit((prev) => prev + WINDOW_STEP);
        }
      },
      {rootMargin: '200px'},
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [isWindowed, remainingCount]);

  const organizedGroups = useMemo(() => {
    return groupTasks(windowedTasks, groupBy, {
      projectNamesById,
      projectColorsById,
      sectionNamesById,
    });
  }, [windowedTasks, groupBy, projectNamesById, projectColorsById, sectionNamesById]);

  const canDrag =
    enableReorder &&
    sortBy === 'manual' &&
    sortDirection === 'asc' &&
    groupBy === 'none' &&
    priorityFilter === 'all' &&
    !isWindowed;

  const activeScope = scopeKey ?? 'default';
  const hasAnyBulkSelected =
    enableSelection &&
    Boolean(scopeKey) &&
    selectionScope === scopeKey &&
    selectedBulkIds.length > 0;

  const handleDragEnd = async (event: DragEndEvent) => {
    const {active, over} = event;
    if (!over || active.id === over.id || !canDrag) {
      return;
    }

    const flat = organizedGroups[0]?.tasks ?? [];
    const oldIndex = flat.findIndex((item) => item.id === active.id);
    const newIndex = flat.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    const reordered = arrayMove(flat, oldIndex, newIndex);
    try {
      await reorderTasks(
        reordered.map((t) => t.id),
        null,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save task order.');
    }
  };

  const handleInlineSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onInlineCreate) {
      return;
    }
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreatingInline(true);
    try {
      await onInlineCreate(trimmed);
      setInlineTitle('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to add task.');
    } finally {
      setIsCreatingInline(false);
    }
  };

  return (
    <>
      <div className="space-y-4">
        {organizedGroups.map((group) => {
          const isCollapsed =
            groupBy !== 'none' && Boolean(collapsedGroupsByScope[activeScope]?.[group.key]);

          return (
            <div key={group.key} className="space-y-1.5">
              {groupBy !== 'none' && (
                <button
                  type="button"
                  onClick={() => toggleGroupCollapsed(activeScope, group.key)}
                  className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left hover:bg-surface-hover/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 text-content-muted shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-content-muted shrink-0" />
                    )}
                    {group.color && (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{backgroundColor: group.color}}
                        aria-hidden="true"
                      />
                    )}
                    <h3 className="text-xs font-semibold text-content-secondary truncate">
                      {group.label}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-content-muted tabular-nums">
                    {group.tasks.length}
                  </span>
                </button>
              )}

              {!isCollapsed && (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={(event) => void handleDragEnd(event)}
                >
                  <SortableContext
                    items={group.tasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className={density === 'compact' ? 'space-y-1' : 'space-y-1.5'}>
                      {group.tasks.map((task) => (
                        <TaskItem
                          key={task.id}
                          task={task}
                          isSelected={isDetailsOpen && selectedTaskId === task.id}
                          isFocused={focusedTaskId === task.id}
                          isBulkSelected={
                            enableSelection &&
                            Boolean(scopeKey) &&
                            selectionScope === scopeKey &&
                            selectedBulkIds.includes(task.id)
                          }
                          hasAnyBulkSelected={hasAnyBulkSelected}
                          canDrag={canDrag}
                          showProjectContext={showProjectContext}
                          density={density}
                          showDescriptions={showDescriptions}
                          showLabels={showLabels}
                          showDueTimes={showDueTimes}
                          highlightQuery={highlightQuery}
                          onSelect={handleSelectTask}
                          onFocusTask={(t) => setFocusedTaskId(t.id)}
                          onToggleBulkSelect={
                            enableSelection && scopeKey
                              ? (t) => toggleTaskSelection(t.id, scopeKey)
                              : undefined
                          }
                          onToggleComplete={(t) => void handleToggleComplete(t)}
                          onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                          onToggleFavorite={(t) => void handleToggleFavorite(t)}
                          menuHandlers={menuHandlers}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          );
        })}

        {remainingCount > 0 && (
          <div ref={sentinelRef} className="flex items-center justify-center pt-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setVisibleLimit((prev) => prev + WINDOW_STEP)}
              className="font-mono text-xs tabular-nums"
            >
              Show more ({remainingCount} remaining)
            </Button>
          </div>
        )}

        {onInlineCreate && (
          <form
            onSubmit={(e) => void handleInlineSubmit(e)}
            className="flex items-center gap-2 rounded-lg border border-dashed border-border-default bg-surface-card/60 px-3 py-1.5 focus-within:border-accent-primary/60"
          >
            <Plus className="h-4 w-4 text-content-muted shrink-0" aria-hidden="true" />
            <Input
              value={inlineTitle}
              onChange={(e) => setInlineTitle(e.target.value)}
              placeholder={inlineCreatePlaceholder}
              disabled={isCreatingInline}
              className="h-8 border-transparent bg-transparent px-0 text-sm focus-visible:ring-0"
            />
            {inlineTitle.trim() && (
              <Button type="submit" size="sm" variant="primary" disabled={isCreatingInline}>
                Add
              </Button>
            )}
          </form>
        )}
      </div>

      <MoveToProjectDialog
        task={moveTarget}
        open={Boolean(moveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMoveTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Move task to Trash?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and any nested subtasks will be moved to Trash. You can restore them later from Completed / Trash.`
            : ''
        }
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => void confirmSoftDelete()}
      />
    </>
  );
}
