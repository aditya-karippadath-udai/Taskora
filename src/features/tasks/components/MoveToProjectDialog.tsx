import {useEffect, useMemo, useState} from 'react';
import {FolderInput, Inbox} from 'lucide-react';
import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {Task} from '@/features/tasks/types/task';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

export function MoveToProjectDialog({
  task,
  open,
  onOpenChange,
}: {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const projects = useProjectStore((state) => state.projects);
  const moveTaskToProject = useTaskStore((state) => state.moveTaskToProject);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(INBOX_VALUE);
  const [selectedSectionId, setSelectedSectionId] = useState<string>(NO_SECTION_VALUE);
  const [sections, setSections] = useState<Section[]>([]);
  const [isMoving, setIsMoving] = useState(false);

  useEffect(() => {
    if (open && task) {
      setSelectedProjectId(task.projectId ?? INBOX_VALUE);
      setSelectedSectionId(task.sectionId ?? NO_SECTION_VALUE);
    }
  }, [open, task]);

  useEffect(() => {
    if (!open || selectedProjectId === INBOX_VALUE) {
      setSections([]);
      setSelectedSectionId(NO_SECTION_VALUE);
      return;
    }

    let cancelled = false;
    void projectService.getProjectSections(selectedProjectId).then((loaded) => {
      if (!cancelled) {
        setSections(loaded);
        setSelectedSectionId((prev) =>
          loaded.some((s) => s.id === prev) ? prev : NO_SECTION_VALUE,
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, selectedProjectId]);

  const targetProjectName = useMemo(() => {
    if (selectedProjectId === INBOX_VALUE) {
      return 'Inbox';
    }
    return projects.find((p) => p.id === selectedProjectId)?.name ?? 'Project';
  }, [projects, selectedProjectId]);

  if (!task) {
    return null;
  }

  const handleConfirm = async () => {
    setIsMoving(true);
    try {
      const nextProjectId = selectedProjectId === INBOX_VALUE ? null : selectedProjectId;
      const nextSectionId =
        nextProjectId && selectedSectionId !== NO_SECTION_VALUE ? selectedSectionId : null;
      await moveTaskToProject(task.id, nextProjectId, nextSectionId);
      toast.success(`Moved "${task.title}" to ${targetProjectName}`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task.');
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <FolderInput className="h-5 w-5" />
            <DialogTitle>Move Task</DialogTitle>
          </div>
          <DialogDescription>
            Move &ldquo;{task.title}&rdquo; and any nested subtasks to Inbox or a project section.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-content-secondary">Destination</span>
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INBOX_VALUE}>
                  <span className="inline-flex items-center gap-2">
                    <Inbox className="h-3.5 w-3.5 text-content-secondary" />
                    Inbox (No Project)
                  </span>
                </SelectItem>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{backgroundColor: project.color}}
                      />
                      {project.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedProjectId !== INBOX_VALUE && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-content-secondary">Section</span>
              <Select value={selectedSectionId} onValueChange={setSelectedSectionId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SECTION_VALUE}>Unsectioned</SelectItem>
                  {sections.map((section) => (
                    <SelectItem key={section.id} value={section.id}>
                      {section.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isMoving}
            onClick={() => void handleConfirm()}
          >
            {isMoving ? 'Moving...' : 'Move Task'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
