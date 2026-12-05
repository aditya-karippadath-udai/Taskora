import {SlidersHorizontal} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function FiltersPage() {
  return (
    <PhasePlaceholderPage
      title="Filters & Labels"
      description="Slice across projects using custom query filters, priority rules, and semantic labels."
      icon={SlidersHorizontal}
      emptyTitle="Filters & Labels workspace is ready"
      emptyDescription="Label management and custom query-based filter views will be introduced in later phases."
      plannedCapabilities={[
        'Create color-coded cross-project labels',
        'Save custom filter expressions (e.g. P1 + Due This Week)',
        'Pin frequent filters to Favorites',
        'Instant client and SQLite query matching',
        'Bulk label assignment',
        'Global search integration (Ctrl+K)',
      ]}
    />
  );
}
