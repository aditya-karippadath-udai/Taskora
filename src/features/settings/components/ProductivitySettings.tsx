import {useEffect} from 'react';
import {BarChart3, Flame, RotateCcw} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';
import type {
  DateRangePreset,
  PreferredChartType,
  UpdateProductivitySettingsInput,
} from '@/features/productivity/types/analytics';
import {cn} from '@/utils/cn';

const WEEKDAYS = [
  {value: 0, label: 'Sun'},
  {value: 1, label: 'Mon'},
  {value: 2, label: 'Tue'},
  {value: 3, label: 'Wed'},
  {value: 4, label: 'Thu'},
  {value: 5, label: 'Fri'},
  {value: 6, label: 'Sat'},
];

function SettingRow({
  title,
  description,
  control,
}: {
  title: string;
  description: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5 pr-4">
        <p className="text-sm font-medium text-content-main">{title}</p>
        <p className="text-xs leading-relaxed text-content-secondary">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function ProductivitySettings() {
  const settings = useProductivityStore((s) => s.settings);
  const settingsLoaded = useProductivityStore((s) => s.settingsLoaded);
  const loadSettings = useProductivityStore((s) => s.loadSettings);
  const updateSettings = useProductivityStore((s) => s.updateSettings);
  const resetDismissedInsights = useProductivityStore((s) => s.resetDismissedInsights);

  useEffect(() => {
    if (!settingsLoaded) {
      void loadSettings();
    }
  }, [settingsLoaded, loadSettings]);

  const handleUpdate = async (patch: UpdateProductivitySettingsInput, message: string) => {
    try {
      await updateSettings(patch);
      toast.success(message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save productivity settings.');
    }
  };

  const toggleWorkingDay = (weekday: number) => {
    if (!settings) return;
    const current = new Set(settings.streakWorkingDays);
    if (current.has(weekday)) {
      if (current.size <= 1) {
        toast.error('At least one working day must remain selected.');
        return;
      }
      current.delete(weekday);
    } else {
      current.add(weekday);
    }
    const next = Array.from(current).sort((a, b) => a - b);
    void handleUpdate({streakWorkingDays: next}, 'Working days updated');
  };

  if (!settings) {
    return (
      <Card>
        <CardContent className="p-6 text-xs text-content-muted">
          Loading productivity preferences...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent-primary" />
            Analytics & Counting Policy
          </CardTitle>
          <CardDescription>
            Configure calendar boundaries, default chart presentation, and task-counting rules
            across all local reports and goals.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border-subtle pt-0">
          <SettingRow
            title="First Day of Week"
            description="Controls how weekly completion windows and weekly goals align to calendar boundaries."
            control={
              <Select
                value={String(settings.firstDayOfWeek)}
                onValueChange={(value) =>
                  void handleUpdate({firstDayOfWeek: Number(value)}, 'First day of week updated')
                }
              >
                <SelectTrigger className="w-40" aria-label="First Day of Week">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Monday</SelectItem>
                  <SelectItem value="0">Sunday</SelectItem>
                  <SelectItem value="6">Saturday</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Daily Rollover Time"
            description="Hour when a logical productivity day resets (24-hour HH:MM local time)."
            control={
              <Input
                type="time"
                value={settings.dailyResetTime}
                onChange={(e) => {
                  if (e.target.value) {
                    void handleUpdate(
                      {dailyResetTime: e.target.value},
                      `Daily rollover time set to ${e.target.value}`,
                    );
                  }
                }}
                className="w-32 font-mono text-xs"
                aria-label="Daily Rollover Time"
              />
            }
          />

          <SettingRow
            title="Default Analytics Range"
            description="Initial date window loaded on the Productivity Overview page."
            control={
              <Select
                value={settings.defaultDateRange}
                onValueChange={(value) =>
                  void handleUpdate(
                    {defaultDateRange: value as Exclude<DateRangePreset, 'custom'>},
                    `Default date range set to ${value}`,
                  )
                }
              >
                <SelectTrigger className="w-40" aria-label="Default Analytics Range">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">Last 7 Days</SelectItem>
                  <SelectItem value="30d">Last 30 Days</SelectItem>
                  <SelectItem value="90d">Last 90 Days</SelectItem>
                  <SelectItem value="6m">Last 6 Months</SelectItem>
                  <SelectItem value="12m">Last 12 Months</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Preferred Trend Chart Type"
            description="Default chart geometry rendered for completion trends."
            control={
              <Select
                value={settings.preferredChartType}
                onValueChange={(value) =>
                  void handleUpdate(
                    {preferredChartType: value as PreferredChartType},
                    `Chart style set to ${value}`,
                  )
                }
              >
                <SelectTrigger className="w-40" aria-label="Preferred Trend Chart Type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bar">Bar Chart</SelectItem>
                  <SelectItem value="line">Line Chart</SelectItem>
                  <SelectItem value="area">Area Chart</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Count Subtasks in Analytics & Goals"
            description="Off: count top-level tasks only. On: count leaf tasks only so parent tasks and subtasks never double-count."
            control={
              <Switch
                checked={settings.countSubtasksInGoals}
                onCheckedChange={(checked) =>
                  void handleUpdate(
                    {countSubtasksInGoals: checked},
                    checked
                      ? 'Counting leaf tasks (subtasks included without double-counting)'
                      : 'Counting top-level tasks only',
                  )
                }
                aria-label="Count Subtasks in Analytics & Goals"
              />
            }
          />

          <SettingRow
            title="Include Archived Projects by Default"
            description="Include archived projects when computing cross-project analytics comparisons."
            control={
              <Switch
                checked={settings.includeArchivedProjects}
                onCheckedChange={(checked) =>
                  void handleUpdate(
                    {includeArchivedProjects: checked},
                    checked ? 'Archived projects included' : 'Archived projects excluded',
                  )
                }
                aria-label="Include Archived Projects by Default"
              />
            }
          />

          <SettingRow
            title="Exclude Deleted (Trash) Tasks"
            description="Exclude soft-deleted tasks from completion metrics, streaks, and goals."
            control={
              <Switch
                checked={settings.excludeDeletedTasks}
                onCheckedChange={(checked) =>
                  void handleUpdate(
                    {excludeDeletedTasks: checked},
                    checked ? 'Deleted tasks excluded' : 'Deleted tasks included',
                  )
                }
                aria-label="Exclude Deleted Tasks"
              />
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-status-warning" />
            Streak & Insights Rules
          </CardTitle>
          <CardDescription>
            Adjusting your daily streak target records a new threshold from today forward without
            rewriting past streaks.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border-subtle pt-0">
          <SettingRow
            title="Daily Streak Target"
            description="Minimum completed tasks required on a qualifying day to extend your streak."
            control={
              <Select
                value={String(settings.streakDailyTarget)}
                onValueChange={(value) =>
                  void handleUpdate(
                    {streakDailyTarget: Number(value)},
                    `Daily streak target set to ${value} tasks`,
                  )
                }
              >
                <SelectTrigger className="w-40 font-mono" aria-label="Daily Streak Target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 5, 8, 10, 15].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} {n === 1 ? 'task / day' : 'tasks / day'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Require Target on Every Day (Including Weekends)"
            description="When off, non-working days do not break your streak unless you choose to enforce every calendar day."
            control={
              <Switch
                checked={settings.streakCountNonWorkingDays}
                onCheckedChange={(checked) =>
                  void handleUpdate(
                    {streakCountNonWorkingDays: checked},
                    checked
                      ? 'Every calendar day counts toward streak requirements'
                      : 'Non-working days preserve streaks without penalty',
                  )
                }
                aria-label="Require Target on Every Day"
              />
            }
          />

          <SettingRow
            title="Working Days Schedule"
            description="Days considered active working days when weekend/rest-day grace is active."
            control={
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map((day) => {
                  const active = settings.streakWorkingDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleWorkingDay(day.value)}
                      className={cn(
                        'rounded-md border px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-accent-primary bg-surface-active text-accent-primary'
                          : 'border-border-default bg-surface-secondary text-content-muted hover:text-content-main',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            }
          />

          <SettingRow
            title="Reset Dismissed Insights"
            description="Re-enable all previously dismissed productivity insight cards."
            control={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  void resetDismissedInsights().then(() =>
                    toast.success('Dismissed insights restored'),
                  )
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Insights
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
