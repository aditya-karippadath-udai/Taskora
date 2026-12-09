import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Flag,
  FolderKanban,
  Hourglass,
  Inbox,
  Layers,
  Plus,
  Repeat,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon-button';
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
  parsedRecurrenceFromDraft,
  recurrenceDraftFromParsed,
} from '@/features/recurrence/components/RecurrenceConfigPanel';
import {projectService} from '@/features/projects/services/projectService';
import type {Section} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {
  ReminderConfigSection,
  formatReminderLabel,
} from '@/features/reminders/components/ReminderConfigSection';
import type {ReminderTemplate} from '@/features/reminders/types/reminder';
import type {TaskPriority} from '@/features/tasks/types/task';
import type {ParsedTask} from '@/features/tasks/types/parsedTask';

const INBOX_VALUE = '__inbox__';
const NO_SECTION_VALUE = '__none__';

export interface NaturalLanguagePreviewCardProps {
  parsed: ParsedTask;
  onChange: (next: ParsedTask) => void;
  titleInputRef?: React.RefObject<HTMLInputElement | null>;
}

function formatConfidencePercent(value: number | null): string | null {
  if (value === null || value <= 0) {
    return null;
  }
  return `${Math.round(value * 100)}%`;
}

export function NaturalLanguagePreviewCard({
  parsed,
  onChange,
  titleInputRef,
}: NaturalLanguagePreviewCardProps) {
  const projects = useProjectStore((state) => state.projects);
  const [sections, setSections] = useState<Section[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [showRecurrenceEditor, setShowRecurrenceEditor] = useState(false);

  useEffect(() => {
    if (!parsed.projectId) {
      setSections([]);
      return;
    }
    let cancelled = false;
    void projectService.getProjectSections(parsed.projectId).then((loaded) => {
      if (!cancelled) {
        setSections(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [parsed.projectId]);

  const effectivePriority: TaskPriority = parsed.priority ?? 4;

  const detectedMetrics: Array<{label: string; value: string; conf: string | null}> = [];
  if (parsed.dueDate) {
    detectedMetrics.push({
      label: 'Due',
      value: parsed.dueTime ? `${parsed.dueDate} · ${parsed.dueTime}` : parsed.dueDate,
      conf: formatConfidencePercent(parsed.confidence.dueDate),
    });
  } else if (parsed.dueTime) {
    detectedMetrics.push({
      label: 'Time',
      value: parsed.dueTime,
      conf: formatConfidencePercent(parsed.confidence.dueTime),
    });
  }
  if (parsed.deadline) {
    detectedMetrics.push({
      label: 'Deadline',
      value: parsed.deadline,
      conf: formatConfidencePercent(parsed.confidence.deadline),
    });
  }
  if (parsed.priority) {
    detectedMetrics.push({
      label: 'Priority',
      value: `P${parsed.priority}`,
      conf: formatConfidencePercent(parsed.confidence.priority),
    });
  }
  if (parsed.resolvedProjectName) {
    detectedMetrics.push({
      label: 'Project',
      value: parsed.resolvedSectionName
        ? `${parsed.resolvedProjectName} / ${parsed.resolvedSectionName}`
        : parsed.resolvedProjectName,
      conf: formatConfidencePercent(parsed.confidence.project),
    });
  }
  if (parsed.estimatedDuration !== null) {
    detectedMetrics.push({
      label: 'Duration',
      value: `${parsed.estimatedDuration}m`,
      conf: formatConfidencePercent(parsed.confidence.duration),
    });
  }
  if (parsed.resolvedLabels.length > 0) {
    detectedMetrics.push({
      label: 'Labels',
      value: parsed.resolvedLabels.map((l) => l.name).join(', '),
      conf: formatConfidencePercent(parsed.confidence.labels),
    });
  }
  if (parsed.isFavorite) {
    detectedMetrics.push({
      label: 'Favorite',
      value: 'Yes',
      conf: formatConfidencePercent(parsed.confidence.favorite),
    });
  }
  if (parsed.recurrence) {
    detectedMetrics.push({
      label: 'Repeat',
      value: parsed.recurrence.summary,
      conf: formatConfidencePercent(parsed.confidence.recurrence ?? null),
    });
  }
  const parsedRemindersList = parsed.reminders ?? [];
  if (parsedRemindersList.length > 0) {
    detectedMetrics.push({
      label: 'Reminders',
      value: parsedRemindersList
        .map((r) => formatReminderLabel(r.reminderType, r.relativeOffsetMinutes, r.triggerAt))
        .join(', '),
      conf: formatConfidencePercent(parsed.confidence.reminders ?? null),
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-border-default bg-surface-secondary/35 p-3.5">
      {/* Parsed Metadata Summary Strip (plain typography, zero pills) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
          Parsed Preview (Editable)
        </span>
        {detectedMetrics.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-content-secondary tabular-nums">
            {detectedMetrics.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span className="text-content-muted">{item.label}:</span>
                <span className="font-mono font-medium text-content-main">{item.value}</span>
                {item.conf && <span className="text-content-muted">({item.conf})</span>}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-content-muted">No extra attributes extracted</span>
        )}
      </div>

      {/* Warnings & Unresolved Expressions */}
      {(parsed.warnings.length > 0 || parsed.unresolvedExpressions.length > 0) && (
        <div className="space-y-1 rounded-md border border-status-warning/35 bg-status-warning-subtle/60 px-3 py-2 text-xs text-content-main">
          {parsed.warnings.map((warning, idx) => (
            <div key={`${warning}-${idx}`} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning" />
              <span>{warning}</span>
            </div>
          ))}
          {parsed.unresolvedExpressions.length > 0 && (
            <p className="pl-5 text-[11px] text-content-secondary">
              Unresolved:{' '}
              <span className="font-mono text-content-main">
                {parsed.unresolvedExpressions.join(', ')}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Ambiguous Project Candidate Picker */}
      {parsed.projectCandidates.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-border-default bg-surface-card p-2.5">
          <p className="text-[11px] font-medium text-content-secondary">
            Multiple projects matched. Choose one:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {parsed.projectCandidates.map((cand) => (
              <Button
                key={cand.id}
                type="button"
                size="sm"
                variant={parsed.projectId === cand.id ? 'primary' : 'secondary'}
                onClick={() =>
                  onChange({
                    ...parsed,
                    projectId: cand.id,
                    resolvedProjectName: cand.name,
                    sectionId: null,
                    resolvedSectionName: null,
                    projectCandidates: [],
                  })
                }
                className="h-7 text-xs"
              >
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{backgroundColor: cand.color}}
                />
                {cand.name}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Ambiguous Section Candidate Picker */}
      {parsed.sectionCandidates.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-border-default bg-surface-card p-2.5">
          <p className="text-[11px] font-medium text-content-secondary">
            Multiple sections matched. Choose one:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {parsed.sectionCandidates.map((cand) => (
              <Button
                key={cand.id}
                type="button"
                size="sm"
                variant={parsed.sectionId === cand.id ? 'primary' : 'secondary'}
                onClick={() =>
                  onChange({
                    ...parsed,
                    projectId: cand.projectId,
                    resolvedProjectName: cand.projectName,
                    sectionId: cand.id,
                    resolvedSectionName: cand.name,
                    sectionCandidates: [],
                  })
                }
                className="h-7 text-xs"
              >
                {cand.projectName} · {cand.name}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Editable Title */}
      <div className="space-y-1">
        <label htmlFor="nl-preview-title" className="text-xs font-medium text-content-secondary">
          Task Title
        </label>
        <Input
          ref={titleInputRef}
          id="nl-preview-title"
          value={parsed.title}
          onChange={(e) => onChange({...parsed, title: e.target.value})}
          placeholder="Parsed task title"
          className="h-9 text-sm"
        />
      </div>

      {/* Editable Description */}
      <div className="space-y-1">
        <label
          htmlFor="nl-preview-description"
          className="text-xs font-medium text-content-secondary"
        >
          Description (optional)
        </label>
        <textarea
          id="nl-preview-description"
          rows={2}
          value={parsed.description ?? ''}
          onChange={(e) =>
            onChange({
              ...parsed,
              description: e.target.value ? e.target.value : null,
            })
          }
          placeholder="Optional description or date note..."
          className="w-full rounded-md border border-border-default bg-surface-card px-3 py-1.5 text-xs text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
        />
      </div>

      {/* Project & Section */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
            <FolderKanban className="h-3 w-3" />
            Project
          </span>
          <Select
            value={parsed.projectId ?? INBOX_VALUE}
            onValueChange={(val) => {
              const nextPid = val === INBOX_VALUE ? null : val;
              const nextProject = projects.find((p) => p.id === nextPid) ?? null;
              onChange({
                ...parsed,
                projectId: nextPid,
                resolvedProjectName: nextProject?.name ?? null,
                sectionId: null,
                resolvedSectionName: null,
                projectCandidates: [],
              });
            }}
          >
            <SelectTrigger className="h-8 text-xs">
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

        {parsed.projectId && (
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
              <Layers className="h-3 w-3" />
              Section
            </span>
            <Select
              value={parsed.sectionId ?? NO_SECTION_VALUE}
              onValueChange={(val) => {
                const nextSid = val === NO_SECTION_VALUE ? null : val;
                const nextSec = sections.find((s) => s.id === nextSid) ?? null;
                onChange({
                  ...parsed,
                  sectionId: nextSid,
                  resolvedSectionName: nextSec?.name ?? null,
                  sectionCandidates: [],
                });
              }}
            >
              <SelectTrigger className="h-8 text-xs">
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
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary">
            <Flag className="h-3 w-3" />
            Priority
          </span>
          <Select
            value={String(effectivePriority)}
            onValueChange={(val) =>
              onChange({
                ...parsed,
                priority: Number(val) as TaskPriority,
              })
            }
          >
            <SelectTrigger className="h-8 text-xs">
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

        <div className="space-y-1">
          <label
            htmlFor="nl-preview-due-date"
            className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
          >
            <CalendarDays className="h-3 w-3" />
            Due Date
          </label>
          <Input
            id="nl-preview-due-date"
            type="date"
            value={parsed.dueDate ?? ''}
            onChange={(e) =>
              onChange({
                ...parsed,
                dueDate: e.target.value || null,
              })
            }
            className="h-8 font-mono text-xs tabular-nums"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="nl-preview-due-time"
            className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
          >
            <Clock className="h-3 w-3" />
            Due Time
          </label>
          <Input
            id="nl-preview-due-time"
            type="time"
            value={parsed.dueTime ?? ''}
            onChange={(e) =>
              onChange({
                ...parsed,
                dueTime: e.target.value || null,
              })
            }
            className="h-8 font-mono text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Deadline, Duration, Favorite */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor="nl-preview-deadline"
            className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
          >
            <Target className="h-3 w-3" />
            Deadline
          </label>
          <Input
            id="nl-preview-deadline"
            type="date"
            value={parsed.deadline ?? ''}
            onChange={(e) =>
              onChange({
                ...parsed,
                deadline: e.target.value || null,
              })
            }
            className="h-8 font-mono text-xs tabular-nums"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="nl-preview-duration"
            className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary"
          >
            <Hourglass className="h-3 w-3" />
            Duration (min)
          </label>
          <Input
            id="nl-preview-duration"
            type="number"
            min={1}
            max={10080}
            value={parsed.estimatedDuration ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              onChange({
                ...parsed,
                estimatedDuration: raw ? Number(raw) : null,
              });
            }}
            placeholder="e.g. 60"
            className="h-8 font-mono text-xs tabular-nums"
          />
        </div>

        <div className="flex flex-col justify-end">
          <label className="flex h-8 items-center justify-between rounded-md border border-border-default bg-surface-card px-2.5 text-xs font-medium text-content-main cursor-pointer">
            <span className="inline-flex items-center gap-1.5">
              <Star
                className="h-3.5 w-3.5 text-status-warning"
                fill={parsed.isFavorite ? 'currentColor' : 'none'}
              />
              Favorite
            </span>
            <Switch
              checked={parsed.isFavorite}
              onCheckedChange={(checked) => onChange({...parsed, isFavorite: checked})}
            />
          </label>
        </div>
      </div>

      {/* Labels */}
      <div className="space-y-1">
        <span className="text-xs font-medium text-content-secondary">Labels</span>
        <LabelMultiSelect
          selectedLabelIds={parsed.labelIds}
          onChange={(nextLabelIds) => onChange({...parsed, labelIds: nextLabelIds})}
          compact
        />
      </div>

      {/* Recurrence */}
      <div className="space-y-2 border-t border-border-subtle pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <Repeat className="h-3.5 w-3.5 text-accent-primary" />
            <span className="font-medium text-content-secondary">Repeat</span>
            {parsed.recurrence && (
              <span className="font-medium text-content-main">
                · {parsed.recurrence.summary}
                <span className="ml-1.5 font-mono text-[11px] text-content-muted">
                  (starts {parsed.recurrence.startDate})
                </span>
              </span>
            )}
          </div>
          {parsed.recurrence ? (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-6 px-2 text-[11px]"
                onClick={() => setShowRecurrenceEditor((prev) => !prev)}
              >
                {showRecurrenceEditor ? 'Hide options' : 'Customize'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px] text-status-danger hover:text-status-danger"
                onClick={() => {
                  setShowRecurrenceEditor(false);
                  onChange({...parsed, recurrence: null});
                }}
              >
                Clear repeat
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                const draft = createDefaultRecurrenceDraft(parsed.dueDate, true);
                onChange({
                  ...parsed,
                  dueDate: draft.startDate,
                  recurrence: parsedRecurrenceFromDraft(draft),
                });
                setShowRecurrenceEditor(true);
              }}
            >
              <Plus className="h-3 w-3" />
              Repeat
            </Button>
          )}
        </div>

        {parsed.recurrence && showRecurrenceEditor && (
          <RecurrenceConfigPanel
            hideToggle
            compact
            value={recurrenceDraftFromParsed(parsed.recurrence)}
            onChange={(draft) =>
              onChange({
                ...parsed,
                dueDate: draft.startDate,
                recurrence: parsedRecurrenceFromDraft(draft),
              })
            }
          />
        )}
      </div>

      {/* Reminders */}
      <div className="border-t border-border-subtle pt-2">
        <ReminderConfigSection
          mode="draft"
          compact
          dueDate={parsed.dueDate}
          dueTime={parsed.dueTime}
          allowRelativeWithoutDueDate={Boolean(parsed.recurrence)}
          templates={parsedRemindersList.map((r): ReminderTemplate => ({
            reminderType: r.reminderType,
            relativeOffsetMinutes: r.relativeOffsetMinutes,
            triggerAt: r.triggerAt,
            isEnabled: true,
          }))}
          onChange={(nextTemplates) =>
            onChange({
              ...parsed,
              reminders: nextTemplates.map((tpl) => ({
                reminderType: tpl.reminderType,
                relativeOffsetMinutes: tpl.relativeOffsetMinutes,
                triggerAt: tpl.triggerAt,
                label: formatReminderLabel(
                  tpl.reminderType,
                  tpl.relativeOffsetMinutes,
                  tpl.triggerAt,
                ),
                confidence: 1,
              })),
            })
          }
        />
      </div>

      {/* Subtasks */}
      <div className="space-y-1.5 border-t border-border-subtle pt-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-content-secondary">Subtasks</span>
          <span className="font-mono text-[11px] text-content-muted tabular-nums">
            {parsed.subtasks.length} queued
          </span>
        </div>
        {parsed.subtasks.length > 0 && (
          <ul className="space-y-1">
            {parsed.subtasks.map((sub, idx) => (
              <li
                key={`${sub}-${idx}`}
                className="flex items-center justify-between gap-2 rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-content-main"
              >
                <span className="truncate">{sub}</span>
                <IconButton
                  label="Remove subtask"
                  size="sm"
                  onClick={() =>
                    onChange({
                      ...parsed,
                      subtasks: parsed.subtasks.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 className="h-3 w-3 text-status-danger" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-1.5">
          <Input
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const trimmed = newSubtask.trim();
                if (!trimmed) return;
                onChange({...parsed, subtasks: [...parsed.subtasks, trimmed]});
                setNewSubtask('');
              }
            }}
            placeholder="Add subtask..."
            className="h-7 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 px-2 text-xs"
            disabled={!newSubtask.trim()}
            onClick={() => {
              const trimmed = newSubtask.trim();
              if (!trimmed) return;
              onChange({...parsed, subtasks: [...parsed.subtasks, trimmed]});
              setNewSubtask('');
            }}
          >
            <Plus className="h-3 w-3" />
            Add
          </Button>
        </div>
      </div>
    </div>
  );
}
