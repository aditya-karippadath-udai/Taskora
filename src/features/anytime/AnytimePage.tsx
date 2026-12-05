import {useMemo, useState} from 'react';
import {Layers, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {SearchInput} from '@/components/ui/search-input';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {TaskList} from '@/features/tasks/components/TaskList';
import {TaskOrganizationBar} from '@/features/tasks/components/TaskOrganizationBar';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';

export function AnytimePage() {
  const [inlineTitle, setInlineTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const anytimeTasks = useTaskStore((state) => state.anytimeTasks);
  const isLoading = useTaskStore((state) => state.isLoading);
  const hasLoaded = useTaskStore((state) => state.hasLoaded);
  const createTask = useTaskStore((state) => state.createTask);

  const sortBy = useTaskStore((state) => state.sortBy);
  const sortDirection = useTaskStore((state) => state.sortDirection);
  const groupBy = useTaskStore((state) => state.groupBy);
  const priorityFilter = useTaskStore((state) => state.priorityFilter);
  const setSortBy = useTaskStore((state) => state.setSortBy);
  const setSortDirection = useTaskStore((state) => state.setSortDirection);
  const setGroupBy = useTaskStore((state) => state.setGroupBy);
  const setPriorityFilter = useTaskStore((state) => state.setPriorityFilter);

  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const filteredTasks = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return anytimeTasks;
    }
    return anytimeTasks.filter(
      (task) =>
        task.title.toLowerCase().includes(trimmed) ||
        (task.description ?? '').toLowerCase().includes(trimmed),
    );
  }, [anytimeTasks, searchQuery]);

  const handleInlineCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      await createTask({title: trimmed, dueDate: null});
      setInlineTitle('');
      toast.success(`Added "${trimmed}" to Anytime`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <PageHeader
        title="Anytime"
        description="Incomplete tasks without a fixed due date, ready whenever you have capacity."
        meta={`${anytimeTasks.length} unscheduled ${anytimeTasks.length === 1 ? 'task' : 'tasks'}`}
        actions={
          <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, null)}>
            <Plus className="h-4 w-4" />
            New Unscheduled Task
          </Button>
        }
      />

      <div className="grid gap-3 md:grid-cols-12">
        <form onSubmit={(e) => void handleInlineCreate(e)} className="flex gap-2 md:col-span-7">
          <Input
            value={inlineTitle}
            onChange={(e) => setInlineTitle(e.target.value)}
            placeholder="Add an unscheduled task and press Enter..."
            disabled={isCreating}
          />
          <Button type="submit" variant="secondary" disabled={isCreating || !inlineTitle.trim()}>
            Add
          </Button>
        </form>

        <div className="md:col-span-5">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Search Anytime tasks..."
            className="h-9"
          />
        </div>
      </div>

      <TaskOrganizationBar
        sortBy={sortBy}
        sortDirection={sortDirection}
        groupBy={groupBy}
        priorityFilter={priorityFilter}
        onSortByChange={setSortBy}
        onSortDirectionToggle={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
        onGroupByChange={setGroupBy}
        onPriorityFilterChange={setPriorityFilter}
      />

      {!hasLoaded && isLoading ? (
        <div className="py-10 flex justify-center">
          <LoadingIndicator label="Loading Anytime tasks..." />
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={searchQuery.trim() ? 'No matching unscheduled tasks' : 'No unscheduled tasks'}
          description={
            searchQuery.trim()
              ? 'Try another search query or reset filters.'
              : 'Tasks without a due date appear here automatically so you can pick them up anytime.'
          }
          actionLabel={searchQuery.trim() ? 'Clear Search' : 'Create Task'}
          onAction={() => {
            if (searchQuery.trim()) {
              setSearchQuery('');
            } else {
              openTaskEditor(null, null);
            }
          }}
        />
      ) : (
        <TaskList
          tasks={filteredTasks}
          sortBy={sortBy}
          sortDirection={sortDirection}
          groupBy={groupBy}
          priorityFilter={priorityFilter}
          enableReorder={!searchQuery.trim()}
          highlightQuery={searchQuery}
        />
      )}
    </div>
  );
}
