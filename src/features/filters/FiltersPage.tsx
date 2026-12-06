import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertCircle, CalendarClock, CalendarOff, Flame, Layers, Tag} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {TaskList} from '@/features/tasks/components/TaskList';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {getLocalTodayYmd, isTaskOverdue} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

type PresetFilterId =
  'high_priority' | 'overdue' | 'due_today' | 'no_due_date' | 'unlabeled' | 'all_active';

interface PresetFilterOption {
  id: PresetFilterId;
  label: string;
  description: string;
  icon: typeof Flame;
}

const PRESET_FILTERS: PresetFilterOption[] = [
  {
    id: 'high_priority',
    label: 'High Priority (P1 & P2)',
    description: 'Urgent and high-priority open tasks across all projects',
    icon: Flame,
  },
  {
    id: 'overdue',
    label: 'Overdue',
    description: 'Open tasks past their scheduled due date',
    icon: AlertCircle,
  },
  {
    id: 'due_today',
    label: 'Due Today',
    description: 'Open tasks scheduled for today',
    icon: CalendarClock,
  },
  {
    id: 'no_due_date',
    label: 'No Due Date',
    description: 'Open tasks without a scheduled date',
    icon: CalendarOff,
  },
  {
    id: 'unlabeled',
    label: 'Unlabeled',
    description: 'Open tasks that do not have any labels yet',
    icon: Tag,
  },
  {
    id: 'all_active',
    label: 'All Active Tasks',
    description: 'Every open root task across Inbox and projects',
    icon: Layers,
  },
];

export function FiltersPage() {
  const navigate = useNavigate();
  const allTasks = useTaskStore((state) => state.allTasks);
  const labels = useLabelStore((state) => state.labels);

  const [activePreset, setActivePreset] = useState<PresetFilterId>('high_priority');
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);

  const activeTasks = useMemo(() => allTasks.filter((task) => task.status === 'todo'), [allTasks]);

  const todayYmd = getLocalTodayYmd();

  const presetCounts = useMemo(
    () => ({
      high_priority: activeTasks.filter((t) => t.priority === 1 || t.priority === 2).length,
      overdue: activeTasks.filter((t) => isTaskOverdue(t, todayYmd)).length,
      due_today: activeTasks.filter((t) => t.dueDate === todayYmd).length,
      no_due_date: activeTasks.filter((t) => !t.dueDate).length,
      unlabeled: activeTasks.filter((t) => t.labels.length === 0).length,
      all_active: activeTasks.length,
    }),
    [activeTasks, todayYmd],
  );

  const matchingTasks = useMemo(() => {
    if (selectedLabelId) {
      return activeTasks.filter((task) =>
        task.labels.some((label) => label.id === selectedLabelId),
      );
    }

    switch (activePreset) {
      case 'high_priority':
        return activeTasks.filter((t) => t.priority === 1 || t.priority === 2);
      case 'overdue':
        return activeTasks.filter((t) => isTaskOverdue(t, todayYmd));
      case 'due_today':
        return activeTasks.filter((t) => t.dueDate === todayYmd);
      case 'no_due_date':
        return activeTasks.filter((t) => !t.dueDate);
      case 'unlabeled':
        return activeTasks.filter((t) => t.labels.length === 0);
      case 'all_active':
      default:
        return activeTasks;
    }
  }, [activeTasks, activePreset, selectedLabelId, todayYmd]);

  const selectedLabel = labels.find((l) => l.id === selectedLabelId) ?? null;
  const currentPresetMeta = PRESET_FILTERS.find((f) => f.id === activePreset)!;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
            Filters &amp; Views
          </h1>
          <p className="text-sm text-content-secondary">
            Slice across Inbox and all projects by priority, schedule state, or label.
          </p>
        </div>

        <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/labels')}>
          <Tag className="h-3.5 w-3.5" />
          Manage Labels ({labels.length})
        </Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Filter Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-1">
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-content-muted">
              Smart Filters
            </p>
            {PRESET_FILTERS.map((preset) => {
              const Icon = preset.icon;
              const isSelected = !selectedLabelId && activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedLabelId(null);
                    setActivePreset(preset.id);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-surface-active text-accent-primary font-medium'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{preset.label}</span>
                  </span>
                  <span className="font-mono text-xs text-content-muted tabular-nums">
                    {presetCounts[preset.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-2">
            <div className="flex items-center justify-between px-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Filter by Label
              </p>
              <button
                type="button"
                onClick={() => navigate('/labels')}
                className="text-xs font-medium text-accent-primary hover:text-accent-primary-hover cursor-pointer"
              >
                Edit
              </button>
            </div>

            {labels.length === 0 ? (
              <p className="px-2 py-2 text-xs text-content-muted">
                No labels yet. Create labels to slice tasks across projects.
              </p>
            ) : (
              <div className="space-y-1">
                {labels.map((label) => {
                  const active = selectedLabelId === label.id;
                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => setSelectedLabelId(label.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                        active
                          ? 'bg-surface-active text-content-main font-medium'
                          : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                      )}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{backgroundColor: label.color}}
                        />
                        <span className="truncate">{label.name}</span>
                      </span>
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {label.taskCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Filtered Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-card px-4 py-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-content-main truncate">
                {selectedLabel ? `Label: ${selectedLabel.name}` : currentPresetMeta.label}
              </h2>
              <p className="text-xs text-content-secondary">
                {selectedLabel
                  ? selectedLabel.description || 'Active tasks tagged with this label'
                  : currentPresetMeta.description}
              </p>
            </div>
            <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
              {matchingTasks.length} {matchingTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          {matchingTasks.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-xs text-content-muted">
                No active tasks match this filter right now.
              </CardContent>
            </Card>
          ) : (
            <TaskList tasks={matchingTasks} enableReorder={false} />
          )}
        </div>
      </div>
    </div>
  );
}
