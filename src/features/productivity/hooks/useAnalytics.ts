import {useCallback, useEffect} from 'react';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';
import type {AnalyticsDateRangeQuery} from '@/features/productivity/types/analytics';

export function useAnalytics(options?: {
  autoLoadOverview?: boolean;
  trendsQuery?: AnalyticsDateRangeQuery;
}) {
  const overview = useProductivityStore((s) => s.overview);
  const trends = useProductivityStore((s) => s.trends);
  const heatmap = useProductivityStore((s) => s.heatmap);
  const creationStats = useProductivityStore((s) => s.creationStats);
  const priorityDistribution = useProductivityStore((s) => s.priorityDistribution);
  const schedulingInsights = useProductivityStore((s) => s.schedulingInsights);
  const estimatedWorkload = useProductivityStore((s) => s.estimatedWorkload);
  const projectAnalytics = useProductivityStore((s) => s.projectAnalytics);
  const settings = useProductivityStore((s) => s.settings);
  const settingsLoaded = useProductivityStore((s) => s.settingsLoaded);
  const dataVersion = useProductivityStore((s) => s.dataVersion);

  const isLoadingOverview = useProductivityStore((s) => s.isLoadingOverview);
  const isLoadingTrends = useProductivityStore((s) => s.isLoadingTrends);
  const isLoadingHeatmap = useProductivityStore((s) => s.isLoadingHeatmap);
  const isLoadingProjects = useProductivityStore((s) => s.isLoadingProjects);
  const error = useProductivityStore((s) => s.error);

  const loadSettings = useProductivityStore((s) => s.loadSettings);
  const updateSettings = useProductivityStore((s) => s.updateSettings);
  const loadOverview = useProductivityStore((s) => s.loadOverview);
  const loadTrends = useProductivityStore((s) => s.loadTrends);
  const loadHeatmap = useProductivityStore((s) => s.loadHeatmap);
  const loadCreationStats = useProductivityStore((s) => s.loadCreationStats);
  const loadPriorityDistribution = useProductivityStore((s) => s.loadPriorityDistribution);
  const loadSchedulingInsights = useProductivityStore((s) => s.loadSchedulingInsights);
  const loadEstimatedWorkload = useProductivityStore((s) => s.loadEstimatedWorkload);
  const loadProjectAnalytics = useProductivityStore((s) => s.loadProjectAnalytics);
  const loadProjectComparison = useProductivityStore((s) => s.loadProjectComparison);
  const loadProjectAnalyticsDetail = useProductivityStore((s) => s.loadProjectAnalyticsDetail);

  useEffect(() => {
    if (!settingsLoaded) {
      void loadSettings();
    }
  }, [settingsLoaded, loadSettings]);

  useEffect(() => {
    if (options?.autoLoadOverview) {
      void loadOverview();
    }
  }, [options?.autoLoadOverview, dataVersion, loadOverview]);

  const refreshOverviewBundle = useCallback(
    async (query?: AnalyticsDateRangeQuery) => {
      await Promise.all([
        loadOverview(query?.todayDate),
        loadTrends(query),
        loadCreationStats(query),
        loadPriorityDistribution(query?.projectId, query?.todayDate),
        loadSchedulingInsights(query?.todayDate),
        loadEstimatedWorkload(query?.todayDate),
      ]);
    },
    [
      loadOverview,
      loadTrends,
      loadCreationStats,
      loadPriorityDistribution,
      loadSchedulingInsights,
      loadEstimatedWorkload,
    ],
  );

  return {
    overview,
    trends,
    heatmap,
    creationStats,
    priorityDistribution,
    schedulingInsights,
    estimatedWorkload,
    projectAnalytics,
    settings,
    dataVersion,
    isLoadingOverview,
    isLoadingTrends,
    isLoadingHeatmap,
    isLoadingProjects,
    error,
    loadSettings,
    updateSettings,
    loadOverview,
    loadTrends,
    loadHeatmap,
    loadCreationStats,
    loadPriorityDistribution,
    loadSchedulingInsights,
    loadEstimatedWorkload,
    loadProjectAnalytics,
    loadProjectComparison,
    loadProjectAnalyticsDetail,
    refreshOverviewBundle,
  };
}
