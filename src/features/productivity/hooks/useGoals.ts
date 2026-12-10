import {useEffect} from 'react';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';

export function useGoals(autoLoad = true) {
  const goals = useProductivityStore((s) => s.goals);
  const goalHistoryById = useProductivityStore((s) => s.goalHistoryById);
  const isLoading = useProductivityStore((s) => s.isLoadingGoals);
  const dataVersion = useProductivityStore((s) => s.dataVersion);

  const loadGoals = useProductivityStore((s) => s.loadGoals);
  const loadGoalHistory = useProductivityStore((s) => s.loadGoalHistory);
  const createGoal = useProductivityStore((s) => s.createGoal);
  const updateGoal = useProductivityStore((s) => s.updateGoal);
  const deleteGoal = useProductivityStore((s) => s.deleteGoal);
  const duplicateGoal = useProductivityStore((s) => s.duplicateGoal);
  const pauseGoal = useProductivityStore((s) => s.pauseGoal);
  const resumeGoal = useProductivityStore((s) => s.resumeGoal);
  const resetGoalPeriod = useProductivityStore((s) => s.resetGoalPeriod);

  useEffect(() => {
    if (autoLoad) {
      void loadGoals();
    }
  }, [autoLoad, dataVersion, loadGoals]);

  return {
    goals,
    goalHistoryById,
    isLoading,
    loadGoals,
    loadGoalHistory,
    createGoal,
    updateGoal,
    deleteGoal,
    duplicateGoal,
    pauseGoal,
    resumeGoal,
    resetGoalPeriod,
  };
}
