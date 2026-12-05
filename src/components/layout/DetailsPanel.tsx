import {
  CalendarDays,
  Flag,
  Folder,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Tag,
  X,
} from 'lucide-react';
import {cn} from '@/utils/cn';
import {IconButton} from '@/components/ui/icon-button';
import {Badge} from '@/components/ui/badge';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';

const PRIORITY_LABELS = {
  p1: {label: 'Priority 1', variant: 'danger' as const},
  p2: {label: 'Priority 2', variant: 'warning' as const},
  p3: {label: 'Priority 3', variant: 'primary' as const},
  p4: {label: 'Priority 4', variant: 'neutral' as const},
};

export function DetailsPanel() {
  const isOpen = useDetailsPanelStore((state) => state.isOpen);
  const isExpanded = useDetailsPanelStore((state) => state.isExpanded);
  const selectedSampleTask = useDetailsPanelStore((state) => state.selectedSampleTask);
  const closePanel = useDetailsPanelStore((state) => state.closePanel);
  const toggleExpanded = useDetailsPanelStore((state) => state.toggleExpanded);

  if (!isOpen) {
    return null;
  }

  const priorityMeta = selectedSampleTask
    ? PRIORITY_LABELS[selectedSampleTask.priority]
    : PRIORITY_LABELS.p4;

  return (
    <aside
      aria-label="Task details panel"
      className={cn(
        'flex h-full shrink-0 flex-col border-l border-border-default bg-surface-sidebar transition-[width] duration-200 ease-out',
        isExpanded ? 'w-[440px] max-w-[50vw]' : 'w-[340px] max-w-[42vw]',
      )}
    >
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-subtle px-4">
        <div className="flex items-center gap-2 min-w-0">
          <PanelRightClose className="h-4 w-4 text-content-muted shrink-0" />
          <span className="font-display text-sm font-semibold text-content-main truncate">
            Task Details
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <IconButton
            label={isExpanded ? 'Collapse details panel width' : 'Expand details panel width'}
            size="sm"
            onClick={toggleExpanded}
          >
            {isExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </IconButton>
          <IconButton label="Close details panel" size="sm" onClick={closePanel}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {selectedSampleTask ? (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-content-muted">
                <span>Phase 1 Sample Preview</span>
                <Badge variant={priorityMeta.variant}>
                  <Flag className="h-3 w-3" />
                  {priorityMeta.label}
                </Badge>
              </div>
              <h3 className="font-display text-base font-semibold leading-snug text-content-main">
                {selectedSampleTask.title}
              </h3>
              <p className="text-sm leading-relaxed text-content-secondary">
                {selectedSampleTask.description}
              </p>
            </div>

            <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="inline-flex items-center gap-2 text-content-secondary">
                  <Folder className="h-4 w-4" style={{color: selectedSampleTask.projectColor}} />
                  Project
                </span>
                <span className="font-medium text-content-main">{selectedSampleTask.project}</span>
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="inline-flex items-center gap-2 text-content-secondary">
                  <CalendarDays className="h-4 w-4 text-content-muted" />
                  Schedule
                </span>
                <span className="font-mono text-xs text-content-main tabular-nums">
                  {selectedSampleTask.dueLabel}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="inline-flex items-center gap-2 text-content-secondary">
                  <Tag className="h-4 w-4 text-content-muted" />
                  Labels
                </span>
                <span className="text-xs text-content-main">
                  {selectedSampleTask.labels.join(' · ')}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/50 p-4 text-xs leading-relaxed text-content-secondary">
              Editing task descriptions, subtasks, reminders, and comments will be connected to
              local SQLite storage in Phase 2.
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-border-default bg-surface-card p-5 text-center space-y-2">
            <p className="font-display text-sm font-semibold text-content-main">
              Details Inspector Ready
            </p>
            <p className="text-xs leading-relaxed text-content-secondary">
              Select a sample task from the Dashboard or use the inspector toggle to preview how
              task metadata, subtasks, and scheduling controls will appear here.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
