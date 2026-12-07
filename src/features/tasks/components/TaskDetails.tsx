import {useEffect, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FolderKanban,
  History,
  Hourglass,
  Inbox,
  Layers,
  Sparkles,
  Star,
  Tag,
  Target,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {IconButton} from '@/components/ui/icon-button';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import {TaskDescription} from '@/features/tasks/components/TaskDescription';
import {SubtaskList} from '@/features/tasks/components/SubtaskList';
import {LabelMultiSelect} from '@/features/labels/components/LabelMultiSelect';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import type {
  ApplyNaturalLanguageUpdateInput,
  NaturalLanguageUpdatePreview,
} from '@/features/tasks/types/parsedTask';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {
  formatDurationLabel,
  formatTimestamp,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

export function TaskDetails({task}: {task: Task}) {
  const navigate = useNavigate();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [sections, setSections] = useState<Section[]>([]);
  const [nlUpdateOpen, setNlUpdateOpen] = useState(false);
  const [nlUpdateText, setNlUpdateText] = useState('');
  const [nlPreview, setNlPreview] = useState<NaturalLanguageUpdatePreview | null>(null);
  const [isPreviewingNl, setIsPreviewingNl] = useState(false);
  const [isApplyingNl, setIsApplyingNl] = useState(false);

  const projects = useProjectStore((state) => state.projects);
  const assignLabelToTask = useLabelStore((state) => state.assignLabelToTask);
  const removeLabelFromTask = useLabelStore((state) => state.removeLabelFromTask);

  const activityByTask = useTaskStore((state) => state.activityByTask);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const updateTask = useTaskStore((state) => state.updateTask);
  const applyNaturalLanguageUpdate = useTaskStore((state) => state.applyNaturalLanguageUpdate);
  const moveTaskToProject = useTaskStore((state) => state.moveTaskToProject);
  const moveTaskToSection = useTaskStore((state) => state.moveTaskToSection);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);

  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  useEffect(() => {
    setTitleDraft(task.title);
    setIsEditingTitle(false);
    setNlUpdateText('');
    setNlPreview(null);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
  }, [task.id, task.title, loadSubtasks, loadTaskActivity]);

  useEffect(() => {
    if (!task.projectId) {
      setSections([]);
      return;
    }
    let cancelled = false;
    void projectService.getProjectSections(task.projectId).then((loaded) => {
      if (!cancelled) {
        setSections(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [task.projectId]);

  const activities = activityByTask[task.id] ?? [];
  const isCompleted = task.status === 'completed';
  const overdue = isTaskOverdue(task);
  const currentLabelIds = task.labels.map((l) => l.id);

  const handleSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      toast.error('Task title cannot be empty.');
      setTitleDraft(task.title);
      setIsEditingTitle(false);
      return;
    }
    if (trimmed === task.title) {
      setIsEditingTitle(false);
      return;
    }
    try {
      await updateTask({id: task.id, title: trimmed});
      setIsEditingTitle(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to rename task.');
    }
  };

  const handleToggleComplete = async () => {
    try {
      if (isCompleted) {
        await reopenTask(task.id);
        toast.success(`Reopened "${task.title}"`);
      } else {
        await completeTask(task.id);
        toast.success(`Completed "${task.title}"`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to change status.');
    }
  };

  const handleDuplicate = async () => {
    try {
      const copy = await duplicateTask(task.id);
      toast.success(`Duplicated "${task.title}"`);
      openTaskPanel(copy);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate task.');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteTask(task.id);
      toast.success(`Moved "${task.title}" to Trash`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete task.');
    }
  };

  const handleProjectChange = async (value: string) => {
    const nextProjectId = value === INBOX_VALUE ? null : value;
    try {
      await moveTaskToProject(task.id, nextProjectId, null);
      toast.success(nextProjectId ? 'Moved task to project' : 'Moved task to Inbox');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task.');
    }
  };

  const handleSectionChange = async (value: string) => {
    const nextSectionId = value === NO_SECTION_VALUE ? null : value;
    try {
      await moveTaskToSection(task.id, nextSectionId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update section.');
    }
  };

  const handleLabelsChange = async (nextIds: string[]) => {
    const added = nextIds.filter((id) => !currentLabelIds.includes(id));
    const removed = currentLabelIds.filter((id) => !nextIds.includes(id));
    try {
      await Promise.all([
        ...added.map((labelId) => assignLabelToTask(task.id, labelId)),
        ...removed.map((labelId) => removeLabelFromTask(task.id, labelId)),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update labels.');
    }
  };

  const handlePreviewNlUpdate = async () => {
    const trimmed = nlUpdateText.trim();
    if (!trimmed) {
      return;
    }
    setIsPreviewingNl(true);
    try {
      const preview = await naturalLanguageService.previewUpdate(task.id, nlUpdateText);
      setNlPreview(preview);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to parse update command.');
    } finally {
      setIsPreviewingNl(false);
    }
  };

  const handleConfirmNlUpdate = async () => {
    if (!nlPreview || nlPreview.changes.length === 0) {
      return;
    }

    let nextLabelIds: string[] | undefined;
    if (nlPreview.addLabelIds.length > 0 || nlPreview.removeLabelIds.length > 0) {
      const merged = new Set(currentLabelIds);
      for (const id of nlPreview.addLabelIds) {
        merged.add(id);
      }
      for (const id of nlPreview.removeLabelIds) {
        merged.delete(id);
      }
      nextLabelIds = Array.from(merged);
    }

    const payload: ApplyNaturalLanguageUpdateInput = {
      taskId: task.id,
      title: nlPreview.proposedTitle ?? undefined,
      description: nlPreview.proposedDescription,
      priority: nlPreview.proposedPriority ?? undefined,
      dueDate: nlPreview.proposedDueDate,
      dueTime: nlPreview.proposedDueTime,
      deadline: nlPreview.proposedDeadline,
      estimatedDuration: nlPreview.proposedEstimatedDuration,
      isFavorite: nlPreview.proposedIsFavorite ?? undefined,
      projectId: nlPreview.proposedProjectId,
      sectionId: nlPreview.proposedSectionId,
      labelIds: nextLabelIds,
    };

    setIsApplyingNl(true);
    try {
      const updated = await applyNaturalLanguageUpdate(payload);
      openTaskPanel(updated);
      setNlUpdateText('');
      setNlPreview(null);
      setNlUpdateOpen(false);
      toast.success('Updated task from natural-language command');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to apply task changes.');
    } finally {
      setIsApplyingNl(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row: Checkbox, Title, Favorite */}
      <div className="space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-1">
            <TaskCheckbox
              checked={isCompleted}
              priority={task.priority}
              onToggle={() => void handleToggleComplete()}
            />
          </div>

          <div className="min-w-0 flex-1">
            {isEditingTitle ? (
              <Input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleSaveTitle()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveTitle();
                  } else if (e.key === 'Escape') {
                    setTitleDraft(task.title);
                    setIsEditingTitle(false);
                  }
                }}
                autoFocus
                className="text-sm font-semibold"
              />
            ) : (
              <h3
                onClick={() => setIsEditingTitle(true)}
                className={cn(
                  'font-display text-base font-semibold leading-snug break-words cursor-pointer hover:text-accent-primary transition-colors',
                  isCompleted ? 'line-through text-content-muted' : 'text-content-main',
                )}
                title="Click to edit title"
              >
                {task.title}
              </h3>
            )}
          </div>

          <button
            type="button"
            aria-label={task.isFavorite ? 'Remove favorite' : 'Mark as favorite'}
            onClick={() => void updateTask({id: task.id, isFavorite: !task.isFavorite})}
            className={cn(
              'rounded p-1 transition-colors cursor-pointer shrink-0',
              task.isFavorite
                ? 'text-status-warning'
                : 'text-content-muted hover:text-status-warning',
            )}
          >
            <Star
              className="h-4 w-4"
              fill={task.isFavorite ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </div>

        <TaskDescription
          description={task.description}
          onSave={async (nextDescription) => {
            await updateTask({id: task.id, description: nextDescription});
            toast.success('Description saved');
          }}
        />
      </div>

      {/* Action Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => openTaskEditor(task)}>
          <Edit3 className="h-3.5 w-3.5" />
          Edit
        </Button>
        <Button
          size="sm"
          variant={nlUpdateOpen ? 'primary' : 'secondary'}
          onClick={() => {
            setNlUpdateOpen((prev) => !prev);
            if (nlUpdateOpen) {
              setNlPreview(null);
            }
          }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Smart Update
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void handleDuplicate()}>
          <Copy className="h-3.5 w-3.5" />
          Duplicate
        </Button>
        <Button
          size="sm"
          variant={isCompleted ? 'outline' : 'primary'}
          onClick={() => void handleToggleComplete()}
        >
          {isCompleted ? 'Reopen' : 'Complete'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-status-danger hover:text-status-danger"
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Trash
        </Button>
      </div>

      {/* Natural Language Task Update Preview Panel */}
      {nlUpdateOpen && (
        <div className="space-y-3 rounded-lg border border-border-default bg-surface-secondary/35 p-3.5">
          <div className="space-y-1">
            <label
              htmlFor="nl-task-update-input"
              className="text-xs font-semibold text-content-secondary"
            >
              Update with Natural Language
            </label>
            <p className="text-[11px] text-content-muted">
              Changes are previewed below and require confirmation before saving.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Input
              id="nl-task-update-input"
              value={nlUpdateText}
              onChange={(e) => setNlUpdateText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handlePreviewNlUpdate();
                }
              }}
              placeholder="e.g. Move to tomorrow at 6 PM, high priority"
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!nlUpdateText.trim() || isPreviewingNl}
              onClick={() => void handlePreviewNlUpdate()}
            >
              {isPreviewingNl ? 'Parsing...' : 'Preview'}
            </Button>
          </div>

          {nlPreview && (
            <div className="space-y-2.5 rounded-md border border-border-default bg-surface-card p-3">
              {nlPreview.warnings.length > 0 && (
                <div className="space-y-1 rounded border border-status-warning/35 bg-status-warning-subtle/60 px-2.5 py-2 text-[11px] text-content-main">
                  {nlPreview.warnings.map((w, idx) => (
                    <div key={`${w}-${idx}`} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-status-warning" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {nlPreview.projectCandidates.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-content-secondary">
                    Choose target project:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {nlPreview.projectCandidates.map((cand) => (
                      <Button
                        key={cand.id}
                        type="button"
                        size="sm"
                        variant={nlPreview.proposedProjectId === cand.id ? 'primary' : 'secondary'}
                        className="h-7 text-xs"
                        onClick={() => {
                          const prevName = task.projectId
                            ? (projects.find((p) => p.id === task.projectId)?.name ?? 'Project')
                            : 'Inbox';
                          const nextChanges = nlPreview.changes.filter(
                            (c) => c.field !== 'projectId',
                          );
                          nextChanges.push({
                            field: 'projectId',
                            label: 'Project',
                            previousValue: prevName,
                            nextValue: cand.name,
                          });
                          setNlPreview({
                            ...nlPreview,
                            proposedProjectId: cand.id,
                            proposedSectionId: null,
                            projectCandidates: [],
                            changes: nextChanges,
                          });
                        }}
                      >
                        {cand.name}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {nlPreview.sectionCandidates.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-content-secondary">
                    Choose target section:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {nlPreview.sectionCandidates.map((cand) => (
                      <Button
                        key={cand.id}
                        type="button"
                        size="sm"
                        variant={nlPreview.proposedSectionId === cand.id ? 'primary' : 'secondary'}
                        className="h-7 text-xs"
                        onClick={() => {
                          const nextChanges = nlPreview.changes.filter(
                            (c) => c.field !== 'sectionId' && c.field !== 'projectId',
                          );
                          if (task.projectId !== cand.projectId) {
                            nextChanges.push({
                              field: 'projectId',
                              label: 'Project',
                              previousValue: task.projectId
                                ? (projects.find((p) => p.id === task.projectId)?.name ?? 'Project')
                                : 'Inbox',
                              nextValue: cand.projectName,
                            });
                          }
                          nextChanges.push({
                            field: 'sectionId',
                            label: 'Section',
                            previousValue: task.sectionId ?? 'Unsectioned',
                            nextValue: cand.name,
                          });
                          setNlPreview({
                            ...nlPreview,
                            proposedProjectId:
                              task.projectId !== cand.projectId ? cand.projectId : undefined,
                            proposedSectionId: cand.id,
                            sectionCandidates: [],
                            changes: nextChanges,
                          });
                        }}
                      >
                        {cand.projectName} · {cand.name}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {nlPreview.changes.length > 0 ? (
                <div className="divide-y divide-border-subtle text-xs">
                  {nlPreview.changes.map((change) => (
                    <div
                      key={change.field}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span className="font-medium text-content-secondary">{change.label}</span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                        <span className="text-content-muted">{change.previousValue ?? 'None'}</span>
                        <ArrowRight className="h-3 w-3 text-content-muted" />
                        <span className="font-semibold text-accent-primary">
                          {change.nextValue ?? 'None'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-content-muted">No changes to apply.</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-border-subtle">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setNlPreview(null);
                    setNlUpdateText('');
                    setNlUpdateOpen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={nlPreview.changes.length === 0 || isApplyingNl}
                  onClick={() => void handleConfirmNlUpdate()}
                >
                  {isApplyingNl ? 'Applying...' : 'Confirm Changes'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Metadata Grid */}
      <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary shrink-0">
            <FolderKanban className="h-3.5 w-3.5 text-content-muted" />
            Project
          </span>
          <div className="flex items-center gap-1 min-w-0 max-w-52">
            <Select
              value={task.projectId ?? INBOX_VALUE}
              onValueChange={(val) => void handleProjectChange(val)}
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INBOX_VALUE}>
                  <span className="inline-flex items-center gap-1.5">
                    <Inbox className="h-3 w-3 text-content-secondary" />
                    Inbox
                  </span>
                </SelectItem>
                {projects.map((proj) => (
                  <SelectItem key={proj.id} value={proj.id}>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{backgroundColor: proj.color}}
                      />
                      {proj.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {task.projectId && (
              <IconButton
                label="Open project"
                size="sm"
                onClick={() => navigate(`/projects/${task.projectId}`)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </IconButton>
            )}
          </div>
        </div>

        {task.projectId && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-content-secondary shrink-0">
              <Layers className="h-3.5 w-3.5 text-content-muted" />
              Section
            </span>
            <div className="max-w-52 min-w-36">
              <Select
                value={task.sectionId ?? NO_SECTION_VALUE}
                onValueChange={(val) => void handleSectionChange(val)}
              >
                <SelectTrigger className="h-7 text-xs">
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
          </div>
        )}

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="text-content-secondary">Priority</span>
          <TaskPriorityIndicator
            priority={task.priority}
            onChange={(nextPriority: TaskPriority) =>
              void updateTask({id: task.id, priority: nextPriority})
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <CalendarDays className="h-3.5 w-3.5 text-content-muted" />
            Due Date
          </span>
          <input
            type="date"
            aria-label="Edit due date"
            value={task.dueDate ?? ''}
            onChange={(e) => void updateTask({id: task.id, dueDate: e.target.value || null})}
            className={cn(
              'rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none',
              overdue ? 'text-status-danger font-medium' : 'text-content-main',
            )}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Clock className="h-3.5 w-3.5 text-content-muted" />
            Due Time
          </span>
          <input
            type="time"
            aria-label="Edit due time"
            value={task.dueTime ?? ''}
            onChange={(e) => void updateTask({id: task.id, dueTime: e.target.value || null})}
            className="rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-content-main tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Target className="h-3.5 w-3.5 text-content-muted" />
            Deadline
          </span>
          <input
            type="date"
            aria-label="Edit deadline"
            value={task.deadline ?? ''}
            onChange={(e) => void updateTask({id: task.id, deadline: e.target.value || null})}
            className="rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-content-main tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Hourglass className="h-3.5 w-3.5 text-content-muted" />
            Estimated / Actual
          </span>
          <span className="font-mono text-content-main tabular-nums">
            {formatDurationLabel(task.estimatedDuration) ?? '—'} ·{' '}
            <span className="text-content-muted">{task.actualDuration}m logged</span>
          </span>
        </div>
      </div>

      {/* Labels */}
      <div className="rounded-lg border border-border-default bg-surface-card p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <Tag className="h-3.5 w-3.5 text-content-muted" />
          <span>Labels</span>
        </div>
        <LabelMultiSelect
          selectedLabelIds={currentLabelIds}
          onChange={(nextIds) => void handleLabelsChange(nextIds)}
          compact
        />
      </div>

      {/* Subtasks */}
      <div className="rounded-lg border border-border-default bg-surface-card p-3.5">
        <SubtaskList parentTask={task} />
      </div>

      {/* Audit Timestamps */}
      <div className="space-y-1.5 rounded-lg border border-border-subtle bg-surface-secondary/40 px-3.5 py-3 text-xs text-content-muted">
        <div className="flex items-center justify-between gap-2">
          <span>Created</span>
          <span className="font-mono tabular-nums">{formatTimestamp(task.createdAt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Last modified</span>
          <span className="font-mono tabular-nums">{formatTimestamp(task.updatedAt)}</span>
        </div>
        {task.completedAt && (
          <div className="flex items-center justify-between gap-2 text-accent-secondary">
            <span>Completed</span>
            <span className="font-mono tabular-nums">{formatTimestamp(task.completedAt)}</span>
          </div>
        )}
      </div>

      {/* Activity History */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <History className="h-3.5 w-3.5 text-content-muted" />
          <span>Activity History</span>
        </div>

        {activities.length === 0 ? (
          <p className="text-xs text-content-muted">No recorded activity entries yet.</p>
        ) : (
          <ul className="space-y-2 border-l border-border-default pl-3">
            {activities.map((entry) => (
              <li key={entry.id} className="space-y-0.5 text-xs">
                <p className="text-content-main">{entry.eventDescription}</p>
                <p className="font-mono text-[11px] text-content-muted tabular-nums">
                  {formatTimestamp(entry.timestamp)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Move task to Trash?"
        description={`"${task.title}" and any nested subtasks will be moved to Trash. You can restore them later.`}
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
