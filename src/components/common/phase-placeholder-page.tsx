import type {LucideIcon} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {DEMO_TODAY_TASKS} from '@/services/demoData';

export interface PhasePlaceholderPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  plannedCapabilities: string[];
}

export function PhasePlaceholderPage({
  title,
  description,
  icon,
  emptyTitle,
  emptyDescription,
  plannedCapabilities,
}: PhasePlaceholderPageProps) {
  const navigate = useNavigate();
  const openPanel = useDetailsPanelStore((state) => state.openPanel);

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        meta="Phase 1 Foundation · Visual scaffold ready for Phase 2 persistence"
      />

      <EmptyState
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
        phaseNote="Task creation, editing, and SQLite persistence will be introduced in upcoming phases."
        actionLabel="Return to Dashboard"
        onAction={() => navigate('/')}
        secondaryActionLabel="Preview Details Panel"
        onSecondaryAction={() => openPanel(DEMO_TODAY_TASKS[0])}
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Planned Workspace Capabilities</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {plannedCapabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-md border border-border-subtle bg-surface-secondary/50 px-3 py-2.5 text-sm text-content-secondary"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
