export type DateRangePreset = '7d' | '30d' | '90d' | '6m' | '12m' | 'custom';
export type TrendGranularity = 'auto' | 'daily' | 'weekly' | 'monthly';
export type PreferredChartType = 'bar' | 'line' | 'area';

export interface AnalyticsDateRangeQuery {
  preset?: DateRangePreset;
  startDate?: string;
  endDate?: string;
  projectId?: string;
  granularity?: TrendGranularity;
  todayDate?: string;
}

export interface PeriodComparisonDelta {
  currentValue: number;
  previousValue: number;
  delta: number;
  percentageChange: number | null;
  hasSufficientPriorData: boolean;
  previousPeriodLabel: string;
}

export interface ProductivityOverview {
  todayCompleted: number;
  todayDue: number;
  weekCompleted: number;
  monthCompleted: number;
  currentStreak: number;
  longestStreak: number;
  averageDailyCompletions: number;
  activeGoalsCount: number;
  completedGoalsCount: number;
  overdueTasksCount: number;
  totalActiveTasksCount: number;
  totalCompletedTasksCount: number;
  completionRate30d: number;
  todayDelta: PeriodComparisonDelta | null;
  weekDelta: PeriodComparisonDelta | null;
  monthDelta: PeriodComparisonDelta | null;
  averageDelta: PeriodComparisonDelta | null;
  countingPolicySummary: string;
  effectiveToday: string;
}

export interface CompletionTrendPoint {
  date: string;
  label: string;
  completedCount: number;
  createdCount: number;
  cumulativeCompleted: number;
  netBacklogChange: number;
  movingAverage7d: number;
  isCurrentPeriod: boolean;
}

export interface CompletionTrendsResponse {
  startDate: string;
  endDate: string;
  granularity: string;
  totalCompleted: number;
  totalCreated: number;
  previousPeriodCompleted: number | null;
  hasSufficientPriorData: boolean;
  points: CompletionTrendPoint[];
}

export interface HeatmapDayCell {
  date: string;
  count: number;
  level: number;
  isFuture: boolean;
  weekday: number;
}

export interface CompletionHeatmapResponse {
  startDate: string;
  endDate: string;
  year: number | null;
  totalCompletions: number;
  activeDaysCount: number;
  maxDailyCount: number;
  cells: HeatmapDayCell[];
}

export interface TaskCreationCompletionStats {
  startDate: string;
  endDate: string;
  totalCreated: number;
  totalCompleted: number;
  netBacklogChange: number;
  completionRatio: number;
  openBacklogCount: number;
  points: CompletionTrendPoint[];
}

export interface PriorityBucketMetric {
  priority: number;
  label: string;
  color: string;
  activeCount: number;
  completedCount: number;
  overdueCount: number;
  totalCount: number;
  completionRate: number;
}

export interface PriorityDistributionResponse {
  buckets: PriorityBucketMetric[];
  totalActive: number;
  totalCompleted: number;
  highPriorityActiveCount: number;
  highPriorityCompletedCount: number;
}

export interface WeekdayCompletionMetric {
  weekday: number;
  label: string;
  completedCount: number;
  averagePerWeek: number;
}

export interface SchedulingInsightsResponse {
  totalActiveTasks: number;
  tasksWithDueDate: number;
  tasksWithoutDueDate: number;
  overdueTasksCount: number;
  completedOnTimeCount: number;
  completedLateCount: number;
  completedWithoutDueDateCount: number;
  onTimeCompletionRate: number | null;
  mostProductiveWeekday: string | null;
  mostProductiveWeekdayCount: number;
  weekdayBreakdown: WeekdayCompletionMetric[];
}

export interface EstimatedWorkloadBucket {
  date: string;
  label: string;
  taskCount: number;
  estimatedMinutes: number;
}

export interface EstimatedWorkloadResponse {
  totalActiveEstimatedMinutes: number;
  tasksWithEstimateCount: number;
  tasksWithoutEstimateCount: number;
  dueTodayEstimatedMinutes: number;
  overdueEstimatedMinutes: number;
  next7DaysEstimatedMinutes: number;
  upcomingDailyWorkload: EstimatedWorkloadBucket[];
  disclaimer: string;
}

export interface SectionProgressMetric {
  sectionId: string | null;
  sectionName: string;
  totalTasks: number;
  completedTasks: number;
  remainingTasks: number;
  overdueTasks: number;
  completionPercentage: number;
}

export interface ProjectAnalyticsItem {
  projectId: string;
  projectName: string;
  projectColor: string;
  projectIcon: string;
  isArchived: boolean;
  totalTasks: number;
  completedTasks: number;
  remainingTasks: number;
  overdueTasks: number;
  completionPercentage: number;
  completedLast30Days: number;
  estimatedRemainingMinutes: number;
}

export interface ProjectAnalyticsDetail {
  summary: ProjectAnalyticsItem;
  trends: CompletionTrendPoint[];
  sectionBreakdown: SectionProgressMetric[];
  priorityDistribution: PriorityBucketMetric[];
  upcomingDueCount: number;
  recentCompletedCount7d: number;
}

export interface ActivityHistoryEntry {
  id: string;
  taskId: string;
  taskTitle: string;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  eventType: string;
  eventDescription: string;
  timestamp: string;
  localDate: string;
}

export interface ActivityHistoryPage {
  items: ActivityHistoryEntry[];
  totalCount: number;
  hasMore: boolean;
}

export interface ActivityHistoryQuery {
  startDate?: string;
  endDate?: string;
  eventType?: string;
  projectId?: string;
  limit?: number;
  offset?: number;
}

export interface ProductivitySettings {
  id: string;
  firstDayOfWeek: number;
  dailyResetTime: string;
  defaultDateRange: Exclude<DateRangePreset, 'custom'>;
  preferredChartType: PreferredChartType;
  countSubtasksInGoals: boolean;
  includeArchivedProjects: boolean;
  excludeDeletedTasks: boolean;
  streakDailyTarget: number;
  streakCountNonWorkingDays: boolean;
  streakWorkingDays: number[];
  updatedAt: string;
}

export interface UpdateProductivitySettingsInput {
  firstDayOfWeek?: number;
  dailyResetTime?: string;
  defaultDateRange?: Exclude<DateRangePreset, 'custom'>;
  preferredChartType?: PreferredChartType;
  countSubtasksInGoals?: boolean;
  includeArchivedProjects?: boolean;
  excludeDeletedTasks?: boolean;
  streakDailyTarget?: number;
  streakCountNonWorkingDays?: boolean;
  streakWorkingDays?: number[];
  todayDate?: string;
}

export type InsightSeverity = 'positive' | 'info' | 'warning';

export interface ProductivityInsight {
  key: string;
  category: string;
  title: string;
  summary: string;
  supportingMetric: string;
  severity: InsightSeverity;
  metricFingerprint: string;
  generatedAt: string;
}
