import {useNavigate} from 'react-router-dom';
import {ArchiveRestore, Download} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Button} from '@/components/ui/button';
import {ImportWizard} from '@/features/data-management/components/ImportWizard';

export function ImportPage({embedded = false}: {embedded?: boolean}) {
  const navigate = useNavigate();

  if (embedded) {
    return <ImportWizard />;
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Import Tasks"
        description="Bring tasks, projects, sections, and labels into Taskora from JSON, CSV, Todoist CSV, or iCalendar (.ics) files."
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
              onClick={() => navigate('/data-management/export')}
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          </div>
        }
      />
      <ImportWizard />
    </div>
  );
}
