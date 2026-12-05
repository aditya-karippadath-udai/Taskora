import {Star} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function FavoritesPage() {
  return (
    <PhasePlaceholderPage
      title="Favorites"
      description="Keep your highest-priority projects, custom filters, and focus labels pinned for instant one-click access."
      icon={Star}
      emptyTitle="Favorites collection is scaffolded"
      emptyDescription="Pinning projects and saved filters to your sidebar Favorites section will persist in SQLite in an upcoming phase."
      plannedCapabilities={[
        'Pin or unpin projects and saved filters',
        'Custom ordering in the left sidebar',
        'Live item count summaries',
        'Quick keyboard access',
        'Clean empty-state guidance when unpinned',
        'Workspace-persisted preferences',
      ]}
    />
  );
}
