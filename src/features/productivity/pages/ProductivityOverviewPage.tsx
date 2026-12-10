import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight, Plus, RefreshCw, RotateCcw, Target} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {AnalyticsSummaryCards} from '@/features/productivity/components/AnalyticsSummaryCards';
import {CompletionHeatmap} from '@/features/productivity/components/CompletionHeatmap';
import {CompletionTrendChart} from '@/features/productivity/components/CompletionTrendChart';
import {EstimatedWorkloadCard} from '@/features/productivity/components/EstimatedWorkloadCard';
import {GoalCreationDialog} from '@/features/productivity/components/GoalCreationDialog';
import {GoalProgressCard} from '@/features/productivity/components/GoalProgressCard';
import {PriorityDistributionChart} from '@/features/productivity/components/PriorityDistributionChart';
import {ProductivityInsightCard} from '@/features/productivity/components/ProductivityInsightCard';
import {SchedulingInsightsCard} from '@/features/productivity/components/SchedulingInsightsCard';
import {StreakCard} from '@/features/productivity/components/StreakCard';
import {TaskBalanceChart} from '@/features/productivity/components/TaskBalanceChart';
import {useAnalytics} from '@/features/productivity/hooks/useAnalytics';
import {useGoals} from '@/features/productivity/hooks/useGoals';
import {useInsights} from '@/features/productivity/hooks/useInsights';
import {useStreaks} from '@/features/productivity/hooks/useStreaks';
import type {
  DateRangePreset,
  PreferredChartType,
  TrendGranularity,
} from '@/features/productivity/types/analytics';
import {addDaysToYmdString, getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

export function ProductivityOverviewPage() {
  const {
    overview,
    trends,
    heatmap,
    creationStats,
    priorityDistribution,
    schedulingInsights,
    estimatedWorkload,
    settings,
    dataVersion,
    isLoadingOverview,
    isLoadingTrends,
    loadTrends,
    loadHeatmap,
    loadCreationStats,
    loadPriorityDistribution,
    loadSchedulingInsights,
    loadEstimatedWorkload,
    refreshOverviewBundle,
  } = useAnalytics({autoLoadOverview: true});

  const {goals, createGoal, updateGoal} = useGoals(true);
  const {streakHistory} = useStreaks(30, true);
  const {insights, dismissInsight, resetDismissedInsights} = useInsights(true);

  const localToday = getLocalTodayYmd();
  const currentYear = Number(localToday.slice(0, 4));

  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState(() => addDaysToYmdString(localToday, -29));
  const [customEnd, setCustomEnd] = useState(() => localToday);
  const [granularity, setGranularity] = useState<TrendGranularity>('auto');
  const [chartType, setChartType] = useState<PreferredChartType>('bar');
  const [showMovingAverage, setShowMovingAverage] = useState(true);
  const [settingsApplied, setSettingsApplied] = useState(false);

  const [heatmapMode, setHeatmapMode] = useState<'rolling-3m' | 'rolling-12m' | 'year'>(
    'rolling-12m',
  );
  const [heatmapYear, setHeatmapYear] = useState(currentYear);
  const [createGoalOpen, setCreateGoalOpen] = useState(false);

  useEffect(() => {
    if (settings && !settingsApplied) {
      setPreset(settings.defaultDateRange);
      setChartType(settings.preferredChartType);
      setSettingsApplied(true);
    }
  }, [settings, settingsApplied]);

  const trendsQuery = useMemo(
    () => ({
      preset,
      startDate: preset === 'custom' ? customStart : undefined,
      endDate: preset === 'custom' ? customEnd : undefined,
      granularity,
    }),
    [preset, customStart, customEnd, granularity],
  );

  useEffect(() => {
    void Promise.all([
      loadTrends(trendsQuery),
      loadCreationStats(trendsQuery),
      loadPriorityDistribution(),
      loadSchedulingInsights(),
      loadEstimatedWorkload(),
    ]);
  }, [
    trendsQuery,
    dataVersion,
    loadTrends,
    loadCreationStats,
    loadPriorityDistribution,
    loadSchedulingInsights,
    loadEstimatedWorkload,
  ]);

  useEffect(() => {
    if (heatmapMode === 'year') {
      void loadHeatmap(heatmapYear);
    } else if (heatmapMode === 'rolling-3m') {
      void loadHeatmap(undefined, 3);
    } else {
      void loadHeatmap(undefined, 12);
    }
  }, [heatmapMode, heatmapYear, dataVersion, loadHeatmap]);

  const activeGoalsPreview = useMemo(
    () => goals.filter((g) => g.goal.isActive && !g.goal.isPaused).slice(0, 3),
    [goals],
  );

  const handleRefresh = async () => {
    try {
      await refreshOverviewBundle(trendsQuery);
      toast.success('Analytics refreshed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to refresh analytics.');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Productivity Overview"
        description="Offline task throughput, completion consistency, goal targets, and workload patterns computed directly from local SQLite records."
        meta={overview?.countingPolicySummary}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleRefresh()}
              disabled={isLoadingOverview || isLoadingTrends}
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5',
                  (isLoadingOverview || isLoadingTrends) && 'animate-spin',
                )}
              />
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setCreateGoalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New Goal
            </Button>
          </div>
        }
      />

      {/* Top KPI Cards */}
      <AnalyticsSummaryCards overview={overview} isLoading={isLoadingOverview} />

      {/* Primary Completion Trend Chart */}
      <CompletionTrendChart
        trends={trends}
        preset={preset}
        customStartDate={customStart}
        customEndDate={customEnd}
        granularity={granularity}
        chartType={chartType}
        showMovingAverage={showMovingAverage}
        isLoading={isLoadingTrends}
        onPresetChange={setPreset}
        onCustomDatesChange={(s, e) => {
          setCustomStart(s);
          setCustomEnd(e);
        }}
        onGranularityChange={setGranularity}
        onChartTypeChange={setChartType}
        onToggleMovingAverage={() => setShowMovingAverage((prev) => !prev)}
      />

      {/* Streaks + Active Goals Preview */}
      <div className="grid gap-6 lg:grid-cols-2">
        <StreakCard streakHistory={streakHistory} compact />

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4 text-accent-primary" />
                Active Goals
              </CardTitle>
              <CardDescription>
                Live progress toward your daily, weekly, monthly, and project targets.
              </CardDescription>
            </div>
            <Link
              to="/productivity/goals"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:underline shrink-0"
            >
              All goals
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>

          <CardContent className="space-y-3">
            {activeGoalsPreview.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center space-y-2">
                <p className="text-xs text-content-secondary">No active productivity goals yet.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setCreateGoalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create a Goal
                </Button>
              </div>
            ) : (
              activeGoalsPreview.map((item) => (
                <GoalProgressCard key={item.goal.id} item={item} compact />
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Heatmap */}
      <CompletionHeatmap
        heatmap={heatmap}
        mode={heatmapMode}
        selectedYear={heatmapYear}
        currentYear={currentYear}
        onModeChange={setHeatmapMode}
        onYearChange={setHeatmapYear}
      />

      {/* Created vs Completed + Priority Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TaskBalanceChart stats={creationStats} />
        <PriorityDistributionChart data={priorityDistribution} />
      </div>

      {/* Scheduling + Estimated Workload */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SchedulingInsightsCard data={schedulingInsights} />
        <EstimatedWorkloadCard data={estimatedWorkload} />
      </div>

      {/* Deterministic Insights */}
      <section aria-label="Productivity insights" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-content-main">
              Productivity Insights
            </h2>
            <p className="text-xs text-content-secondary">
              Rule-based patterns derived strictly from your recorded task history.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              void resetDismissedInsights().then(() =>
                toast.success('Dismissed insights restored'),
              );
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Dismissed
          </Button>
        </div>

        {insights.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-xs text-content-muted">
              Complete more tasks across upcoming days or restore dismissed insights to surface new
              pattern summaries.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {insights.map((insight) => (
              <ProductivityInsightCard
                key={insight.key}
                insight={insight}
                onDismiss={(item) =>
                  void dismissInsight(item.key, item.metricFingerprint).then(() =>
                    toast.success('Insight dismissed'),
                  )
                }
              />
            ))}
          </div>
        )}
      </section>

      <GoalCreationDialog
        open={createGoalOpen}
        onOpenChange={setCreateGoalOpen}
        onCreate={createGoal}
        onUpdate={updateGoal}
      />
    </div>
  );
}
