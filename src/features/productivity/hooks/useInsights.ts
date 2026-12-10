import {useEffect} from 'react';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';

export function useInsights(autoLoad = true) {
  const insights = useProductivityStore((s) => s.insights);
  const isLoading = useProductivityStore((s) => s.isLoadingInsights);
  const dataVersion = useProductivityStore((s) => s.dataVersion);
  const loadInsights = useProductivityStore((s) => s.loadInsights);
  const dismissInsight = useProductivityStore((s) => s.dismissInsight);
  const resetDismissedInsights = useProductivityStore((s) => s.resetDismissedInsights);

  useEffect(() => {
    if (autoLoad) {
      void loadInsights();
    }
  }, [autoLoad, dataVersion, loadInsights]);

  return {
    insights,
    isLoading,
    reload: () => loadInsights(),
    dismissInsight,
    resetDismissedInsights,
  };
}
