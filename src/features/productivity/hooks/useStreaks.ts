import {useEffect} from 'react';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';

export function useStreaks(days = 60, autoLoad = true) {
  const streakHistory = useProductivityStore((s) => s.streakHistory);
  const isLoading = useProductivityStore((s) => s.isLoadingStreaks);
  const dataVersion = useProductivityStore((s) => s.dataVersion);
  const loadStreakHistory = useProductivityStore((s) => s.loadStreakHistory);

  useEffect(() => {
    if (autoLoad) {
      void loadStreakHistory(days);
    }
  }, [autoLoad, days, dataVersion, loadStreakHistory]);

  return {
    streakHistory,
    summary: streakHistory?.summary ?? null,
    days: streakHistory?.days ?? [],
    isLoading,
    reload: () => loadStreakHistory(days),
  };
}
