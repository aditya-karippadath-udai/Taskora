import {useMemo, useState} from 'react';
import {Plus, Target} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {GoalCreationDialog} from '@/features/productivity/components/GoalCreationDialog';
import {GoalHistoryDialog} from '@/features/productivity/components/GoalHistoryDialog';
import {GoalProgressCard} from '@/features/productivity/components/GoalProgressCard';
import {StreakCard} from '@/features/productivity/components/StreakCard';
import {useGoals} from '@/features/productivity/hooks/useGoals';
import {useStreaks} from '@/features/productivity/hooks/useStreaks';
import type {GoalWithProgress} from '@/features/productivity/types/goals';

type GoalFilterTab = 'active' | 'completed' | 'paused' | 'all';

export function ProductivityGoalsPage() {
  const {
    goals,
    goalHistoryById,
    isLoading,
    loadGoalHistory,
    createGoal,
    updateGoal,
    deleteGoal,
    duplicateGoal,
    pauseGoal,
    resumeGoal,
    resetGoalPeriod,
  } = useGoals(true);

  const {streakHistory} = useStreaks(60, true);

  const [tab, setTab] = useState<GoalFilterTab>('active');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalWithProgress | null>(null);
  const [historyTarget, setHistoryTarget] = useState<GoalWithProgress | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GoalWithProgress | null>(null);

  const filteredGoals = useMemo(() => {
    switch (tab) {
      case 'active':
        return goals.filter((g) => g.goal.isActive && !g.goal.isPaused);
      case 'completed':
        return goals.filter((g) => g.isCompleted || g.status === 'completed');
      case 'paused':
        return goals.filter((g) => g.goal.isPaused || g.status === 'paused');
      case 'all':
      default:
        return goals;
    }
  }, [goals, tab]);

  const counts = useMemo(
    () => ({
      active: goals.filter((g) => g.goal.isActive && !g.goal.isPaused).length,
      completed: goals.filter((g) => g.isCompleted || g.status === 'completed').length,
      paused: goals.filter((g) => g.goal.isPaused || g.status === 'paused').length,
      all: goals.length,
    }),
    [goals],
  );

  const handleOpenCreate = () => {
    setEditingGoal(null);
    setDialogOpen(true);
  };

  const handleEdit = (item: GoalWithProgress) => {
    setEditingGoal(item);
    setDialogOpen(true);
  };

  const handlePauseToggle = async (item: GoalWithProgress) => {
    try {
      if (item.goal.isPaused) {
        await resumeGoal(item.goal.id);
        toast.success(`Resumed "${item.goal.name}"`);
      } else {
        await pauseGoal(item.goal.id);
        toast.success(`Paused "${item.goal.name}"`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update goal status.');
    }
  };

  const handleDuplicate = async (item: GoalWithProgress) => {
    try {
      const copy = await duplicateGoal(item.goal.id);
      toast.success(`Duplicated as "${copy.goal.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to duplicate goal.');
    }
  };

  const handleResetPeriod = async (item: GoalWithProgress) => {
    try {
      await resetGoalPeriod(item.goal.id);
      toast.success(`Reset period snapshot for "${item.goal.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reset goal period.');
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const name = deleteTarget.goal.name;
    void deleteGoal(deleteTarget.goal.id)
      .then(() => toast.success(`Deleted "${name}"`))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Unable to delete goal.'));
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Productivity Goals"
        description="Set daily, weekly, monthly, project, and completion-rate targets with automatic historical snapshot tracking."
        actions={
          <Button type="button" variant="primary" size="sm" onClick={handleOpenCreate}>
            <Plus className="h-3.5 w-3.5" />
            New Goal
          </Button>
        }
      />

      <StreakCard streakHistory={streakHistory} />

      <div className="space-y-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as GoalFilterTab)}>
          <TabsList>
            <TabsTrigger value="active">
              Active <span className="ml-1 font-mono text-[11px]">({counts.active})</span>
            </TabsTrigger>
            <TabsTrigger value="completed">
              Completed <span className="ml-1 font-mono text-[11px]">({counts.completed})</span>
            </TabsTrigger>
            <TabsTrigger value="paused">
              Paused <span className="ml-1 font-mono text-[11px]">({counts.paused})</span>
            </TabsTrigger>
            <TabsTrigger value="all">
              All <span className="ml-1 font-mono text-[11px]">({counts.all})</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {isLoading && goals.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-xs text-content-muted">
              Loading productivity goals...
            </CardContent>
          </Card>
        ) : filteredGoals.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center space-y-3">
              <Target className="mx-auto h-8 w-8 text-content-muted" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-content-main">
                  {tab === 'all' ? 'No goals created yet' : `No ${tab} goals`}
                </h2>
                <p className="mx-auto max-w-md text-xs text-content-secondary">
                  Start from presets like Daily 5 Tasks, Weekly 30 Tasks, or Maintain 80% Completion
                  Rate—or create a custom target.
                </p>
              </div>
              <Button type="button" variant="primary" size="sm" onClick={handleOpenCreate}>
                <Plus className="h-3.5 w-3.5" />
                Create Goal
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredGoals.map((item) => (
              <GoalProgressCard
                key={item.goal.id}
                item={item}
                onEdit={handleEdit}
                onViewHistory={setHistoryTarget}
                onPauseToggle={(target) => void handlePauseToggle(target)}
                onDuplicate={(target) => void handleDuplicate(target)}
                onResetPeriod={(target) => void handleResetPeriod(target)}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}
      </div>

      <GoalCreationDialog
        open={dialogOpen}
        editingGoal={editingGoal}
        onOpenChange={setDialogOpen}
        onCreate={createGoal}
        onUpdate={updateGoal}
      />

      <GoalHistoryDialog
        open={Boolean(historyTarget)}
        goalItem={historyTarget}
        entries={historyTarget ? (goalHistoryById[historyTarget.goal.id] ?? []) : []}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null);
        }}
        onLoadHistory={loadGoalHistory}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Goal"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.goal.name}"? Your completed tasks remain untouched.`
            : ''
        }
        confirmLabel="Delete Goal"
        variant="danger"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
