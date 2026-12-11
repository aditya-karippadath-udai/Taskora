import {useNavigate} from 'react-router-dom';
import {ArchiveRestore, Upload} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Button} from '@/components/ui/button';
import {ExportDialog} from '@/features/data-management/components/ExportDialog';

export function ExportPage({embedded = false}: {embedded?: boolean}) {
  const navigate = useNavigate();

  if (embedded) {
    return <ExportDialog />;
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Export Data"
        description="Export filtered tasks, projects, schedules, or your complete Taskora workspace to JSON, CSV, or iCalendar (.ics)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/data-management')}
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              Backups
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/data-management/import')}
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
          </div>
        }
      />
      <ExportDialog />
    </div>
  );
}
