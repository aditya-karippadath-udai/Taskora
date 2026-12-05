import {useMemo} from 'react';
import {CalendarRange, Plus} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Button} from '@/components/ui/button';
import {TaskList} from '@/features/tasks/components/TaskList';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {addDaysLocalYmd, getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

export function UpcomingPage() {
  const allTasks = useTaskStore((state) => state.allTasks);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const todayYmd = getLocalTodayYmd();
  const tomorrowYmd = addDaysLocalYmd(1);

  const futureTasks = useMemo(
    () =>
      allTasks
        .filter((t) => t.status === 'todo' && t.dueDate !== null && t.dueDate > todayYmd)
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    [allTasks, todayYmd],
  );

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Upcoming"
        description="Chronological view of tasks scheduled after today."
        meta={`${futureTasks.length} upcoming ${futureTasks.length === 1 ? 'task' : 'tasks'} · Full calendar grid arrives in a later phase`}
        actions={
          <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, tomorrowYmd)}>
            <Plus className="h-4 w-4" />
            Schedule Future Task
          </Button>
        }
      />

      {futureTasks.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No upcoming tasks scheduled"
          description="Tasks with due dates after today appear here automatically. Changing any task's due date updates this list immediately."
          actionLabel="Schedule for Tomorrow"
          onAction={() => openTaskEditor(null, tomorrowYmd)}
        />
      ) : (
        <TaskList tasks={futureTasks} groupBy="due_date" enableReorder={false} />
      )}
    </div>
  );
}
