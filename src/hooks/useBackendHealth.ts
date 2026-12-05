import {useEffect, useState} from 'react';
import {checkBackendHealth} from '@/services/tauri';
import type {HealthCheckResponse} from '@/types/system';

export function useBackendHealth() {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await checkBackendHealth();
      setHealth(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query backend status.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  return {health, isLoading, error, refresh};
}
