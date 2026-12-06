import {useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {CalendarDays, Clock, Flag, FolderKanban, Inbox, Layers, PlusCircle} from 'lucide-react';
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
import {Switch} from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {LabelMultiSelect} from '@/features/labels/components/LabelMultiSelect';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {TaskPriority} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {
  validateDateString,
  validateTaskTitle,
  validateTimeString,
} from '@/features/tasks/utils/taskValidation';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

export function QuickAddTask() {
  const isOpen = useUIStore((state) => state.isQuickAddOpen);
  const defaultDueDate = useUIStore((state) => state.quickAddDefaultDueDate);
  const defaultProjectId = useUIStore((state) => state.quickAddDefaultProjectId);
  const defaultSectionId = useUIStore((state) => state.quickAddDefaultSectionId);
  const closeQuickAdd = useUIStore((state) => state.closeQuickAdd);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const projects = useProjectStore((state) => state.projects);
  const createTask = useTaskStore((state) => state.createTask);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(INBOX_VALUE);
  const [selectedSectionId, setSelectedSectionId] = useState<string>(NO_SECTION_VALUE);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [keepOpen, setKeepOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setDescription('');
      setPriority(4);
      setDueDate(defaultDueDate ?? '');
      setDueTime('');
      setSelectedProjectId(defaultProjectId ?? INBOX_VALUE);
      setSelectedSectionId(defaultSectionId ?? NO_SECTION_VALUE);
      setSelectedLabelIds([]);
      setError(null);
      window.setTimeout(() => titleInputRef.current?.focus(), 20);
    }
  }, [isOpen, defaultDueDate, defaultProjectId, defaultSectionId]);

  useEffect(() => {
    if (!isOpen || selectedProjectId === INBOX_VALUE) {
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
  }, [isOpen, selectedProjectId]);

  const handleSubmit = async (closeAfter: boolean) => {
    setError(null);
    let cleanTitle = '';
    let cleanDueDate: string | null = null;
    let cleanDueTime: string | null = null;

    try {
      cleanTitle = validateTaskTitle(title);
      cleanDueDate = validateDateString(dueDate, 'Due date');
      cleanDueTime = validateTimeString(dueTime);
    } catch (validationErr) {
      setError(validationErr instanceof Error ? validationErr.message : 'Invalid task input.');
      return;
    }

    const projectId = selectedProjectId === INBOX_VALUE ? null : selectedProjectId;
    const sectionId =
      projectId && selectedSectionId !== NO_SECTION_VALUE ? selectedSectionId : null;

    setIsSubmitting(true);
    try {
      await createTask({
        title: cleanTitle,
        description: description.trim() || null,
        priority,
        dueDate: cleanDueDate,
        dueTime: cleanDueTime,
        projectId,
        sectionId,
        labelIds: selectedLabelIds,
      });

      toast.success(`Added "${cleanTitle}"`);

      if (closeAfter) {
        closeQuickAdd();
      } else {
        setTitle('');
        setDescription('');
        setDueTime('');
        setSelectedLabelIds([]);
        titleInputRef.current?.focus();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create task.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeQuickAdd();
        }
      }}
    >
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <PlusCircle className="h-5 w-5" />
            <DialogTitle>Quick Add Task</DialogTitle>
          </div>
          <DialogDescription>
            Press Enter to create immediately, Tab to move across fields, or Escape to close.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit(!keepOpen);
          }}
          className="mt-3 space-y-3.5"
        >
          <div className="space-y-1.5">
            <label htmlFor="quick-add-title" className="text-xs font-medium text-content-secondary">
              Task Title
            </label>
            <Input
              ref={titleInputRef}
              id="quick-add-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="e.g. Finalize SQLite migration tests"
              autoComplete="off"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-add-description"
              className="text-xs font-medium text-content-secondary"
            >
              Description (optional)
            </label>
            <textarea
              id="quick-add-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSubmit(!keepOpen);
                }
              }}
              placeholder="Notes or context..."
              className="w-full rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-sm text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
                <FolderKanban className="h-3 w-3" />
                Project
              </span>
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={INBOX_VALUE}>
                    <span className="inline-flex items-center gap-2">
                      <Inbox className="h-3.5 w-3.5 text-content-secondary" />
                      Inbox
                    </span>
                  </SelectItem>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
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
                <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
                  <Layers className="h-3 w-3" />
                  Section
                </span>
                <Select value={selectedSectionId} onValueChange={setSelectedSectionId}>
                  <SelectTrigger className="h-9 text-xs">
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

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
                <Flag className="h-3 w-3" />
                Priority
              </span>
              <Select
                value={String(priority)}
                onValueChange={(val) => setPriority(Number(val) as TaskPriority)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">P1 · Urgent</SelectItem>
                  <SelectItem value="2">P2 · High</SelectItem>
                  <SelectItem value="3">P3 · Medium</SelectItem>
                  <SelectItem value="4">P4 · Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="quick-add-due-date"
                className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
              >
                <CalendarDays className="h-3 w-3" />
                Due Date
              </label>
              <Input
                id="quick-add-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="quick-add-due-time"
                className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
              >
                <Clock className="h-3 w-3" />
                Due Time
              </label>
              <Input
                id="quick-add-due-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-content-secondary">Labels</span>
            <LabelMultiSelect
              selectedLabelIds={selectedLabelIds}
              onChange={setSelectedLabelIds}
              compact
            />
          </div>

          {error && (
            <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
              <Switch checked={keepOpen} onCheckedChange={setKeepOpen} />
              <span>Keep open to add multiple</span>
            </label>

            <button
              type="button"
              onClick={() => {
                const proj = selectedProjectId === INBOX_VALUE ? null : selectedProjectId;
                const sec =
                  proj && selectedSectionId !== NO_SECTION_VALUE ? selectedSectionId : null;
                closeQuickAdd();
                openTaskEditor(null, dueDate || defaultDueDate, proj, sec);
              }}
              className="text-xs font-medium text-accent-primary hover:text-accent-primary-hover cursor-pointer"
            >
              Open full editor
            </button>
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="secondary" onClick={closeQuickAdd}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Adding...' : 'Create Task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
