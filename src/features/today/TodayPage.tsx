import {useState} from 'react';
import {AlertCircle, CalendarCheck2, CalendarDays, CheckCircle2, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {SectionHeader} from '@/components/common/section-header';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {TaskList} from '@/features/tasks/components/TaskList';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {formatWorkspaceDate} from '@/utils/date';

export function TodayPage() {
  const [inlineTitle, setInlineTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [showCompletedToday, setShowCompletedToday] = useState(true);

  const todayTasks = useTaskStore((state) => state.todayTasks);
  const isLoading = useTaskStore((state) => state.isLoading);
  const hasLoaded = useTaskStore((state) => state.hasLoaded);
  const error = useTaskStore((state) => state.error);
  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const refreshAllViews = useTaskStore((state) => state.refreshAllViews);

  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const todayYmd = getLocalTodayYmd();

  const handleCreateTodayTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      await createTask({title: trimmed, dueDate: todayYmd});
      setInlineTitle('');
      toast.success(`Scheduled "${trimmed}" for Today`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRescheduleAllOverdueToToday = async () => {
    try {
      await Promise.all(
        todayTasks.overdue.map((task) => updateTask({id: task.id, dueDate: todayYmd})),
      );
      toast.success('Rescheduled overdue tasks to Today');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reschedule tasks.');
    }
  };

  const totalPending = todayTasks.overdue.length + todayTasks.dueToday.length;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Today"
        description={`Daily focus agenda for ${formatWorkspaceDate()}.`}
        meta={`${todayTasks.dueToday.length} due today · ${todayTasks.overdue.length} overdue · ${todayTasks.completedToday.length} completed today`}
        actions={
          <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, todayYmd)}>
            <Plus className="h-4 w-4" />
            Add for Today
          </Button>
        }
      />

      {/* Quick Inline Add Scheduled for Today */}
      <form onSubmit={(e) => void handleCreateTodayTask(e)} className="flex gap-2">
        <Input
          value={inlineTitle}
          onChange={(e) => setInlineTitle(e.target.value)}
          placeholder="Add a task scheduled for today and press Enter..."
          disabled={isCreating}
        />
        <Button type="submit" variant="secondary" disabled={isCreating || !inlineTitle.trim()}>
          Schedule Today
        </Button>
      </form>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-status-danger/30 bg-status-danger-subtle px-4 py-3 text-sm text-status-danger">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={() => void refreshAllViews()}>
            Retry
          </Button>
        </div>
      )}

      {!hasLoaded && isLoading ? (
        <div className="py-10 flex justify-center">
          <LoadingIndicator label="Loading Today's schedule..." />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Overdue Section */}
          {todayTasks.overdue.length > 0 && (
            <section className="space-y-3">
              <SectionHeader
                title={`Overdue (${todayTasks.overdue.length})`}
                subtitle="Incomplete tasks scheduled before today"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRescheduleAllOverdueToToday()}
                  >
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    Reschedule all to Today
                  </Button>
                }
              />
              <div className="rounded-xl border border-status-danger/30 bg-status-danger-subtle/30 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-status-danger">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Action needed on past-due tasks</span>
                </div>
                <TaskList tasks={todayTasks.overdue} enableReorder={false} />
              </div>
            </section>
          )}

          {/* Due Today Section */}
          <section className="space-y-3">
            <SectionHeader
              title={`Due Today (${todayTasks.dueToday.length})`}
              subtitle="Tasks scheduled for today's local calendar date"
            />
            {todayTasks.dueToday.length === 0 && totalPending === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Nothing scheduled for today"
                description="Schedule tasks with today's date or add a new task above to plan your day."
                actionLabel="Schedule a Task"
                onAction={() => openTaskEditor(null, todayYmd)}
              />
            ) : todayTasks.dueToday.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border-default bg-surface-card px-4 py-6 text-center text-sm text-content-secondary">
                No remaining tasks due today. Review your overdue items above to catch up.
              </div>
            ) : (
              <TaskList tasks={todayTasks.dueToday} enableReorder />
            )}
          </section>

          {/* Completed Today Section */}
          {todayTasks.completedToday.length > 0 && (
            <section className="space-y-3">
              <SectionHeader
                title={`Completed Today (${todayTasks.completedToday.length})`}
                subtitle="Tasks finished or scheduled for today that are now complete"
                action={
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowCompletedToday((prev) => !prev)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-accent-secondary" />
                    {showCompletedToday ? 'Hide' : 'Show'}
                  </Button>
                }
              />
              {showCompletedToday && (
                <TaskList tasks={todayTasks.completedToday} enableReorder={false} />
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
