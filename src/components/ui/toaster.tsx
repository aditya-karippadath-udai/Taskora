import {Toaster as SonnerToaster} from 'sonner';
import {useThemeStore} from '@/stores/themeStore';

export function Toaster() {
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);

  return (
    <SonnerToaster
      theme={resolvedTheme}
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--bg-elevated)',
          color: 'var(--text-main)',
          border: '1px solid var(--border-default)',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  );
}
