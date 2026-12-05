import {CalendarRange} from 'lucide-react';
import {PhasePlaceholderPage} from '@/components/common/phase-placeholder-page';

export function UpcomingPage() {
  return (
    <PhasePlaceholderPage
      title="Upcoming"
      description="Plan ahead across the coming days and weeks with a chronological schedule of upcoming deadlines."
      icon={CalendarRange}
      emptyTitle="Upcoming schedule view is ready"
      emptyDescription="Upcoming will organize future scheduled tasks by date so you can balance workloads across weeks."
      plannedCapabilities={[
        'Chronological day-by-day task agenda',
        '7-day and multi-week horizon navigation',
        'Rescheduling across upcoming dates',
        'Recurring task preview indicators',
        'Workload balance per day',
        'Overdue catch-up prompt',
      ]}
    />
  );
}
