import {useEffect, useState} from 'react';
import {AlertTriangle, Inbox, Plus, Repeat, Sparkles, Star, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {IconButton} from '@/components/ui/icon-button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {LabelMultiSelect} from '@/features/labels/components/LabelMultiSelect';
import {
  RecurrenceConfigPanel,
  createDefaultRecurrenceDraft,
  recurrenceDraftFromParsed,
  type RecurrenceDraft,
} from '@/features/recurrence/components/RecurrenceConfigPanel';
import {previewRecurrenceInWeb} from '@/features/recurrence/services/recurrenceDateCalculator';
import type {CreateRecurrenceRuleInput} from '@/features/recurrence/types/recurrence';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useUIStore} from '@/stores/uiStore';
import type {
  CreateTaskInput,
  Task,
  TaskPriority,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {
  getLocalTodayYmd,
  validateDateString,
  validateDuration,
  validateTaskTitle,
  validateTimeString,
} from '@/features/tasks/utils/taskValidation';
import {SubtaskList} from '@/features/tasks/components/SubtaskList';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';
import {ReminderConfigSection} from '@/features/reminders/components/ReminderConfigSection';
import type {ReminderTemplate} from '@/features/reminders/types/reminder';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

export interface TaskFormProps {
  initialTask?: Task | null;
  defaultDueDate?: string | null;
  defaultProjectId?: string | null;
  defaultSectionId?: string | null;
  onSaveCreate: (input: CreateTaskInput) => Promise<void>;
  onSaveCreateRecurring?: (input: CreateRecurrenceRuleInput) => Promise<void>;
  onSaveUpdate: (input: UpdateTaskInput) => Promise<void>;
  onCancel: () => void;
}

export function TaskForm({
  initialTask,
  defaultDueDate = null,
  defaultProjectId = null,
  defaultSectionId = null,
  onSaveCreate,
  onSaveCreateRecurring,
  onSaveUpdate,
  onCancel,
}: TaskFormProps) {
  const isEditing = Boolean(initialTask);
  const projects = useProjectStore((state) => state.projects);
  const openEditRecurrenceSeries = useUIStore((state) => state.openEditRecurrenceSeries);

  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 4);
  const [dueDate, setDueDate] = useState(initialTask?.dueDate ?? defaultDueDate ?? '');
  const [dueTime, setDueTime] = useState(initialTask?.dueTime ?? '');
  const [deadline, setDeadline] = useState(initialTask?.deadline ?? '');
  const [estimatedDuration, setEstimatedDuration] = useState(
    initialTask?.estimatedDuration ? String(initialTask.estimatedDuration) : '',
  );
  const [isFavorite, setIsFavorite] = useState(initialTask?.isFavorite ?? false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialTask?.projectId ?? defaultProjectId ?? INBOX_VALUE,
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    initialTask?.sectionId ?? defaultSectionId ?? NO_SECTION_VALUE,
  );
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>(
    initialTask?.labels.map((l) => l.id) ?? [],
  );

  // Recurrence draft for new tasks
  const [recurrenceDraft, setRecurrenceDraft] = useState<RecurrenceDraft>(() =>
    createDefaultRecurrenceDraft(defaultDueDate, false),
  );
  const [hasCustomStartDate, setHasCustomStartDate] = useState(false);

  // Draft subtasks & reminders for new task creation
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [draftReminders, setDraftReminders] = useState<ReminderTemplate[]>([]);

  const [nlSentence, setNlSentence] = useState('');
  const [nlWarnings, setNlWarnings] = useState<string[]>([]);
  const [isParsingNl, setIsParsingNl] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (selectedProjectId === INBOX_VALUE) {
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
  }, [selectedProjectId]);

  const handleAddDraftSubtask = () => {
    const trimmed = newSubtaskText.trim();
    if (!trimmed) {
      return;
    }
    setDraftSubtasks((prev) => [...prev, trimmed]);
    setNewSubtaskText('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let cleanTitle = '';
    let cleanDueDate: string | null = null;
    let cleanDueTime: string | null = null;
    let cleanDeadline: string | null = null;
    let cleanDuration: number | null = null;

    try {
      cleanTitle = validateTaskTitle(title);
      cleanDueDate = validateDateString(dueDate, 'Due date');
      cleanDueTime = validateTimeString(dueTime);
      cleanDeadline = validateDateString(deadline, 'Deadline');

      if (estimatedDuration.trim() !== '') {
        const parsed = Number(estimatedDuration.trim());
        cleanDuration = validateDuration(parsed);
      }
    } catch (validationError) {
      setError(
        validationError instanceof Error ? validationError.message : 'Please check your inputs.',
      );
      return;
    }

    const projectId = selectedProjectId === INBOX_VALUE ? null : selectedProjectId;
    const sectionId =
      projectId && selectedSectionId !== NO_SECTION_VALUE ? selectedSectionId : null;

    setIsSaving(true);
    try {
      if (initialTask) {
        await onSaveUpdate({
          id: initialTask.id,
          title: cleanTitle,
          description: description.trim() || null,
          priority,
          dueDate: cleanDueDate,
          dueTime: cleanDueTime,
          deadline: cleanDeadline,
          estimatedDuration: cleanDuration,
          isFavorite,
          projectId,
          sectionId,
          labelIds: selectedLabelIds,
        });
      } else if (recurrenceDraft.enabled && onSaveCreateRecurring) {
        const effectiveStart = recurrenceDraft.startDate || cleanDueDate || getLocalTodayYmd();
        const check = previewRecurrenceInWeb({
          frequency: recurrenceDraft.frequency,
          interval: recurrenceDraft.interval,
          startDate: effectiveStart,
          endDate: recurrenceDraft.endCondition === 'on_date' ? recurrenceDraft.endDate : null,
          maxOccurrences:
            recurrenceDraft.endCondition === 'after_count' ? recurrenceDraft.maxOccurrences : null,
          daysOfWeek: recurrenceDraft.daysOfWeek,
          dayOfMonth: recurrenceDraft.dayOfMonth,
          monthOfYear: recurrenceDraft.monthOfYear,
          weekOfMonth: recurrenceDraft.weekOfMonth,
          weekdayOfMonth: recurrenceDraft.weekdayOfMonth,
          monthlyPolicy: recurrenceDraft.monthlyPolicy,
          endCondition: recurrenceDraft.endCondition,
          count: 3,
        });
        if (!check.valid) {
          setError(check.validationError ?? 'Invalid recurrence schedule.');
          setIsSaving(false);
          return;
        }
        await onSaveCreateRecurring({
          titleTemplate: cleanTitle,
          descriptionTemplate: description.trim() || null,
          priority,
          projectId,
          sectionId,
          dueTime: cleanDueTime,
          estimatedDuration: cleanDuration,
          isFavorite,
          labelIds: selectedLabelIds,
          subtasks: draftSubtasks,
          frequency: recurrenceDraft.frequency,
          interval: recurrenceDraft.interval,
          startDate: effectiveStart,
          endDate: recurrenceDraft.endCondition === 'on_date' ? recurrenceDraft.endDate : null,
          maxOccurrences:
            recurrenceDraft.endCondition === 'after_count' ? recurrenceDraft.maxOccurrences : null,
          daysOfWeek: recurrenceDraft.daysOfWeek,
          dayOfMonth: recurrenceDraft.dayOfMonth,
          monthOfYear: recurrenceDraft.monthOfYear,
          weekOfMonth: recurrenceDraft.weekOfMonth,
          weekdayOfMonth: recurrenceDraft.weekdayOfMonth,
          monthlyPolicy: recurrenceDraft.monthlyPolicy,
          endCondition: recurrenceDraft.endCondition,
          defaultReminders: draftReminders,
        });
      } else {
        await onSaveCreate({
          title: cleanTitle,
          description: description.trim() || null,
          priority,
          dueDate: cleanDueDate,
          dueTime: cleanDueTime,
          deadline: cleanDeadline,
          estimatedDuration: cleanDuration,
          isFavorite,
          projectId,
          sectionId,
          labelIds: selectedLabelIds,
          subtasks: draftSubtasks,
          reminders: draftReminders,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleParseSentenceIntoForm = async () => {
    const trimmed = nlSentence.trim();
    if (!trimmed) {
      return;
    }
    setIsParsingNl(true);
    setError(null);
    try {
      const parsed = await naturalLanguageService.previewTask(nlSentence, {
        defaultDueDate,
        defaultProjectId,
        defaultSectionId,
      });
      setTitle(parsed.title);
      if (parsed.description !== null) {
        setDescription(parsed.description);
      }
      if (parsed.priority !== null) {
        setPriority(parsed.priority);
      }
      if (parsed.dueDate !== null) {
        setDueDate(parsed.dueDate);
      }
      if (parsed.dueTime !== null) {
        setDueTime(parsed.dueTime);
      }
      if (parsed.deadline !== null) {
        setDeadline(parsed.deadline);
      }
      if (parsed.estimatedDuration !== null) {
        setEstimatedDuration(String(parsed.estimatedDuration));
      }
      if (parsed.isFavorite) {
        setIsFavorite(true);
      }
      if (parsed.projectId) {
        setSelectedProjectId(parsed.projectId);
        setSelectedSectionId(parsed.sectionId ?? NO_SECTION_VALUE);
      }
      if (parsed.labelIds.length > 0) {
        setSelectedLabelIds(parsed.labelIds);
      }
      if (parsed.subtasks.length > 0) {
        setDraftSubtasks(parsed.subtasks);
      }
      if (parsed.recurrence) {
        setRecurrenceDraft(recurrenceDraftFromParsed(parsed.recurrence));
        setHasCustomStartDate(true);
      }
      if (parsed.reminders && parsed.reminders.length > 0) {
        setDraftReminders(
          parsed.reminders.map((r) => ({
            reminderType: r.reminderType,
            relativeOffsetMinutes: r.relativeOffsetMinutes,
            triggerAt: r.triggerAt,
            isEnabled: true,
          })),
        );
      }
      setNlWarnings(parsed.warnings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse sentence.');
    } finally {
      setIsParsingNl(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {isEditing && initialTask && (initialTask.isRecurring || initialTask.recurrenceRuleId) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-primary/30 bg-accent-primary-subtle/30 px-3 py-2.5 text-xs">
          <div className="flex items-start gap-2 text-content-main">
            <Repeat className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-primary" />
            <span>
              Recurring occurrence ({initialTask.recurrenceSummary ?? 'Series'}). Saving will ask
              whether to update this occurrence, this and future, or the entire series.
            </span>
          </div>
          {initialTask.recurrenceRuleId && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 text-xs shrink-0"
              onClick={() => {
                const ruleId = initialTask.recurrenceRuleId!;
                onCancel();
                openEditRecurrenceSeries(ruleId);
              }}
            >
              Edit schedule
            </Button>
          )}
        </div>
      )}

      {!isEditing && (
        <div className="space-y-2 rounded-lg border border-border-default bg-surface-secondary/35 p-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="task-form-nl-input"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent-primary" />
              Fill from Natural Language
            </label>
            <span className="text-[11px] text-content-muted">Review fields before saving</span>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="task-form-nl-input"
              value={nlSentence}
              onChange={(e) => setNlSentence(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleParseSentenceIntoForm();
                }
              }}
              placeholder="e.g. Prepare for Java interview next Monday, high priority"
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!nlSentence.trim() || isParsingNl}
              onClick={() => void handleParseSentenceIntoForm()}
            >
              {isParsingNl ? 'Parsing...' : 'Parse & Fill'}
            </Button>
          </div>
          {nlWarnings.length > 0 && (
            <div className="space-y-1 text-[11px] text-status-warning">
              {nlWarnings.map((w, idx) => (
                <div key={`${w}-${idx}`} className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 1. Title */}
      <div className="space-y-1.5">
        <label htmlFor="task-form-title" className="text-xs font-medium text-content-secondary">
          Task Title
        </label>
        <Input
          id="task-form-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to get done?"
          autoFocus
        />
      </div>

      {/* 2. Description */}
      <div className="space-y-1.5">
        <label htmlFor="task-form-desc" className="text-xs font-medium text-content-secondary">
          Description
        </label>
        <textarea
          id="task-form-desc"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add notes, links, or acceptance criteria..."
          className="w-full rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-sm text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
        />
      </div>

      {/* Project & Section */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-content-secondary">Project</span>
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

      {/* Priority, Due Date, Due Time */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-content-secondary">Priority</span>
          <Select
            value={String(priority)}
            onValueChange={(val) => setPriority(Number(val) as TaskPriority)}
          >
            <SelectTrigger>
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
            htmlFor="task-form-due-date"
            className="text-xs font-medium text-content-secondary"
          >
            Due Date
          </label>
          <Input
            id="task-form-due-date"
            type="date"
            value={dueDate}
            onChange={(e) => {
              const nextDate = e.target.value;
              setDueDate(nextDate);
              if (!hasCustomStartDate && nextDate) {
                setRecurrenceDraft((prev) => ({...prev, startDate: nextDate}));
              }
            }}
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="task-form-due-time"
            className="text-xs font-medium text-content-secondary"
          >
            Due Time
          </label>
          <Input
            id="task-form-due-time"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            className="font-mono text-xs"
          />
        </div>
      </div>

      {/* Deadline, Estimated Duration, Favorite */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="task-form-deadline"
            className="text-xs font-medium text-content-secondary"
          >
            Deadline
          </label>
          <Input
            id="task-form-deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="task-form-duration"
            className="text-xs font-medium text-content-secondary"
          >
            Estimated Duration (min)
          </label>
          <Input
            id="task-form-duration"
            type="number"
            min={1}
            max={10080}
            value={estimatedDuration}
            onChange={(e) => setEstimatedDuration(e.target.value)}
            placeholder="e.g. 30"
            className="font-mono text-xs"
          />
        </div>

        <div className="flex flex-col justify-end pb-1.5">
          <label className="flex items-center justify-between rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-xs font-medium text-content-main cursor-pointer">
            <span className="inline-flex items-center gap-1.5">
              <Star
                className="h-3.5 w-3.5 text-status-warning"
                fill={isFavorite ? 'currentColor' : 'none'}
              />
              Favorite
            </span>
            <Switch checked={isFavorite} onCheckedChange={setIsFavorite} />
          </label>
        </div>
      </div>

      {/* Labels */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-content-secondary">Labels</span>
        <LabelMultiSelect selectedLabelIds={selectedLabelIds} onChange={setSelectedLabelIds} />
      </div>

      {/* Recurrence Schedule (creation only) */}
      {!isEditing && (
        <RecurrenceConfigPanel
          value={recurrenceDraft}
          onChange={(nextDraft) => {
            if (nextDraft.startDate !== recurrenceDraft.startDate) {
              setHasCustomStartDate(true);
            }
            setRecurrenceDraft(nextDraft);
          }}
        />
      )}

      {/* Reminders */}
      {isEditing && initialTask ? (
        <ReminderConfigSection
          mode="task"
          taskId={initialTask.id}
          dueDate={dueDate || null}
          dueTime={dueTime || null}
          taskCompleted={initialTask.status === 'completed'}
        />
      ) : (
        <ReminderConfigSection
          mode="draft"
          dueDate={dueDate || null}
          dueTime={dueTime || null}
          allowRelativeWithoutDueDate={recurrenceDraft.enabled}
          templates={draftReminders}
          onChange={setDraftReminders}
        />
      )}

      {/* Subtasks Section */}
      <div className="rounded-lg border border-border-subtle bg-surface-secondary/30 p-3.5">
        {isEditing && initialTask ? (
          <SubtaskList parentTask={initialTask} />
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-secondary">Subtasks</span>
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {draftSubtasks.length} queued
              </span>
            </div>

            {draftSubtasks.length > 0 && (
              <ul className="space-y-1">
                {draftSubtasks.map((sub, index) => (
                  <li
                    key={`${sub}-${index}`}
                    className="flex items-center justify-between gap-2 rounded bg-surface-card px-2.5 py-1.5 text-xs text-content-main border border-border-subtle"
                  >
                    <span className="truncate">{sub}</span>
                    <IconButton
                      label="Remove subtask"
                      size="sm"
                      onClick={() =>
                        setDraftSubtasks((prev) => prev.filter((_, idx) => idx !== index))
                      }
                    >
                      <Trash2 className="h-3 w-3 text-status-danger" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2">
              <Input
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDraftSubtask();
                  }
                }}
                placeholder="Add initial subtask..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!newSubtaskText.trim()}
                onClick={handleAddDraftSubtask}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
          {error}
        </p>
      )}

      {/* Save & Cancel Buttons */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={isSaving}>
          {isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Task'}
        </Button>
      </div>
    </form>
  );
}
