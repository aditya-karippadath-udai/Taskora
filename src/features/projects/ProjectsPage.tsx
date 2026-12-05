import {FolderKanban} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function ProjectsPage() {
  return (
    <PhasePlaceholderPage
      title="Projects"
      description="Organize related tasks, sections, and milestones under color-coded projects."
      icon={FolderKanban}
      emptyTitle="Projects workspace is ready"
      emptyDescription="Full project creation, editing, archiving, and section organization will be implemented in Phase 2. Sample projects in the sidebar preview the navigation layout."
      plannedCapabilities={[
        'Create and customize projects with colors and icons',
        'Pin key projects to Favorites',
        'Organize tasks into project sections',
        'Track per-project active and completed counts',
        'Archive finished projects cleanly',
        'Context-menu quick actions',
      ]}
    />
  );
}
