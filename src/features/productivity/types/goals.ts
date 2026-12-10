export type GoalType = 'daily' | 'weekly' | 'monthly' | 'project' | 'completion_rate';
export type GoalMetricType =
  'tasks_completed' | 'tasks_created' | 'project_completion' | 'completion_rate';
export type GoalStatus = 'in_progress' | 'completed' | 'at_risk' | 'missed' | 'paused';

export interface ProductivityGoal {
  id: string;
  name: string;
  description: string | null;
  goalType: GoalType;
  metricType: GoalMetricType;
  targetValue: number;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  isPaused: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface GoalWithProgress {
  goal: ProductivityGoal;
  periodStart: string;
  periodEnd: string;
  actualValue: number;
  targetValue: number;
  completionPercentage: number;
  remainingValue: number;
  status: GoalStatus;
  isCompleted: boolean;
  periodLabel: string;
  explanation: string;
  calculatedAt: string;
}

export interface GoalProgressHistoryEntry {
  id: string;
  goalId: string;
  periodStart: string;
  periodEnd: string;
  actualValue: number;
  targetValue: number;
  completionPercentage: number;
  isCompleted: boolean;
  calculatedAt: string;
}

export interface CreateGoalInput {
  name: string;
  description?: string | null;
  goalType: GoalType;
  metricType: GoalMetricType;
  targetValue: number;
  projectId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  todayDate?: string;
}

export interface UpdateGoalInput {
  id: string;
  name?: string;
  description?: string | null;
  goalType?: GoalType;
  metricType?: GoalMetricType;
  targetValue?: number;
  projectId?: string | null;
  startDate?: string;
  endDate?: string | null;
  isActive?: boolean;
  isPaused?: boolean;
  todayDate?: string;
}

export interface StreakDayStatus {
  date: string;
  completedCount: number;
  targetCount: number;
  metTarget: boolean;
  isWorkingDay: boolean;
  isToday: boolean;
}

export interface StreakPeriodSummary {
  currentStreak: number;
  longestStreak: number;
  longestStreakStart: string | null;
  longestStreakEnd: string | null;
  currentStreakStart: string | null;
  todayCompleted: number;
  todayTarget: number;
  todayMet: boolean;
  totalQualifiedDays: number;
  effectiveToday: string;
}

export interface StreakHistoryResponse {
  summary: StreakPeriodSummary;
  days: StreakDayStatus[];
}

export interface GoalTemplatePreset {
  id: string;
  name: string;
  description: string;
  goalType: GoalType;
  metricType: GoalMetricType;
  targetValue: number;
  requiresProject?: boolean;
}

export const GOAL_PRESET_TEMPLATES: GoalTemplatePreset[] = [
  {
    id: 'daily-5',
    name: 'Daily 5 Tasks',
    description: 'Complete 5 tasks every day to maintain steady daily momentum.',
    goalType: 'daily',
    metricType: 'tasks_completed',
    targetValue: 5,
  },
  {
    id: 'daily-10',
    name: 'Daily 10 Tasks',
    description: 'High-output daily focus target of 10 completed tasks.',
    goalType: 'daily',
    metricType: 'tasks_completed',
    targetValue: 10,
  },
  {
    id: 'weekly-30',
    name: 'Weekly 30 Tasks',
    description: 'Finish 30 tasks across your configured work week.',
    goalType: 'weekly',
    metricType: 'tasks_completed',
    targetValue: 30,
  },
  {
    id: 'weekly-50',
    name: 'Weekly 50 Tasks',
    description: 'Ambitious weekly delivery milestone of 50 completed tasks.',
    goalType: 'weekly',
    metricType: 'tasks_completed',
    targetValue: 50,
  },
  {
    id: 'monthly-100',
    name: 'Monthly 100 Tasks',
    description: 'Complete 100 tasks across the calendar month.',
    goalType: 'monthly',
    metricType: 'tasks_completed',
    targetValue: 100,
  },
  {
    id: 'complete-project',
    name: 'Complete a Project',
    description: 'Reach 100% task completion on a selected project.',
    goalType: 'project',
    metricType: 'project_completion',
    targetValue: 100,
    requiresProject: true,
  },
  {
    id: 'completion-rate-80',
    name: 'Maintain 80% Completion Rate',
    description: 'Keep at least 80% of scheduled tasks completed in the target window.',
    goalType: 'completion_rate',
    metricType: 'completion_rate',
    targetValue: 80,
  },
];
