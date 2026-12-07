import {useMemo, useState} from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {CalendarDays, ChevronLeft, ChevronRight, Clock, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {IconButton} from '@/components/ui/icon-button';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskList} from '@/features/tasks/components/TaskList';
import type {Task} from '@/features/tasks/types/task';
import {
  PRIORITY_META,
  addDaysToYmdString,
  formatLongLocalDate,
  getLocalTodayYmd,
  getMonthGridDays,
  getWeekDaysYmd,
  parseLocalYmd,
} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

export type CalendarViewMode = 'daily' | 'weekly' | 'monthly';

export interface CalendarViewProps {
  tasks: Task[];
  mode: CalendarViewMode;
  onModeChange: (mode: CalendarViewMode) => void;
  selectedDateYmd: string;
  onSelectDateYmd: (ymd: string) => void;
  showCompleted?: boolean;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function DraggableCalendarTaskChip({
  task,
  compact = false,
  onSelect,
  onToggleComplete,
}: {
  task: Task;
  compact?: boolean;
  onSelect: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
}) {
  const {attributes, listeners, setNodeRef, isDragging} = useDraggable({
    id: task.id,
  });

  const isCompleted = task.status === 'completed';

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(task);
      }}
      className={cn(
        'group flex items-center gap-1.5 rounded border px-1.5 py-1 text-xs transition-colors cursor-pointer',
        isDragging && 'opacity-40',
        isCompleted
          ? 'border-border-subtle bg-surface-secondary/50 text-content-muted line-through'
          : 'border-border-subtle bg-surface-card text-content-main hover:border-accent-primary/40 hover:bg-surface-hover/70',
      )}
    >
      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
        <TaskCheckbox
          checked={isCompleted}
          priority={task.priority}
          onToggle={() => onToggleComplete(task)}
          label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
        />
      </div>
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{backgroundColor: PRIORITY_META[task.priority].colorHex}}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
      {!compact && task.dueTime && (
        <span className="font-mono text-[10px] text-content-muted tabular-nums shrink-0">
          {task.dueTime}
        </span>
      )}
    </div>
  );
}

