import {Check, RotateCcw, SlidersHorizontal} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import type {ViewDensity} from '@/features/tasks/types/task';
import {cn} from '@/utils/cn';

export interface PageCustomizationPopoverProps {
  scopeKey: string;
  showCompletedToggle?: boolean;
}

export function PageCustomizationPopover({
  scopeKey,
  showCompletedToggle = true,
}: PageCustomizationPopoverProps) {
  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[scopeKey] ?? createDefaultViewPreferences(scopeKey),
  );
  const updatePreferences = useViewPreferencesStore((state) => state.updatePreferences);

  const setDensity = (density: ViewDensity) => {
    void updatePreferences(scopeKey, {density});
  };

  const toggleField = (
    field: 'showCompleted' | 'showDescriptions' | 'showLabels' | 'showDueTimes',
  ) => {
    void updatePreferences(scopeKey, {[field]: !prefs[field]});
  };

  const handleReset = () => {
    const defaults = createDefaultViewPreferences(scopeKey);
    void updatePreferences(scopeKey, {
      density: defaults.density,
      showCompleted: defaults.showCompleted,
      showDescriptions: defaults.showDescriptions,
      showLabels: defaults.showLabels,
      showDueTimes: defaults.showDueTimes,
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="secondary" className="h-8 gap-1.5 text-xs">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Display</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Layout Density</DropdownMenuLabel>
        <div className="grid grid-cols-2 gap-1 px-2 py-1.5">
          {(['comfortable', 'compact'] as ViewDensity[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setDensity(mode)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer border',
                prefs.density === mode
                  ? 'border-accent-primary/50 bg-accent-primary-subtle text-accent-primary'
                  : 'border-border-subtle bg-surface-secondary/40 text-content-secondary hover:text-content-main',
              )}
            >
              {mode}
            </button>
          ))}
        </div>

        <DropdownMenuSeparator />
        <DropdownMenuLabel>Visible Task Fields</DropdownMenuLabel>

        {showCompletedToggle && (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              toggleField('showCompleted');
            }}
            className="justify-between"
          >
            <span>Show completed tasks</span>
            {prefs.showCompleted && <Check className="h-3.5 w-3.5 text-accent-primary" />}
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            toggleField('showDescriptions');
          }}
          className="justify-between"
        >
          <span>Show descriptions</span>
          {prefs.showDescriptions && <Check className="h-3.5 w-3.5 text-accent-primary" />}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            toggleField('showLabels');
          }}
          className="justify-between"
        >
          <span>Show labels</span>
          {prefs.showLabels && <Check className="h-3.5 w-3.5 text-accent-primary" />}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            toggleField('showDueTimes');
          }}
          className="justify-between"
        >
          <span>Show due times</span>
          {prefs.showDueTimes && <Check className="h-3.5 w-3.5 text-accent-primary" />}
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleReset} className="text-content-secondary">
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset display options</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
