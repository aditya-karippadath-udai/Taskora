import {create} from 'zustand';
import {analyticsService} from '@/features/productivity/services/analyticsService';
import {goalsService} from '@/features/productivity/services/goalsService';
import type {
  ActivityHistoryEntry,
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
import type {
  CreateGoalInput,
  GoalProgressHistoryEntry,
  GoalWithProgress,
  StreakHistoryResponse,
  UpdateGoalInput,
} from '@/features/productivity/types/goals';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';

interface ProductivityStoreState {
  overview: ProductivityOverview | null;
  trends: CompletionTrendsResponse | null;
  heatmap: CompletionHeatmapResponse | null;
  creationStats: TaskCreationCompletionStats | null;
  priorityDistribution: PriorityDistributionResponse | null;
  schedulingInsights: SchedulingInsightsResponse | null;
  estimatedWorkload: EstimatedWorkloadResponse | null;
  projectAnalytics: ProjectAnalyticsItem[];
  projectComparison: ProjectAnalyticsItem[];
  projectDetailById: Record<string, ProjectAnalyticsDetail>;
  activityPage: ActivityHistoryPage | null;
  activityItems: ActivityHistoryEntry[];
  goals: GoalWithProgress[];
  goalHistoryById: Record<string, GoalProgressHistoryEntry[]>;
  streakHistory: StreakHistoryResponse | null;
  insights: ProductivityInsight[];
  settings: ProductivitySettings | null;
  settingsLoaded: boolean;
  dataVersion: number;

  isLoadingOverview: boolean;
  isLoadingTrends: boolean;
  isLoadingHeatmap: boolean;
  isLoadingGoals: boolean;
  isLoadingStreaks: boolean;
  isLoadingInsights: boolean;
  isLoadingProjects: boolean;
  isLoadingActivity: boolean;
  error: string | null;

  bumpDataVersion: () => void;
  loadSettings: () => Promise<ProductivitySettings>;
  updateSettings: (input: UpdateProductivitySettingsInput) => Promise<ProductivitySettings>;
  loadOverview: (todayDate?: string) => Promise<ProductivityOverview>;
  loadTrends: (query?: AnalyticsDateRangeQuery) => Promise<CompletionTrendsResponse>;
  loadHeatmap: (
    year?: number,
    months?: number,
    todayDate?: string,
  ) => Promise<CompletionHeatmapResponse>;
  loadCreationStats: (query?: AnalyticsDateRangeQuery) => Promise<TaskCreationCompletionStats>;
  loadPriorityDistribution: (
    projectId?: string,
    todayDate?: string,
  ) => Promise<PriorityDistributionResponse>;
  loadSchedulingInsights: (todayDate?: string) => Promise<SchedulingInsightsResponse>;
  loadEstimatedWorkload: (todayDate?: string) => Promise<EstimatedWorkloadResponse>;
  loadProjectAnalytics: (
    includeArchived?: boolean,
    todayDate?: string,
  ) => Promise<ProjectAnalyticsItem[]>;
  loadProjectComparison: (
    projectIds?: string[],
    todayDate?: string,
  ) => Promise<ProjectAnalyticsItem[]>;
  loadProjectAnalyticsDetail: (
    projectId: string,
    query?: AnalyticsDateRangeQuery,
  ) => Promise<ProjectAnalyticsDetail>;
  loadActivityHistory: (
    query?: ActivityHistoryQuery,
    append?: boolean,
  ) => Promise<ActivityHistoryPage>;
  loadGoals: (todayDate?: string) => Promise<GoalWithProgress[]>;
  loadGoalHistory: (goalId: string, limit?: number) => Promise<GoalProgressHistoryEntry[]>;
  createGoal: (input: CreateGoalInput) => Promise<GoalWithProgress>;
  updateGoal: (input: UpdateGoalInput) => Promise<GoalWithProgress>;
  deleteGoal: (goalId: string) => Promise<void>;
  duplicateGoal: (goalId: string, todayDate?: string) => Promise<GoalWithProgress>;
  pauseGoal: (goalId: string, todayDate?: string) => Promise<GoalWithProgress>;
  resumeGoal: (goalId: string, todayDate?: string) => Promise<GoalWithProgress>;
  resetGoalPeriod: (goalId: string, todayDate?: string) => Promise<GoalWithProgress>;
  loadStreakHistory: (days?: number, todayDate?: string) => Promise<StreakHistoryResponse>;
  loadInsights: (todayDate?: string) => Promise<ProductivityInsight[]>;
  dismissInsight: (insightKey: string, metricFingerprint?: string) => Promise<void>;
  resetDismissedInsights: () => Promise<void>;
}

function getErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred while loading productivity analytics.';
}

