import {useEffect} from 'react';
import {Badge} from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import type {GoalProgressHistoryEntry, GoalWithProgress} from '@/features/productivity/types/goals';

interface GoalHistoryDialogProps {
  open: boolean;
  goalItem: GoalWithProgress | null;
  entries: GoalProgressHistoryEntry[];
  isLoading?: boolean;
  onOpenChange: (open: boolean) => void;
  onLoadHistory: (goalId: string) => Promise<unknown>;
}

export function GoalHistoryDialog({
  open,
  goalItem,
  entries,
  isLoading,
  onOpenChange,
  onLoadHistory,
}: GoalHistoryDialogProps) {
  useEffect(() => {
    if (open && goalItem) {
      void onLoadHistory(goalItem.goal.id);
    }
  }, [open, goalItem, onLoadHistory]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {goalItem ? `Period History · ${goalItem.goal.name}` : 'Goal Period History'}
          </DialogTitle>
          <DialogDescription>
            Closed periods keep their recorded target and actual completion snapshot even if you
            edit goal settings later.
          </DialogDescription>
        </DialogHeader>

        {isLoading && entries.length === 0 ? (
          <div className="py-8 flex justify-center">
            <LoadingIndicator label="Loading historical periods..." />
          </div>
        ) : entries.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center text-xs text-content-muted">
            No period snapshots recorded for this goal yet.
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-border-default">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-secondary/50 text-content-muted">
                  <th className="px-3 py-2 font-medium">Period</th>
                  <th className="px-3 py-2 font-medium text-right">Actual / Target</th>
                  <th className="px-3 py-2 font-medium text-right">Progress</th>
                  <th className="px-3 py-2 font-medium text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-3 py-2.5 font-mono text-content-main tabular-nums">
                      {entry.periodStart === entry.periodEnd
                        ? entry.periodStart
                        : `${entry.periodStart} → ${entry.periodEnd}`}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-content-secondary tabular-nums">
                      {entry.actualValue} / {entry.targetValue}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-content-main tabular-nums">
                      {entry.completionPercentage}%
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Badge variant={entry.isCompleted ? 'success' : 'neutral'}>
                        {entry.isCompleted ? 'Achieved' : 'Not Met'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
