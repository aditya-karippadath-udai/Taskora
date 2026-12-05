import {toast} from 'sonner';
import {CalendarDays, Flag, FolderKanban, PlusCircle} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useUIStore} from '@/stores/uiStore';

export function QuickAddModal() {
  const isOpen = useUIStore((state) => state.isQuickAddOpen);
  const closeQuickAdd = useUIStore((state) => state.closeQuickAdd);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeQuickAdd();
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <PlusCircle className="h-5 w-5" />
            <DialogTitle>Quick Add Task (Phase 2)</DialogTitle>
          </div>
          <DialogDescription>
            This dialog establishes the Quick Add shortcut and layout foundation. Task creation and
            SQLite persistence are intentionally disabled in Phase 1.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3 rounded-lg border border-border-default bg-surface-secondary/50 p-4">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-add-preview-title"
              className="text-xs font-medium text-content-secondary"
            >
              Task Title Preview
            </label>
            <Input
              id="quick-add-preview-title"
              disabled
              value=""
              placeholder="e.g. Finalize Phase 2 database schema..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-content-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              Schedule selector · Phase 2
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FolderKanban className="h-3.5 w-3.5" />
              Project picker · Phase 2
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flag className="h-3.5 w-3.5" />
              Priority · Phase 2
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={closeQuickAdd}>
            Close
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              toast.info('Task creation will be enabled in Phase 2.');
              closeQuickAdd();
            }}
          >
            Acknowledge
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