export const useProductivityStore = create<ProductivityStoreState>((set, get) => ({
  overview: null,
  trends: null,
  heatmap: null,
  creationStats: null,
  priorityDistribution: null,
  schedulingInsights: null,
  estimatedWorkload: null,
  projectAnalytics: [],
  projectComparison: [],
  projectDetailById: {},
  activityPage: null,
  activityItems: [],
  goals: [],
  goalHistoryById: {},
  streakHistory: null,
  insights: [],
  settings: null,
  settingsLoaded: false,
  dataVersion: 0,

  isLoadingOverview: false,
  isLoadingTrends: false,
  isLoadingHeatmap: false,
  isLoadingGoals: false,
  isLoadingStreaks: false,
  isLoadingInsights: false,
  isLoadingProjects: false,
  isLoadingActivity: false,
  error: null,

  bumpDataVersion: () => set((state) => ({dataVersion: state.dataVersion + 1})),

  loadSettings: async () => {
    const settings = await analyticsService.getProductivitySettings();
    set({settings, settingsLoaded: true});
    return settings;
  },

  updateSettings: async (input) => {
    const settings = await analyticsService.updateProductivitySettings(input);
    set((state) => ({
      settings,
      settingsLoaded: true,
      dataVersion: state.dataVersion + 1,
    }));
    return settings;
  },

  loadOverview: async (todayDate) => {
    set({isLoadingOverview: true, error: null});
    try {
      const overview = await analyticsService.getProductivityOverview(todayDate);
      set({overview, isLoadingOverview: false});
      return overview;
    } catch (err) {
      set({isLoadingOverview: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadTrends: async (query = {}) => {
    set({isLoadingTrends: true, error: null});
    try {
      const trends = await analyticsService.getCompletionTrends(query);
      set({trends, isLoadingTrends: false});
      return trends;
    } catch (err) {
      set({isLoadingTrends: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadHeatmap: async (year, months, todayDate) => {
    set({isLoadingHeatmap: true, error: null});
    try {
      const heatmap = await analyticsService.getCompletionHeatmap(year, months, todayDate);
      set({heatmap, isLoadingHeatmap: false});
      return heatmap;
    } catch (err) {
      set({isLoadingHeatmap: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadCreationStats: async (query = {}) => {
    const creationStats = await analyticsService.getTaskCreationCompletionStats(query);
    set({creationStats});
    return creationStats;
  },

  loadPriorityDistribution: async (projectId, todayDate) => {
    const priorityDistribution = await analyticsService.getPriorityDistribution(
      projectId,
      todayDate,
    );
    set({priorityDistribution});
    return priorityDistribution;
  },

  loadSchedulingInsights: async (todayDate) => {
    const schedulingInsights = await analyticsService.getSchedulingInsights(todayDate);
    set({schedulingInsights});
    return schedulingInsights;
  },

  loadEstimatedWorkload: async (todayDate) => {
    const estimatedWorkload = await analyticsService.getEstimatedWorkload(todayDate);
    set({estimatedWorkload});
    return estimatedWorkload;
  },

  loadProjectAnalytics: async (includeArchived, todayDate) => {
    set({isLoadingProjects: true, error: null});
    try {
      const projectAnalytics = await analyticsService.getProjectAnalytics(
        includeArchived,
        todayDate,
      );
      set({projectAnalytics, isLoadingProjects: false});
      return projectAnalytics;
    } catch (err) {
      set({isLoadingProjects: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadProjectComparison: async (projectIds, todayDate) => {
    const projectComparison = await analyticsService.getProjectComparison(projectIds, todayDate);
    set({projectComparison});
    return projectComparison;
  },

  loadProjectAnalyticsDetail: async (projectId, query = {}) => {
    const detail = await analyticsService.getProjectAnalyticsDetail(projectId, query);
    set((state) => ({
      projectDetailById: {
        ...state.projectDetailById,
        [projectId]: detail,
      },
    }));
    return detail;
  },

  loadActivityHistory: async (query = {}, append = false) => {
    set({isLoadingActivity: true, error: null});
    try {
      const page = await analyticsService.getActivityHistory(query);
      set((state) => ({
        activityPage: page,
        activityItems: append ? [...state.activityItems, ...page.items] : page.items,
        isLoadingActivity: false,
      }));
      return page;
    } catch (err) {
      set({isLoadingActivity: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadGoals: async (todayDate) => {
    set({isLoadingGoals: true, error: null});
    try {
      const goals = await goalsService.getGoals(todayDate);
      set({goals, isLoadingGoals: false});
      return goals;
    } catch (err) {
      set({isLoadingGoals: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadGoalHistory: async (goalId, limit = 30) => {
    const entries = await goalsService.getGoalHistory(goalId, limit);
    set((state) => ({
      goalHistoryById: {
        ...state.goalHistoryById,
        [goalId]: entries,
      },
    }));
    return entries;
  },

  createGoal: async (input) => {
    const created = await goalsService.createGoal(input);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(input.todayDate),
      analyticsService.getProductivityOverview(input.todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
    return created;
  },

  updateGoal: async (input) => {
    const updated = await goalsService.updateGoal(input);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(input.todayDate),
      analyticsService.getProductivityOverview(input.todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
    return updated;
  },

  deleteGoal: async (goalId) => {
    await goalsService.deleteGoal(goalId);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(),
      analyticsService.getProductivityOverview(),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
  },

  duplicateGoal: async (goalId, todayDate) => {
    const copy = await goalsService.duplicateGoal(goalId, todayDate);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(todayDate),
      analyticsService.getProductivityOverview(todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
    return copy;
  },

  pauseGoal: async (goalId, todayDate) => {
    const updated = await goalsService.pauseGoal(goalId, todayDate);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(todayDate),
      analyticsService.getProductivityOverview(todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
    return updated;
  },

  resumeGoal: async (goalId, todayDate) => {
    const updated = await goalsService.resumeGoal(goalId, todayDate);
    const [goals, overview] = await Promise.all([
      goalsService.getGoals(todayDate),
      analyticsService.getProductivityOverview(todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      dataVersion: state.dataVersion + 1,
    }));
    return updated;
  },

  resetGoalPeriod: async (goalId, todayDate) => {
    const updated = await goalsService.resetGoalPeriod(goalId, todayDate);
    const [goals, history, overview] = await Promise.all([
      goalsService.getGoals(todayDate),
      goalsService.getGoalHistory(goalId, 30),
      analyticsService.getProductivityOverview(todayDate),
    ]);
    set((state) => ({
      goals,
      overview,
      goalHistoryById: {
        ...state.goalHistoryById,
        [goalId]: history,
      },
      dataVersion: state.dataVersion + 1,
    }));
    return updated;
  },

  loadStreakHistory: async (days = 60, todayDate) => {
    set({isLoadingStreaks: true, error: null});
    try {
      const streakHistory = await analyticsService.getStreakHistory(days, todayDate);
      set({streakHistory, isLoadingStreaks: false});
      return streakHistory;
    } catch (err) {
      set({isLoadingStreaks: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  loadInsights: async (todayDate) => {
    set({isLoadingInsights: true, error: null});
    try {
      const insights = await analyticsService.getProductivityInsights(todayDate);
      set({insights, isLoadingInsights: false});
      return insights;
    } catch (err) {
      set({isLoadingInsights: false, error: getErrorMessage(err)});
      throw err;
    }
  },

  dismissInsight: async (insightKey, metricFingerprint) => {
    await analyticsService.dismissProductivityInsight(insightKey, metricFingerprint);
    await get().loadInsights();
  },

  resetDismissedInsights: async () => {
    await analyticsService.resetDismissedInsights();
    await get().loadInsights();
  },
}));

// Keep productivity metrics automatically synchronized when tasks or projects mutate.
let lastTasksRef = useTaskStore.getState().allTasks;
let lastCompletedRef = useTaskStore.getState().completedTasks;
let lastDeletedRef = useTaskStore.getState().deletedTasks;
useTaskStore.subscribe((state) => {
  if (
    state.allTasks !== lastTasksRef ||
    state.completedTasks !== lastCompletedRef ||
    state.deletedTasks !== lastDeletedRef
  ) {
    lastTasksRef = state.allTasks;
    lastCompletedRef = state.completedTasks;
    lastDeletedRef = state.deletedTasks;
    useProductivityStore.getState().bumpDataVersion();
  }
});

let lastProjectsRef = useProjectStore.getState().projects;
let lastArchivedProjectsRef = useProjectStore.getState().archivedProjects;
useProjectStore.subscribe((state) => {
  if (state.projects !== lastProjectsRef || state.archivedProjects !== lastArchivedProjectsRef) {
    lastProjectsRef = state.projects;
    lastArchivedProjectsRef = state.archivedProjects;
    useProductivityStore.getState().bumpDataVersion();
  }
});
