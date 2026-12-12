import {useCallback, useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {
  CalendarDays,
  Clock,
  Flag,
  FolderKanban,
  Inbox,
  Layers,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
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
import {
  RecurrenceConfigPanel,
  createDefaultRecurrenceDraft,
  recurrenceDraftFromParsed,
  type RecurrenceDraft,
} from '@/features/recurrence/components/RecurrenceConfigPanel';
import {previewRecurrenceInWeb} from '@/features/recurrence/services/recurrenceDateCalculator';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {NaturalLanguagePreviewCard} from '@/features/tasks/components/NaturalLanguagePreviewCard';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';
import {ReminderConfigSection} from '@/features/reminders/components/ReminderConfigSection';
import type {ReminderTemplate} from '@/features/reminders/types/reminder';
import type {ParsedTask} from '@/features/tasks/types/parsedTask';
import type {TaskPriority} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {
  getLocalTodayYmd,
  validateDateString,
  validateDuration,
  validateTaskTitle,
  validateTimeString,
} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

type QuickAddMode = 'natural' | 'traditional';

export function QuickAddTask() {
  const isOpen = useUIStore((state) => state.isQuickAddOpen);
  const defaultDueDate = useUIStore((state) => state.quickAddDefaultDueDate);
  const defaultProjectId = useUIStore((state) => state.quickAddDefaultProjectId);
  const defaultSectionId = useUIStore((state) => state.quickAddDefaultSectionId);
  const defaultLabelIds = useUIStore((state) => state.quickAddDefaultLabelIds);
  const contextLabel = useUIStore((state) => state.quickAddContextLabel);
  const initialText = useUIStore((state) => state.quickAddInitialText);
  const closeQuickAdd = useUIStore((state) => state.closeQuickAdd);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const projects = useProjectStore((state) => state.projects);
  const labels = useLabelStore((state) => state.labels);
  const createTask = useTaskStore((state) => state.createTask);
  const createRecurrenceRule = useTaskStore((state) => state.createRecurrenceRule);

  const [mode, setMode] = useState<QuickAddMode>('natural');

  // Natural Language mode state
  const [nlInput, setNlInput] = useState('');
  const [autoParse, setAutoParse] = useState(true);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<ParsedTask | null>(null);
  const [confirmAmbiguousParse, setConfirmAmbiguousParse] = useState(false);

  // Traditional mode state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(INBOX_VALUE);
  const [selectedSectionId, setSelectedSectionId] = useState<string>(NO_SECTION_VALUE);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [recurrenceDraft, setRecurrenceDraft] = useState<RecurrenceDraft>(() =>
    createDefaultRecurrenceDraft(null, false),
  );
  const [hasCustomStartDate, setHasCustomStartDate] = useState(false);
  const [reminderTemplates, setReminderTemplates] = useState<ReminderTemplate[]>([]);

  const [keepOpen, setKeepOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nlInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const runParse = useCallback(
    async (sentence: string) => {
      const trimmed = sentence.trim();
      if (!trimmed) {
        setParsedPreview(null);
        setConfirmAmbiguousParse(false);
        return;
      }
      setIsParsing(true);
      setError(null);
      try {
        const result = await naturalLanguageService.previewTask(sentence, {
          defaultDueDate,
          defaultProjectId,
          defaultSectionId,
        });
        const mergedLabelIds = Array.from(new Set([...defaultLabelIds, ...result.labelIds]));
        const extraResolvedLabels = defaultLabelIds
          .map((id) => labels.find((l) => l.id === id))
          .filter((l): l is NonNullable<typeof l> => Boolean(l))
          .filter((l) => !result.resolvedLabels.some((rl) => rl.id === l.id))
          .map((l) => ({id: l.id, name: l.name, color: l.color}));
        setParsedPreview({
          ...result,
          labelIds: mergedLabelIds,
          resolvedLabels: [...result.resolvedLabels, ...extraResolvedLabels],
        });
        setConfirmAmbiguousParse(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to parse sentence.';
        setError(msg);
      } finally {
        setIsParsing(false);
      }
    },
    [defaultDueDate, defaultProjectId, defaultSectionId, defaultLabelIds, labels],
  );

  useEffect(() => {
    if (isOpen) {
      setMode('natural');
      const seed = initialText ?? '';
      setNlInput(seed);
      setParsedPreview(null);
      setConfirmAmbiguousParse(false);
      setTitle('');
      setDescription('');
      setPriority(4);
      setDueDate(defaultDueDate ?? '');
      setDueTime('');
      setSelectedProjectId(defaultProjectId ?? INBOX_VALUE);
      setSelectedSectionId(defaultSectionId ?? NO_SECTION_VALUE);
      setSelectedLabelIds(defaultLabelIds);
      setRecurrenceDraft(createDefaultRecurrenceDraft(defaultDueDate, false));
      setHasCustomStartDate(false);
      setReminderTemplates([]);
      setError(null);
      if (seed.trim()) {
        void runParse(seed);
      }
      window.setTimeout(() => nlInputRef.current?.focus(), 20);
    }
  }, [
    isOpen,
    defaultDueDate,
    defaultProjectId,
    defaultSectionId,
    defaultLabelIds,
    initialText,
    runParse,
  ]);

  // Debounced live parse in Natural Language mode
  useEffect(() => {
    if (!isOpen || mode !== 'natural' || !autoParse) {
      return;
    }
    if (!nlInput.trim()) {
      setParsedPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runParse(nlInput);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isOpen, mode, autoParse, nlInput, runParse]);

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

  const hasParseWarningsOrAmbiguity = Boolean(
    parsedPreview &&
    (parsedPreview.warnings.length > 0 ||
      parsedPreview.unresolvedExpressions.length > 0 ||
      parsedPreview.projectCandidates.length > 0 ||
      parsedPreview.sectionCandidates.length > 0),
  );

  const handleCreateFromNaturalLanguage = async (closeAfter: boolean) => {
    setError(null);
    let activePreview = parsedPreview;

    // If user didn't preview yet (e.g. autoParse off), parse first and show preview rather than auto-creating
    if (!activePreview) {
      if (!nlInput.trim()) {
        setError('Enter a natural-language task sentence first.');
        return;
      }
      await runParse(nlInput);
      return;
    }

    if (hasParseWarningsOrAmbiguity && !confirmAmbiguousParse) {
      setError('Review and confirm the unresolved or ambiguous fields below before creating.');
      return;
    }

    let cleanTitle = '';
    let cleanDueDate: string | null = null;
    let cleanDueTime: string | null = null;
    let cleanDeadline: string | null = null;
    let cleanDuration: number | null = null;

    try {
      cleanTitle = validateTaskTitle(activePreview.title);
      cleanDueDate = validateDateString(activePreview.dueDate, 'Due date');
      cleanDueTime = validateTimeString(activePreview.dueTime);
      cleanDeadline = validateDateString(activePreview.deadline, 'Deadline');
      if (activePreview.estimatedDuration !== null) {
        cleanDuration = validateDuration(activePreview.estimatedDuration);
      }
    } catch (validationErr) {
      setError(validationErr instanceof Error ? validationErr.message : 'Invalid task details.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (activePreview.recurrence) {
        const rec = activePreview.recurrence;
        const effectiveStart = rec.startDate || cleanDueDate || getLocalTodayYmd();
        const check = previewRecurrenceInWeb({
          frequency: rec.frequency,
          interval: rec.interval,
          startDate: effectiveStart,
          endDate: rec.endCondition === 'on_date' ? rec.endDate : null,
          maxOccurrences: rec.endCondition === 'after_count' ? rec.maxOccurrences : null,
          daysOfWeek: rec.daysOfWeek,
          dayOfMonth: rec.dayOfMonth,
          monthOfYear: rec.monthOfYear,
          weekOfMonth: rec.weekOfMonth,
          weekdayOfMonth: rec.weekdayOfMonth,
          monthlyPolicy: rec.monthlyPolicy,
          endCondition: rec.endCondition,
          count: 3,
        });
        if (!check.valid) {
          setError(check.validationError ?? 'Invalid recurrence schedule.');
          setIsSubmitting(false);
          return;
        }
        const created = await createRecurrenceRule({
          titleTemplate: cleanTitle,
          descriptionTemplate: activePreview.description?.trim() || null,
          priority: activePreview.priority ?? 4,
          projectId: activePreview.projectId,
          sectionId: activePreview.projectId ? activePreview.sectionId : null,
          dueTime: cleanDueTime,
          estimatedDuration: cleanDuration,
          isFavorite: activePreview.isFavorite,
          labelIds: activePreview.labelIds,
          subtasks: activePreview.subtasks,
          frequency: rec.frequency,
          interval: rec.interval,
          startDate: effectiveStart,
          endDate: rec.endCondition === 'on_date' ? rec.endDate : null,
          maxOccurrences: rec.endCondition === 'after_count' ? rec.maxOccurrences : null,
          daysOfWeek: rec.daysOfWeek,
          dayOfMonth: rec.dayOfMonth,
          monthOfYear: rec.monthOfYear,
          weekOfMonth: rec.weekOfMonth,
          weekdayOfMonth: rec.weekdayOfMonth,
          monthlyPolicy: rec.monthlyPolicy,
          endCondition: rec.endCondition,
          defaultReminders: (activePreview.reminders ?? []).map((r) => ({
            reminderType: r.reminderType,
            relativeOffsetMinutes: r.relativeOffsetMinutes,
            triggerAt: r.triggerAt,
            isEnabled: true,
          })),
        });
        toast.success(
          `Created recurring series "${cleanTitle}" (${created.createdTasks.length} ${created.createdTasks.length === 1 ? 'occurrence' : 'occurrences'})`,
        );
      } else {
        await createTask({
          title: cleanTitle,
          description: activePreview.description?.trim() || null,
          priority: activePreview.priority ?? 4,
          dueDate: cleanDueDate,
          dueTime: cleanDueTime,
          deadline: cleanDeadline,
          estimatedDuration: cleanDuration,
          isFavorite: activePreview.isFavorite,
          projectId: activePreview.projectId,
          sectionId: activePreview.projectId ? activePreview.sectionId : null,
          labelIds: activePreview.labelIds,
          subtasks: activePreview.subtasks,
          reminders: (activePreview.reminders ?? []).map((r) => ({
            reminderType: r.reminderType,
            relativeOffsetMinutes: r.relativeOffsetMinutes,
            triggerAt: r.triggerAt,
            isEnabled: true,
          })),
        });

        toast.success(`Added "${cleanTitle}"`);
      }

      if (closeAfter) {
        closeQuickAdd();
      } else {
        setNlInput('');
        setParsedPreview(null);
        nlInputRef.current?.focus();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create task.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitTraditional = async (closeAfter: boolean) => {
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
      if (recurrenceDraft.enabled) {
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
          setIsSubmitting(false);
          return;
        }
        const created = await createRecurrenceRule({
          titleTemplate: cleanTitle,
          descriptionTemplate: description.trim() || null,
          priority,
          projectId,
          sectionId,
          dueTime: cleanDueTime,
          labelIds: selectedLabelIds,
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
          defaultReminders: reminderTemplates,
        });
        toast.success(
          `Created recurring series "${cleanTitle}" (${created.createdTasks.length} ${created.createdTasks.length === 1 ? 'occurrence' : 'occurrences'})`,
        );
      } else {
        await createTask({
          title: cleanTitle,
          description: description.trim() || null,
          priority,
          dueDate: cleanDueDate,
          dueTime: cleanDueTime,
          projectId,
          sectionId,
          labelIds: selectedLabelIds,
          reminders: reminderTemplates,
        });

        toast.success(`Added "${cleanTitle}"`);
      }

      if (closeAfter) {
        closeQuickAdd();
      } else {
        setTitle('');
        setDescription('');
        setDueTime('');
        setSelectedLabelIds(defaultLabelIds);
        setRecurrenceDraft(createDefaultRecurrenceDraft(dueDate || defaultDueDate, false));
        setHasCustomStartDate(false);
        setReminderTemplates([]);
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

  const handleModeSwitch = (nextMode: QuickAddMode) => {
    setMode(nextMode);
    setError(null);
    if (nextMode === 'traditional') {
      if (parsedPreview) {
        setTitle(parsedPreview.title);
        setDescription(parsedPreview.description ?? '');
        setPriority(parsedPreview.priority ?? 4);
        setDueDate(parsedPreview.dueDate ?? defaultDueDate ?? '');
        setDueTime(parsedPreview.dueTime ?? '');
        setSelectedProjectId(parsedPreview.projectId ?? defaultProjectId ?? INBOX_VALUE);
        setSelectedSectionId(parsedPreview.sectionId ?? defaultSectionId ?? NO_SECTION_VALUE);
        setSelectedLabelIds(parsedPreview.labelIds);
        if (parsedPreview.recurrence) {
          setRecurrenceDraft(recurrenceDraftFromParsed(parsedPreview.recurrence));
          setHasCustomStartDate(true);
        } else {
          setRecurrenceDraft(
            createDefaultRecurrenceDraft(parsedPreview.dueDate ?? defaultDueDate, false),
          );
          setHasCustomStartDate(false);
        }
        setReminderTemplates(
          (parsedPreview.reminders ?? []).map((r) => ({
            reminderType: r.reminderType,
            relativeOffsetMinutes: r.relativeOffsetMinutes,
            triggerAt: r.triggerAt,
            isEnabled: true,
          })),
        );
      }
      window.setTimeout(() => titleInputRef.current?.focus(), 20);
    } else {
      window.setTimeout(() => nlInputRef.current?.focus(), 20);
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
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div className="flex items-center gap-2 text-accent-primary">
              <PlusCircle className="h-5 w-5" />
              <DialogTitle>Quick Add Task</DialogTitle>
            </div>

            <div
              role="tablist"
              aria-label="Task creation mode"
              className="inline-flex items-center rounded-md border border-border-default bg-surface-secondary/60 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'natural'}
                onClick={() => handleModeSwitch('natural')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  mode === 'natural'
                    ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                <Sparkles className="h-3 w-3" />
                Natural Language
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'traditional'}
                onClick={() => handleModeSwitch('traditional')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  mode === 'traditional'
                    ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                Traditional
              </button>
            </div>
          </div>
          <DialogDescription>
            {contextLabel && (
              <span className="mr-2 font-medium text-accent-primary">
                Context: {contextLabel} ·
              </span>
            )}
            {mode === 'natural'
              ? 'Type a sentence and review the parsed fields. Press Enter to parse, Ctrl+Enter to create, or Esc to close.'
              : 'Fill out task fields directly, press Enter to create, or Escape to close.'}
          </DialogDescription>
        </DialogHeader>

        {mode === 'natural' ? (
          <div className="mt-3 space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="quick-add-nl-input"
                  className="text-xs font-medium text-content-secondary"
                >
                  Task Sentence
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-content-muted cursor-pointer">
                  <Switch checked={autoParse} onCheckedChange={setAutoParse} />
                  <span>Live preview</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  ref={nlInputRef}
                  id="quick-add-nl-input"
                  value={nlInput}
                  onChange={(e) => {
                    setNlInput(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      if (parsedPreview?.title.trim()) {
                        void handleCreateFromNaturalLanguage(!keepOpen);
                      } else {
                        void runParse(nlInput);
                      }
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      void runParse(nlInput);
                    }
                  }}
                  placeholder="e.g. Finish DBMS assignment tomorrow at 5 PM, high priority"
                  autoComplete="off"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!nlInput.trim() || isParsing}
                  onClick={() => void runParse(nlInput)}
                >
                  {isParsing ? 'Parsing...' : 'Parse'}
                </Button>
              </div>
            </div>

            {parsedPreview && (
              <NaturalLanguagePreviewCard parsed={parsedPreview} onChange={setParsedPreview} />
            )}

            {hasParseWarningsOrAmbiguity && (
              <label className="flex items-start gap-2 rounded-md border border-status-warning/40 bg-status-warning-subtle/40 px-3 py-2 text-xs text-content-main cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmAmbiguousParse}
                  onChange={(e) => {
                    setConfirmAmbiguousParse(e.target.checked);
                    if (e.target.checked && error) {
                      setError(null);
                    }
                  }}
                  className="mt-0.5 h-3.5 w-3.5 accent-accent-primary cursor-pointer"
                />
                <span>
                  I reviewed the warnings, unresolved expressions, or ambiguous matches and want to
                  create this task with the previewed fields.
                </span>
              </label>
            )}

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
                  const proj = parsedPreview?.projectId ?? defaultProjectId ?? null;
                  const sec = proj ? (parsedPreview?.sectionId ?? defaultSectionId ?? null) : null;
                  const due = parsedPreview?.dueDate ?? defaultDueDate ?? null;
                  closeQuickAdd();
                  openTaskEditor(null, due, proj, sec);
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
              <Button
                type="button"
                variant="primary"
                disabled={
                  isSubmitting ||
                  !parsedPreview ||
                  !parsedPreview.title.trim() ||
                  (hasParseWarningsOrAmbiguity && !confirmAmbiguousParse)
                }
                onClick={() => void handleCreateFromNaturalLanguage(!keepOpen)}
              >
                {isSubmitting
                  ? 'Adding...'
                  : hasParseWarningsOrAmbiguity
                    ? 'Confirm & Create Task'
                    : 'Create Task'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmitTraditional(!keepOpen);
            }}
            className="mt-3 space-y-3.5"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="quick-add-title"
                className="text-xs font-medium text-content-secondary"
              >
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
                    void handleSubmitTraditional(!keepOpen);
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
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setDueDate(nextDate);
                    if (!hasCustomStartDate && nextDate) {
                      setRecurrenceDraft((prev) => ({...prev, startDate: nextDate}));
                    }
                  }}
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

            <RecurrenceConfigPanel
              compact
              value={recurrenceDraft}
              onChange={(nextDraft) => {
                if (nextDraft.startDate !== recurrenceDraft.startDate) {
                  setHasCustomStartDate(true);
                }
                setRecurrenceDraft(nextDraft);
              }}
            />

            <ReminderConfigSection
              mode="draft"
              compact
              dueDate={dueDate || null}
              dueTime={dueTime || null}
              allowRelativeWithoutDueDate={recurrenceDraft.enabled}
              templates={reminderTemplates}
              onChange={setReminderTemplates}
            />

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
        )}
      </DialogContent>
    </Dialog>
  );
}
