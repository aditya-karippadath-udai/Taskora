import {invoke} from '@tauri-apps/api/core';
import type {
  ActivityHistoryPage,
  ActivityHistoryQuery,
  AnalyticsDateRangeQuery,
  CompletionHeatmapResponse,
  CompletionTrendsResponse,
  EstimatedWorkloadResponse,
  PriorityDistributionResponse,
  ProductivityInsight,
  ProductivityOverview,
  ProductivitySettings,
  ProjectAnalyticsDetail,
  ProjectAnalyticsItem,
  SchedulingInsightsResponse,
  TaskCreationCompletionStats,
  UpdateProductivitySettingsInput,
} from '@/features/productivity/types/analytics';
import type {StreakHistoryResponse, StreakPeriodSummary} from '@/features/productivity/types/goals';
import {webAnalyticsStorage} from '@/features/productivity/services/webAnalyticsStorage';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {isTauriRuntime} from '@/services/tauri';

function resolveToday(todayDate?: string): string {
  return todayDate ?? getLocalTodayYmd();
}

export const analyticsService = {
  async getProductivityOverview(todayDate?: string): Promise<ProductivityOverview> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProductivityOverview(effective);
    }
    return invoke<ProductivityOverview>('get_productivity_overview', {todayDate: effective});
  },

  async getCompletionTrends(
    query: AnalyticsDateRangeQuery = {},
  ): Promise<CompletionTrendsResponse> {
    const payload: AnalyticsDateRangeQuery = {
      ...query,
      todayDate: resolveToday(query.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getCompletionTrends(payload);
    }
    return invoke<CompletionTrendsResponse>('get_completion_trends', {query: payload});
  },

  async getCompletionHeatmap(
    year?: number,
    months?: number,
    todayDate?: string,
  ): Promise<CompletionHeatmapResponse> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getCompletionHeatmap(year, months, effective);
    }
    return invoke<CompletionHeatmapResponse>('get_completion_heatmap', {
      year: year ?? null,
      months: months ?? null,
      todayDate: effective,
    });
  },

  async getTaskCreationCompletionStats(
    query: AnalyticsDateRangeQuery = {},
  ): Promise<TaskCreationCompletionStats> {
    const payload: AnalyticsDateRangeQuery = {
      ...query,
      todayDate: resolveToday(query.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getTaskCreationCompletionStats(payload);
    }
    return invoke<TaskCreationCompletionStats>('get_task_creation_completion_stats', {
      query: payload,
    });
  },

  async getPriorityDistribution(
    projectId?: string,
    todayDate?: string,
  ): Promise<PriorityDistributionResponse> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getPriorityDistribution(projectId, effective);
    }
    return invoke<PriorityDistributionResponse>('get_priority_distribution', {
      projectId: projectId ?? null,
      todayDate: effective,
    });
  },

  async getSchedulingInsights(todayDate?: string): Promise<SchedulingInsightsResponse> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getSchedulingInsights(effective);
    }
    return invoke<SchedulingInsightsResponse>('get_scheduling_insights', {todayDate: effective});
  },

  async getEstimatedWorkload(todayDate?: string): Promise<EstimatedWorkloadResponse> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getEstimatedWorkload(effective);
    }
    return invoke<EstimatedWorkloadResponse>('get_estimated_workload', {todayDate: effective});
  },

  async getProjectAnalytics(
    includeArchived?: boolean,
    todayDate?: string,
  ): Promise<ProjectAnalyticsItem[]> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProjectAnalytics(includeArchived, effective);
    }
    return invoke<ProjectAnalyticsItem[]>('get_project_analytics', {
      includeArchived: includeArchived ?? null,
      todayDate: effective,
    });
  },

  async getProjectComparison(
    projectIds?: string[],
    todayDate?: string,
  ): Promise<ProjectAnalyticsItem[]> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProjectComparison(projectIds, effective);
    }
    return invoke<ProjectAnalyticsItem[]>('get_project_comparison', {
      projectIds: projectIds ?? null,
      todayDate: effective,
    });
  },

  async getProjectAnalyticsDetail(
    projectId: string,
    query: AnalyticsDateRangeQuery = {},
  ): Promise<ProjectAnalyticsDetail> {
    const payload: AnalyticsDateRangeQuery = {
      ...query,
      todayDate: resolveToday(query.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProjectAnalyticsDetail(projectId, payload);
    }
    return invoke<ProjectAnalyticsDetail>('get_project_analytics_detail', {
      projectId,
      query: payload,
    });
  },

  async getActivityHistory(query: ActivityHistoryQuery = {}): Promise<ActivityHistoryPage> {
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getActivityHistory(query);
    }
    return invoke<ActivityHistoryPage>('get_activity_history', {query});
  },

  async getProductivitySettings(): Promise<ProductivitySettings> {
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProductivitySettings();
    }
    return invoke<ProductivitySettings>('get_productivity_settings');
  },

  async updateProductivitySettings(
    input: UpdateProductivitySettingsInput,
  ): Promise<ProductivitySettings> {
    const payload: UpdateProductivitySettingsInput = {
      ...input,
      todayDate: resolveToday(input.todayDate),
    };
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.updateProductivitySettings(payload);
    }
    return invoke<ProductivitySettings>('update_productivity_settings', {input: payload});
  },

  async getCurrentStreak(todayDate?: string): Promise<StreakPeriodSummary> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getCurrentStreak(effective);
    }
    return invoke<StreakPeriodSummary>('get_current_streak', {todayDate: effective});
  },

  async getLongestStreak(todayDate?: string): Promise<StreakPeriodSummary> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getLongestStreak(effective);
    }
    return invoke<StreakPeriodSummary>('get_longest_streak', {todayDate: effective});
  },

  async getStreakHistory(days = 60, todayDate?: string): Promise<StreakHistoryResponse> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getStreakHistory(days, effective);
    }
    return invoke<StreakHistoryResponse>('get_streak_history', {days, todayDate: effective});
  },

  async getProductivityInsights(todayDate?: string): Promise<ProductivityInsight[]> {
    const effective = resolveToday(todayDate);
    if (!isTauriRuntime()) {
      return webAnalyticsStorage.getProductivityInsights(effective);
    }
    return invoke<ProductivityInsight[]>('get_productivity_insights', {todayDate: effective});
  },

  async dismissProductivityInsight(insightKey: string, metricFingerprint?: string): Promise<void> {
    if (!isTauriRuntime()) {
      webAnalyticsStorage.dismissProductivityInsight(insightKey, metricFingerprint);
      return;
    }
    return invoke('dismiss_productivity_insight', {
      insightKey,
      metricFingerprint: metricFingerprint ?? null,
    });
  },

  async resetDismissedInsights(): Promise<void> {
    if (!isTauriRuntime()) {
      webAnalyticsStorage.resetDismissedInsights();
      return;
    }
    return invoke('reset_dismissed_insights');
  },
};