function DroppableDayCell({
  ymd,
  className,
  onClick,
  children,
}: {
  ymd: string;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const {setNodeRef, isOver} = useDroppable({id: `cal-day:${ymd}`});
  return (
    <div
      ref={setNodeRef}
      onClick={onClick}
      className={cn(
        className,
        isOver && 'ring-2 ring-inset ring-accent-primary/60 bg-accent-primary-subtle/20',
      )}
    >
      {children}
    </div>
  );
}

export function CalendarView({
  tasks,
  mode,
  onModeChange,
  selectedDateYmd,
  onSelectDateYmd,
  showCompleted = false,
}: CalendarViewProps) {
  const [activeDragTaskId, setActiveDragTaskId] = useState<string | null>(null);
  const [addingDateYmd, setAddingDateYmd] = useState<string | null>(null);
  const [inlineTitle, setInlineTitle] = useState('');
  const [dailyInlineTitle, setDailyInlineTitle] = useState('');

  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);

  const todayYmd = getLocalTodayYmd();

  const sensors = useSensors(useSensor(PointerSensor, {activationConstraint: {distance: 6}}));

  const visibleTasks = useMemo(
    () => (showCompleted ? tasks : tasks.filter((t) => t.status === 'todo')),
    [tasks, showCompleted],
  );

  const tasksByYmd = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of visibleTasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate);
      if (list) {
        list.push(task);
      } else {
        map.set(task.dueDate, [task]);
      }
    }
    for (const [, list] of map) {
      list.sort((a, b) => {
        const timeA = a.dueTime ?? '99:99';
        const timeB = b.dueTime ?? '99:99';
        if (timeA !== timeB) return timeA.localeCompare(timeB);
        return a.priority - b.priority || a.position - b.position;
      });
    }
    return map;
  }, [visibleTasks]);

  const selectedAnchorDate = useMemo(() => parseLocalYmd(selectedDateYmd), [selectedDateYmd]);

  const monthCells = useMemo(
    () => getMonthGridDays(selectedAnchorDate.getFullYear(), selectedAnchorDate.getMonth()),
    [selectedAnchorDate],
  );

  const weekDays = useMemo(() => getWeekDaysYmd(selectedDateYmd), [selectedDateYmd]);

  const activeDragTask = useMemo(
    () => tasks.find((t) => t.id === activeDragTaskId) ?? null,
    [tasks, activeDragTaskId],
  );

  const headerLabel = useMemo(() => {
    if (mode === 'monthly') {
      return new Intl.DateTimeFormat('en-US', {month: 'long', year: 'numeric'}).format(
        selectedAnchorDate,
      );
    }
    if (mode === 'weekly') {
      const start = parseLocalYmd(weekDays[0]);
      const end = parseLocalYmd(weekDays[6]);
      const startFmt = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric'}).format(
        start,
      );
      const endFmt = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(end);
      return `${startFmt} – ${endFmt}`;
    }
    return formatLongLocalDate(selectedDateYmd);
  }, [mode, selectedAnchorDate, weekDays, selectedDateYmd]);

  const handleShiftPeriod = (direction: -1 | 1) => {
    if (mode === 'daily') {
      onSelectDateYmd(addDaysToYmdString(selectedDateYmd, direction));
      return;
    }
    if (mode === 'weekly') {
      onSelectDateYmd(addDaysToYmdString(selectedDateYmd, direction * 7));
      return;
    }
    const nextMonth = new Date(
      selectedAnchorDate.getFullYear(),
      selectedAnchorDate.getMonth() + direction,
      1,
    );
    onSelectDateYmd(getLocalTodayYmd(nextMonth));
  };

  const handleSelectTask = (task: Task) => {
    openTaskPanel(task);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
  };

  const handleToggleComplete = async (task: Task) => {
    try {
      if (task.status === 'completed') {
        await reopenTask(task.id);
      } else {
        await completeTask(task.id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task.');
    }
  };

  const handleInlineCreateForDate = async (event: React.FormEvent, ymd: string) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) return;
    try {
      await createTask({title: trimmed, dueDate: ymd});
      setInlineTitle('');
      setAddingDateYmd(null);
      toast.success(`Scheduled "${trimmed}" for ${ymd}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to schedule task.');
    }
  };

  const handleDailyInlineCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = dailyInlineTitle.trim();
    if (!trimmed) return;
    try {
      await createTask({title: trimmed, dueDate: selectedDateYmd});
      setDailyInlineTitle('');
      toast.success(`Scheduled "${trimmed}" for ${formatLongLocalDate(selectedDateYmd)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to schedule task.');
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragTaskId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragTaskId(null);
    const {active, over} = event;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith('cal-day:')) return;
    const targetYmd = overId.slice('cal-day:'.length);
    const draggedId = String(active.id);
    const task = tasks.find((t) => t.id === draggedId);
    if (!task || task.dueDate === targetYmd) return;

    try {
      await updateTask({id: task.id, dueDate: targetYmd});
      toast.success(`Moved "${task.title}" to ${targetYmd}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reschedule task.');
    }
  };

  // Daily breakdown
  const dailyTasks = useMemo(
    () => tasksByYmd.get(selectedDateYmd) ?? [],
    [tasksByYmd, selectedDateYmd],
  );
  const dailyAllDay = useMemo(() => dailyTasks.filter((t) => !t.dueTime), [dailyTasks]);
  const dailyTimed = useMemo(
    () =>
      dailyTasks
        .filter((t) => Boolean(t.dueTime))
        .sort((a, b) => (a.dueTime ?? '').localeCompare(b.dueTime ?? '')),
    [dailyTasks],
  );
  const overdueForToday = useMemo(
    () =>
      selectedDateYmd === todayYmd
        ? tasks.filter(
            (t) => t.status === 'todo' && Boolean(t.dueDate) && (t.dueDate ?? '') < todayYmd,
          )
        : [],
    [tasks, selectedDateYmd, todayYmd],
  );

  return (
    <div className="space-y-4">
      {/* Calendar Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-card px-4 py-3">
        <div className="flex items-center gap-2">
          <IconButton label="Previous period" size="sm" onClick={() => handleShiftPeriod(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onSelectDateYmd(todayYmd)}
          >
            Today
          </Button>
          <IconButton label="Next period" size="sm" onClick={() => handleShiftPeriod(1)}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
          <h2 className="ml-2 font-display text-base font-semibold text-content-main tabular-nums">
            {headerLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-border-default bg-surface-secondary/50 p-0.5"
            role="group"
            aria-label="Calendar view mode"
          >
            {(['daily', 'weekly', 'monthly'] as CalendarViewMode[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onModeChange(item)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer',
                  mode === item
                    ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                {item}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => openQuickAdd(selectedDateYmd)}
          >
            Quick Add
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => openTaskEditor(null, selectedDateYmd)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add on {selectedDateYmd === todayYmd ? 'Today' : selectedDateYmd}
          </Button>
        </div>
      </div>

      {/* Monthly Calendar */}
      {mode === 'monthly' && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={(e) => void handleDragEnd(e)}
        >
          <div className="overflow-hidden rounded-xl border border-border-default bg-surface-card">
            <div className="grid grid-cols-7 border-b border-border-default bg-surface-secondary/60">
              {WEEKDAY_LABELS.map((day) => (
                <div
                  key={day}
                  className="px-3 py-2 text-xs font-semibold text-content-secondary border-r last:border-r-0 border-border-subtle"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayTasks = tasksByYmd.get(cell.ymd) ?? [];
                const activeCount = dayTasks.filter((t) => t.status === 'todo').length;
                const completedCount = dayTasks.filter((t) => t.status === 'completed').length;
                const isToday = cell.ymd === todayYmd;
                const isSelected = cell.ymd === selectedDateYmd;

                return (
                  <DroppableDayCell
                    key={cell.ymd}
                    ymd={cell.ymd}
                    onClick={() => onSelectDateYmd(cell.ymd)}
                    className={cn(
                      'group min-h-32 border-r border-b border-border-subtle p-2 flex flex-col gap-1.5 transition-colors cursor-pointer',
                      '[&:nth-child(7n)]:border-r-0',
                      !cell.inCurrentMonth && 'bg-surface-secondary/35',
                      isSelected && 'bg-accent-primary-subtle/20',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDateYmd(cell.ymd);
                          onModeChange('daily');
                        }}
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums transition-colors cursor-pointer',
                          isToday
                            ? 'bg-accent-primary text-white font-semibold'
                            : cell.inCurrentMonth
                              ? 'text-content-main hover:bg-surface-hover'
                              : 'text-content-muted hover:bg-surface-hover',
                        )}
                      >
                        {cell.dayNumber}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {activeCount > 0 && (
                          <span className="font-mono text-[10px] text-content-muted tabular-nums">
                            {activeCount}
                          </span>
                        )}
                        {completedCount > 0 && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-accent-secondary"
                            title={`${completedCount} completed`}
                          />
                        )}
                        <button
                          type="button"
                          aria-label={`Schedule task on ${cell.ymd}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAddingDateYmd(cell.ymd);
                            setInlineTitle('');
                          }}
                          className="rounded p-0.5 text-content-muted opacity-0 group-hover:opacity-100 hover:bg-surface-hover hover:text-content-main cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-1 overflow-hidden">
                      {dayTasks.slice(0, 3).map((task) => (
                        <DraggableCalendarTaskChip
                          key={task.id}
                          task={task}
                          compact
                          onSelect={handleSelectTask}
                          onToggleComplete={(t) => void handleToggleComplete(t)}
                        />
                      ))}
                      {dayTasks.length > 3 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDateYmd(cell.ymd);
                            onModeChange('daily');
                          }}
                          className="w-full text-left px-1 font-mono text-[11px] text-accent-primary hover:underline cursor-pointer tabular-nums"
                        >
                          +{dayTasks.length - 3} more
                        </button>
                      )}
                    </div>

                    {addingDateYmd === cell.ymd && (
                      <form
                        onSubmit={(e) => void handleInlineCreateForDate(e, cell.ymd)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1"
                      >
                        <Input
                          value={inlineTitle}
                          onChange={(e) => setInlineTitle(e.target.value)}
                          placeholder="Add task..."
                          autoFocus
                          onBlur={() => {
                            if (!inlineTitle.trim()) setAddingDateYmd(null);
                          }}
                          className="h-7 text-xs"
                        />
                      </form>
                    )}
                  </DroppableDayCell>
                );
              })}
            </div>
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <div className="rounded border border-accent-primary bg-surface-elevated px-2.5 py-1.5 text-xs font-medium text-content-main shadow-(--shadow-elevated)">
                {activeDragTask.title}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Weekly Calendar */}
      {mode === 'weekly' && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={(e) => void handleDragEnd(e)}
        >
          <div className="grid gap-3 md:grid-cols-7">
            {weekDays.map((ymd) => {
              const dateObj = parseLocalYmd(ymd);
              const dayTasks = tasksByYmd.get(ymd) ?? [];
              const isToday = ymd === todayYmd;
              const isSelected = ymd === selectedDateYmd;

              return (
                <DroppableDayCell
                  key={ymd}
                  ymd={ymd}
                  onClick={() => onSelectDateYmd(ymd)}
                  className={cn(
                    'flex min-h-80 flex-col rounded-xl border bg-surface-card p-3 transition-colors',
                    isToday
                      ? 'border-accent-primary/60'
                      : isSelected
                        ? 'border-border-strong'
                        : 'border-border-default',
                  )}
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-border-subtle pb-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDateYmd(ymd);
                        onModeChange('daily');
                      }}
                      className="text-left hover:text-accent-primary transition-colors cursor-pointer"
                    >
                      <p className="text-[11px] font-semibold uppercase text-content-muted">
                        {new Intl.DateTimeFormat('en-US', {weekday: 'short'}).format(dateObj)}
                      </p>
                      <p
                        className={cn(
                          'font-mono text-sm font-semibold tabular-nums',
                          isToday ? 'text-accent-primary' : 'text-content-main',
                        )}
                      >
                        {new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric'}).format(
                          dateObj,
                        )}
                      </p>
                    </button>

                    <span className="font-mono text-xs text-content-muted tabular-nums">
                      {dayTasks.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-1.5 overflow-y-auto">
                    {dayTasks.map((task) => (
                      <DraggableCalendarTaskChip
                        key={task.id}
                        task={task}
                        onSelect={handleSelectTask}
                        onToggleComplete={(t) => void handleToggleComplete(t)}
                      />
                    ))}
                    {dayTasks.length === 0 && (
                      <p className="py-4 text-center text-[11px] text-content-muted">No tasks</p>
                    )}
                  </div>

                  <div className="mt-2 pt-2 border-t border-border-subtle">
                    {addingDateYmd === ymd ? (
                      <form
                        onSubmit={(e) => void handleInlineCreateForDate(e, ymd)}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Input
                          value={inlineTitle}
                          onChange={(e) => setInlineTitle(e.target.value)}
                          placeholder="New task..."
                          autoFocus
                          onBlur={() => {
                            if (!inlineTitle.trim()) setAddingDateYmd(null);
                          }}
                          className="h-7 text-xs"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAddingDateYmd(ymd);
                          setInlineTitle('');
                        }}
                        className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-xs text-content-secondary hover:bg-surface-hover hover:text-content-main cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </DroppableDayCell>
              );
            })}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <div className="rounded border border-accent-primary bg-surface-elevated px-2.5 py-1.5 text-xs font-medium text-content-main shadow-(--shadow-elevated)">
                {activeDragTask.title}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Daily Calendar */}
      {mode === 'daily' && (
        <div className="space-y-6">
          <form onSubmit={(e) => void handleDailyInlineCreate(e)} className="flex gap-2">
            <Input
              value={dailyInlineTitle}
              onChange={(e) => setDailyInlineTitle(e.target.value)}
              placeholder={`Add a task for ${formatLongLocalDate(selectedDateYmd)}...`}
            />
            <Button type="submit" variant="secondary" disabled={!dailyInlineTitle.trim()}>
              Schedule
            </Button>
          </form>

          {overdueForToday.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-status-danger">
                Overdue ({overdueForToday.length})
              </h3>
              <TaskList tasks={overdueForToday} enableReorder={false} />
            </section>
          )}

          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-content-secondary">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>All-Day Tasks ({dailyAllDay.length})</span>
            </div>
            {dailyAllDay.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-default px-4 py-5 text-xs text-content-muted">
                No all-day tasks scheduled for {formatLongLocalDate(selectedDateYmd)}.
              </p>
            ) : (
              <TaskList tasks={dailyAllDay} enableReorder={false} />
            )}
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-content-secondary">
              <Clock className="h-3.5 w-3.5" />
              <span>Scheduled Tasks ({dailyTimed.length})</span>
            </div>
            {dailyTimed.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-default px-4 py-5 text-xs text-content-muted">
                No timed tasks scheduled for {formatLongLocalDate(selectedDateYmd)}.
              </p>
            ) : (
              <TaskList tasks={dailyTimed} enableReorder={false} />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
