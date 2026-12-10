import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import {Sparkles} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  GOAL_PRESET_TEMPLATES,
  type CreateGoalInput,
  type GoalMetricType,
  type GoalTemplatePreset,
  type GoalType,
  type GoalWithProgress,
  type UpdateGoalInput,
} from '@/features/productivity/types/goals';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

interface GoalCreationDialogProps {
  open: boolean;
  editingGoal?: GoalWithProgress | null;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateGoalInput) => Promise<unknown>;
  onUpdate: (input: UpdateGoalInput) => Promise<unknown>;
}

const GOAL_TYPES: {value: GoalType; label: string}[] = [
  {value: 'daily', label: 'Daily Task Goal'},
  {value: 'weekly', label: 'Weekly Task Goal'},
  {value: 'monthly', label: 'Monthly Task Goal'},
  {value: 'project', label: 'Project Completion Goal'},
  {value: 'completion_rate', label: 'Completion Rate Goal (%)'},
];

export function GoalCreationDialog({
  open,
  editingGoal,
  onOpenChange,
  onCreate,
  onUpdate,
}: GoalCreationDialogProps) {
  const projects = useProjectStore((s) => s.projects);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [goalType, setGoalType] = useState<GoalType>('daily');
  const [metricType, setMetricType] = useState<GoalMetricType>('tasks_completed');
  const [targetValue, setTargetValue] = useState('5');
  const [projectId, setProjectId] = useState<string>('');
  const [startDate, setStartDate] = useState(() => getLocalTodayYmd());
  const [endDate, setEndDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingGoal) {
      const g = editingGoal.goal;
      setName(g.name);
      setDescription(g.description ?? '');
      setGoalType(g.goalType);
      setMetricType(g.metricType);
      setTargetValue(String(g.targetValue));
      setProjectId(g.projectId ?? '');
      setStartDate(g.startDate);
      setEndDate(g.endDate ?? '');
    } else {
      setName('');
      setDescription('');
      setGoalType('daily');
      setMetricType('tasks_completed');
      setTargetValue('5');
      setProjectId('');
      setStartDate(getLocalTodayYmd());
      setEndDate('');
    }
  }, [open, editingGoal]);

  const applyPreset = (preset: GoalTemplatePreset) => {
    setName(preset.name);
    setDescription(preset.description);
    setGoalType(preset.goalType);
    setMetricType(preset.metricType);
    setTargetValue(String(preset.targetValue));
    if (preset.requiresProject && !projectId && projects.length > 0) {
      setProjectId(projects[0].id);
    }
  };

  const handleGoalTypeChange = (nextType: GoalType) => {
    setGoalType(nextType);
    if (nextType === 'project') {
      setMetricType('project_completion');
      setTargetValue('100');
      if (!projectId && projects.length > 0) {
        setProjectId(projects[0].id);
      }
    } else if (nextType === 'completion_rate') {
      setMetricType('completion_rate');
      if (Number(targetValue) > 100 || Number(targetValue) <= 0) {
        setTargetValue('80');
      }
    } else if (metricType === 'project_completion' || metricType === 'completion_rate') {
      setMetricType('tasks_completed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const numericTarget = Number(targetValue);
    if (!trimmedName) {
      toast.error('Please enter a goal name.');
      return;
    }
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      toast.error('Target value must be a positive number.');
      return;
    }
    if ((goalType === 'completion_rate' || goalType === 'project') && numericTarget > 100) {
      toast.error('Percentage targets cannot exceed 100%.');
      return;
    }
    if (goalType === 'project' && !projectId) {
      toast.error('Please choose a project for a project completion goal.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingGoal) {
        await onUpdate({
          id: editingGoal.goal.id,
          name: trimmedName,
          description: description.trim() || null,
          goalType,
          metricType,
          targetValue: Math.round(numericTarget),
          projectId: projectId || null,
          startDate,
          endDate: endDate.trim() || null,
        });
        toast.success(`Updated "${trimmedName}"`);
      } else {
        await onCreate({
          name: trimmedName,
          description: description.trim() || null,
          goalType,
          metricType,
          targetValue: Math.round(numericTarget),
          projectId: projectId || null,
          startDate,
          endDate: endDate.trim() || null,
        });
        toast.success(`Created goal "${trimmedName}"`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save goal.');
    } finally {
      setIsSaving(false);
    }
  };

  const isEditing = Boolean(editingGoal);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Productivity Goal' : 'Create Productivity Goal'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Updates apply to the active period while preserving closed historical snapshots.'
              : 'Pick a ready-made template or define a custom target tracked locally in Taskora.'}
          </DialogDescription>
        </DialogHeader>

        {!isEditing && (
          <div className="space-y-2 pt-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-content-secondary">
              <Sparkles className="h-3.5 w-3.5 text-accent-primary" />
              <span>Quick Templates</span>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {GOAL_PRESET_TEMPLATES.map((preset) => {
                const active = name === preset.name && goalType === preset.goalType;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={cn(
                      'rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                      active
                        ? 'border-accent-primary bg-surface-active text-accent-primary font-medium'
                        : 'border-border-default bg-surface-secondary/50 text-content-main hover:bg-surface-hover',
                    )}
                  >
                    <p className="font-medium">{preset.name}</p>
                    <p className="mt-0.5 text-[11px] text-content-muted line-clamp-1">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label htmlFor="goal-name" className="text-xs font-medium text-content-secondary">
              Goal Name
            </label>
            <Input
              id="goal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Daily 5 Tasks"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Goal Type</label>
              <Select value={goalType} onValueChange={(v) => handleGoalTypeChange(v as GoalType)}>
                <SelectTrigger aria-label="Goal Type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOAL_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="goal-target" className="text-xs font-medium text-content-secondary">
                {goalType === 'project' || goalType === 'completion_rate'
                  ? 'Target Percentage (%)'
                  : 'Target Tasks'}
              </label>
              <Input
                id="goal-target"
                type="number"
                min={1}
                max={goalType === 'project' || goalType === 'completion_rate' ? 100 : 10000}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="font-mono"
                required
              />
            </div>
          </div>

          {(goalType === 'daily' || goalType === 'weekly' || goalType === 'monthly') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Metric</label>
                <Select
                  value={metricType}
                  onValueChange={(v) => setMetricType(v as GoalMetricType)}
                >
                  <SelectTrigger aria-label="Metric">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tasks_completed">Tasks Completed</SelectItem>
                    <SelectItem value="tasks_created">Tasks Created</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">
                  Project Scope (Optional)
                </label>
                <Select
                  value={projectId || '__all__'}
                  onValueChange={(v) => setProjectId(v === '__all__' ? '' : v)}
                >
                  <SelectTrigger aria-label="Project Scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Projects</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {(goalType === 'project' || goalType === 'completion_rate') && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">
                {goalType === 'project' ? 'Project (Required)' : 'Project Scope (Optional)'}
              </label>
              <Select
                value={projectId || (goalType === 'project' ? '' : '__all__')}
                onValueChange={(v) => setProjectId(v === '__all__' ? '' : v)}
              >
                <SelectTrigger aria-label="Project Selection">
                  <SelectValue placeholder="Choose a project..." />
                </SelectTrigger>
                <SelectContent>
                  {goalType !== 'project' && <SelectItem value="__all__">All Projects</SelectItem>}
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="goal-start" className="text-xs font-medium text-content-secondary">
                Start Date
              </label>
              <Input
                id="goal-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="goal-end" className="text-xs font-medium text-content-secondary">
                End Date (Optional)
              </label>
              <Input
                id="goal-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="goal-desc" className="text-xs font-medium text-content-secondary">
              Notes (Optional)
            </label>
            <Input
              id="goal-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Context or milestone details..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Goal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
