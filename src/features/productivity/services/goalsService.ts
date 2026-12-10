import {invoke} from '@tauri-apps/api/core';
import type {
  CreateGoalInput,
  GoalProgressHistoryEntry,
  GoalWithProgress,
  UpdateGoalInput,
} from '@/features/productivity/types/goals';
import {webAnalyticsStorage} from '@/features/productivity/services/webAnalyticsStorage';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {isTauriRuntime} from '@/services/tauri';

function resolveToday(todayDate?: string): string {
  return todayDate ?? getLocalTodayYmd();
}

export const goalsService = {
  async getGoals(todayDate?: string): Promise<GoalWithProgress[]> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getGoals(effective);
    }
    return invoke<GoalWithProgress[]>('get_goals', {todayDate: effective});
  },

  async getGoalProgress(goalId: string, todayDate?: string): Promise<GoalWithProgress> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getGoalProgress(goalId, effective);
    }
    return invoke<GoalWithProgress>('get_goal_progress', {goalId, todayDate: effective});
  },

  async getGoalHistory(goalId: string, limit = 30): Promise<GoalProgressHistoryEntry[]> {
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getGoalHistory(goalId, limit);
    }
    return invoke<GoalProgressHistoryEntry[]>('get_goal_history', {goalId, limit});
  },

  async createGoal(input: CreateGoalInput): Promise<GoalWithProgress> {
    const payload: CreateGoalInput = {
      ...input,
      todayDate: resolveToday(input.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.createGoal(payload);
    }
    return invoke<GoalWithProgress>('create_goal', {input: payload});
  },

  async updateGoal(input: UpdateGoalInput): Promise<GoalWithProgress> {
    const payload: UpdateGoalInput = {
      ...input,
      todayDate: resolveToday(input.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.updateGoal(payload);
    }
    return invoke<GoalWithProgress>('update_goal', {input: payload});
  },

  async deleteGoal(goalId: string): Promise<void> {
    if (!isTauriRuntime()) {
      webAnalyticsStorage.deleteGoal(goalId);
      return;
    }
    return invoke('delete_goal', {goalId});
  },

  async duplicateGoal(goalId: string, todayDate?: string): Promise<GoalWithProgress> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.duplicateGoal(goalId, effective);
    }
    return invoke<GoalWithProgress>('duplicate_goal', {goalId, todayDate: effective});
  },

  async pauseGoal(goalId: string, todayDate?: string): Promise<GoalWithProgress> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.pauseGoal(goalId, effective);
    }
    return invoke<GoalWithProgress>('pause_goal', {goalId, todayDate: effective});
  },

  async resumeGoal(goalId: string, todayDate?: string): Promise<GoalWithProgress> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.resumeGoal(goalId, effective);
    }
    return invoke<GoalWithProgress>('resume_goal', {goalId, todayDate: effective});
  },

  async resetGoalPeriod(goalId: string, todayDate?: string): Promise<GoalWithProgress> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.resetGoalPeriod(goalId, effective);
    }
    return invoke<GoalWithProgress>('reset_goal_period', {goalId, todayDate: effective});
  },
};
