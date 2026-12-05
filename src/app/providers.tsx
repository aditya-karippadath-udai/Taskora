import type {ReactNode} from 'react';
import {TooltipProvider} from '@/components/ui/tooltip';
import {Toaster} from '@/components/ui/toaster';
import {useSystemThemeSync} from '@/hooks/useSystemTheme';

export function AppProviders({children}: {children: ReactNode}) {
  useSystemThemeSync();

  return (
    <TooltipProvider delayDuration={150}>
      {children}
      <Toaster />
    </TooltipProvider>
  );
}
