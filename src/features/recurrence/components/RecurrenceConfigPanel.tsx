import {useMemo} from 'react';
import {AlertCircle, CalendarDays, Repeat} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {previewRecurrenceInWeb} from '@/features/recurrence/services/recurrenceDateCalculator';
import type {
  EndCondition,
  MonthlyPolicy,
  ParsedRecurrence,
  RecurrenceFrequency,
  RecurrenceRule,
} from '@/features/recurrence/types/recurrence';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

export interface RecurrenceDraft {
  enabled: boolean;
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endCondition: EndCondition;
  endDate: string | null;
  maxOccurrences: number | null;
  daysOfWeek: number[];
  dayOfMonth: number | null;
  monthOfYear: number | null;
  weekOfMonth: number | null;
  weekdayOfMonth: number | null;
  monthlyPolicy: MonthlyPolicy;
}

const WEEKDAY_BTNS: Array<{iso: number; short: string; label: string}> = [
  {iso: 1, short: 'Mon', label: 'Monday'},
  {iso: 2, short: 'Tue', label: 'Tuesday'},
  {iso: 3, short: 'Wed', label: 'Wednesday'},
  {iso: 4, short: 'Thu', label: 'Thursday'},
  {iso: 5, short: 'Fri', label: 'Friday'},
  {iso: 6, short: 'Sat', label: 'Saturday'},
  {iso: 7, short: 'Sun', label: 'Sunday'},
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function createDefaultRecurrenceDraft(
  startDate?: string | null,
  enabled: boolean = false,
): RecurrenceDraft {
  const effectiveStart =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : getLocalTodayYmd();
  const [, monthStr, dayStr] = effectiveStart.split('-');
  return {
    enabled,
    frequency: 'daily',
    interval: 1,
    startDate: effectiveStart,
    endCondition: 'never',
    endDate: null,
    maxOccurrences: null,
    daysOfWeek: [],
    dayOfMonth: Number(dayStr) || 1,
    monthOfYear: Number(monthStr) || 1,
    weekOfMonth: null,
    weekdayOfMonth: null,
    monthlyPolicy: 'clamp',
  };
}

export function recurrenceDraftFromParsed(parsed: ParsedRecurrence): RecurrenceDraft {
  return {
    enabled: true,
    frequency: parsed.frequency,
    interval: parsed.interval,
    startDate: parsed.startDate,
    endCondition: parsed.endCondition,
    endDate: parsed.endDate,
    maxOccurrences: parsed.maxOccurrences,
    daysOfWeek: parsed.daysOfWeek,
    dayOfMonth: parsed.dayOfMonth,
    monthOfYear: parsed.monthOfYear,
    weekOfMonth: parsed.weekOfMonth,
    weekdayOfMonth: parsed.weekdayOfMonth,
    monthlyPolicy: parsed.monthlyPolicy,
  };
}

export function recurrenceDraftFromRule(rule: RecurrenceRule): RecurrenceDraft {
  return {
    enabled: true,
    frequency: rule.frequency,
    interval: rule.interval,
    startDate: rule.startDate,
    endCondition: rule.endCondition,
    endDate: rule.endDate,
    maxOccurrences: rule.maxOccurrences,
    daysOfWeek: rule.daysOfWeek,
    dayOfMonth: rule.dayOfMonth,
    monthOfYear: rule.monthOfYear,
    weekOfMonth: rule.weekOfMonth,
    weekdayOfMonth: rule.weekdayOfMonth,
    monthlyPolicy: rule.monthlyPolicy,
  };
}

export function parsedRecurrenceFromDraft(draft: RecurrenceDraft): ParsedRecurrence {
  const preview = previewRecurrenceInWeb({
    frequency: draft.frequency,
    interval: draft.interval,
    startDate: draft.startDate,
    endDate: draft.endCondition === 'on_date' ? draft.endDate : null,
    maxOccurrences: draft.endCondition === 'after_count' ? draft.maxOccurrences : null,
    daysOfWeek: draft.daysOfWeek,
    dayOfMonth: draft.dayOfMonth,
    monthOfYear: draft.monthOfYear,
    weekOfMonth: draft.weekOfMonth,
    weekdayOfMonth: draft.weekdayOfMonth,
    monthlyPolicy: draft.monthlyPolicy,
    endCondition: draft.endCondition,
    count: 5,
  });

  return {
    frequency: draft.frequency,
    interval: draft.interval,
    startDate: draft.startDate,
    endDate: draft.endCondition === 'on_date' ? draft.endDate : null,
    maxOccurrences: draft.endCondition === 'after_count' ? draft.maxOccurrences : null,
    daysOfWeek: draft.daysOfWeek,
    dayOfMonth: draft.dayOfMonth,
    monthOfYear: draft.monthOfYear,
    weekOfMonth: draft.weekOfMonth,
    weekdayOfMonth: draft.weekdayOfMonth,
    monthlyPolicy: draft.monthlyPolicy,
    endCondition: draft.endCondition,
    summary: preview.summary || 'Custom recurrence',
    confidence: 1,
  };
}

export interface RecurrenceConfigPanelProps {
  value: RecurrenceDraft;
  onChange: (next: RecurrenceDraft) => void;
  hideToggle?: boolean;
  compact?: boolean;
}

export function RecurrenceConfigPanel({
  value,
  onChange,
  hideToggle = false,
  compact = false,
}: RecurrenceConfigPanelProps) {
  const preview = useMemo(() => {
    if (!value.enabled) return null;
    return previewRecurrenceInWeb({
      frequency: value.frequency,
      interval: value.interval,
      startDate: value.startDate,
      endDate: value.endCondition === 'on_date' ? value.endDate : null,
      maxOccurrences: value.endCondition === 'after_count' ? value.maxOccurrences : null,
      daysOfWeek: value.daysOfWeek,
      dayOfMonth: value.dayOfMonth,
      monthOfYear: value.monthOfYear,
      weekOfMonth: value.weekOfMonth,
      weekdayOfMonth: value.weekdayOfMonth,
      monthlyPolicy: value.monthlyPolicy,
      endCondition: value.endCondition,
      count: 6,
    });
  }, [value]);

  const activePreset = useMemo(() => {
    if (!value.enabled) return 'none';
    if (value.frequency === 'daily' && value.interval === 1) return 'daily';
    if (
      value.frequency === 'weekly' &&
      value.interval === 1 &&
      [1, 2, 3, 4, 5].every((d) => value.daysOfWeek.includes(d)) &&
      value.daysOfWeek.length === 5
    ) {
      return 'weekdays';
    }
    if (value.frequency === 'weekly' && value.interval === 1 && value.daysOfWeek.length <= 1) {
      return 'weekly';
    }
    if (value.frequency === 'monthly' && value.interval === 1 && value.weekOfMonth === null) {
      return 'monthly';
    }
    if (value.frequency === 'yearly' && value.interval === 1 && value.weekOfMonth === null) {
      return 'yearly';
    }
    return 'custom';
  }, [value]);

  const applyPreset = (preset: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly') => {
    const start = value.startDate || getLocalTodayYmd();
    const parsedStart = new Date(`${start}T12:00:00`);
    const isoDay = parsedStart.getDay() === 0 ? 7 : parsedStart.getDay();

    if (preset === 'daily') {
      onChange({
        ...value,
        enabled: true,
        frequency: 'daily',
        interval: 1,
        daysOfWeek: [],
        dayOfMonth: null,
        monthOfYear: null,
        weekOfMonth: null,
        weekdayOfMonth: null,
      });
    } else if (preset === 'weekdays') {
      onChange({
        ...value,
        enabled: true,
        frequency: 'weekly',
        interval: 1,
        daysOfWeek: [1, 2, 3, 4, 5],
        dayOfMonth: null,
        monthOfYear: null,
        weekOfMonth: null,
        weekdayOfMonth: null,
      });
    } else if (preset === 'weekly') {
      onChange({
        ...value,
        enabled: true,
        frequency: 'weekly',
        interval: 1,
        daysOfWeek: [isoDay],
        dayOfMonth: null,
        monthOfYear: null,
        weekOfMonth: null,
        weekdayOfMonth: null,
      });
    } else if (preset === 'monthly') {
      onChange({
        ...value,
        enabled: true,
        frequency: 'monthly',
        interval: 1,
        daysOfWeek: [],
        dayOfMonth: parsedStart.getDate(),
        monthOfYear: null,
        weekOfMonth: null,
        weekdayOfMonth: null,
      });
    } else {
      onChange({
        ...value,
        enabled: true,
        frequency: 'yearly',
        interval: 1,
        daysOfWeek: [],
        dayOfMonth: parsedStart.getDate(),
        monthOfYear: parsedStart.getMonth() + 1,
        weekOfMonth: null,
        weekdayOfMonth: null,
      });
    }
  };

  const isMonthlyWeekdayMode = value.frequency === 'monthly' && value.weekOfMonth !== null;
  const isYearlyWeekdayMode = value.frequency === 'yearly' && value.weekOfMonth !== null;
  const showMonthlyPolicy =
    (value.frequency === 'monthly' &&
      !isMonthlyWeekdayMode &&
      value.dayOfMonth !== null &&
      value.dayOfMonth >= 29) ||
    (value.frequency === 'yearly' &&
      !isYearlyWeekdayMode &&
      value.monthOfYear === 2 &&
      value.dayOfMonth === 29);

  const toggleWeekday = (iso: number) => {
    const exists = value.daysOfWeek.includes(iso);
    const next = exists
      ? value.daysOfWeek.filter((d) => d !== iso)
      : [...value.daysOfWeek, iso].sort((a, b) => a - b);
    onChange({
      ...value,
      daysOfWeek: next.length > 0 ? next : [iso],
    });
  };

  return (
    <div
      className={cn(
        'rounded-lg border border-border-default bg-surface-secondary/35',
        compact ? 'p-2.5 space-y-2.5' : 'p-3.5 space-y-3',
      )}
    >
      {!hideToggle && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Repeat className="h-3.5 w-3.5 text-accent-primary" />
            <span className="text-xs font-semibold text-content-main">Repeat Schedule</span>
            {value.enabled && preview?.valid && (
              <span className="text-[11px] font-medium text-accent-primary truncate max-w-60">
                · {preview.summary}
              </span>
            )}
          </div>
          <Switch
            checked={value.enabled}
            onCheckedChange={(enabled) => onChange({...value, enabled})}
            aria-label="Enable recurring schedule"
          />
        </div>
      )}

      {value.enabled && (
        <div className="space-y-3">
          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1">
            {(
              [
                {key: 'daily', label: 'Daily'},
                {key: 'weekdays', label: 'Weekdays'},
                {key: 'weekly', label: 'Weekly'},
                {key: 'monthly', label: 'Monthly'},
                {key: 'yearly', label: 'Yearly'},
              ] as const
            ).map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                className={cn(
                  'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  activePreset === preset.key
                    ? 'border-accent-primary bg-accent-primary-subtle text-accent-primary'
                    : 'border-border-default bg-surface-card text-content-secondary hover:text-content-main',
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Frequency & Interval */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-content-secondary">Frequency</span>
              <Select
                value={value.frequency}
                onValueChange={(nextFreq: RecurrenceFrequency) => {
                  const start = value.startDate || getLocalTodayYmd();
                  const d = new Date(`${start}T12:00:00`);
                  const isoDay = d.getDay() === 0 ? 7 : d.getDay();
                  onChange({
                    ...value,
                    frequency: nextFreq,
                    daysOfWeek:
                      nextFreq === 'weekly'
                        ? value.daysOfWeek.length > 0
                          ? value.daysOfWeek
                          : [isoDay]
                        : [],
                    dayOfMonth:
                      nextFreq === 'monthly' || nextFreq === 'yearly'
                        ? (value.dayOfMonth ?? d.getDate())
                        : null,
                    monthOfYear:
                      nextFreq === 'yearly' ? (value.monthOfYear ?? d.getMonth() + 1) : null,
                    weekOfMonth:
                      nextFreq === 'monthly' || nextFreq === 'yearly' ? value.weekOfMonth : null,
                    weekdayOfMonth:
                      nextFreq === 'monthly' || nextFreq === 'yearly' ? value.weekdayOfMonth : null,
                  });
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="recurrence-interval"
                className="text-[11px] font-medium text-content-secondary"
              >
                Every N{' '}
                {value.frequency === 'daily'
                  ? 'days'
                  : value.frequency === 'weekly'
                    ? 'weeks'
                    : value.frequency === 'monthly'
                      ? 'months'
                      : 'years'}
              </label>
              <Input
                id="recurrence-interval"
                type="number"
                min={1}
                max={365}
                value={value.interval}
                onChange={(e) =>
                  onChange({
                    ...value,
                    interval: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                  })
                }
                className="h-8 font-mono text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="recurrence-start-date"
                className="text-[11px] font-medium text-content-secondary"
              >
                Start Date
              </label>
              <Input
                id="recurrence-start-date"
                type="date"
                value={value.startDate}
                onChange={(e) => onChange({...value, startDate: e.target.value})}
                className="h-8 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          {/* Weekly Days Selector */}
          {value.frequency === 'weekly' && (
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-content-secondary">Repeat on</span>
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_BTNS.map((day) => {
                  const active = value.daysOfWeek.includes(day.iso);
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleWeekday(day.iso)}
                      className={cn(
                        'rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-accent-primary bg-accent-primary text-white'
                          : 'border-border-default bg-surface-card text-content-secondary hover:text-content-main',
                      )}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Monthly Pattern */}
          {value.frequency === 'monthly' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const startDay = Number(value.startDate.split('-')[2]) || 1;
                    onChange({
                      ...value,
                      dayOfMonth: value.dayOfMonth ?? startDay,
                      weekOfMonth: null,
                      weekdayOfMonth: null,
                    });
                  }}
                  className={cn(
                    'rounded border px-2 py-1 text-[11px] font-medium cursor-pointer',
                    !isMonthlyWeekdayMode
                      ? 'border-accent-primary bg-accent-primary-subtle text-accent-primary'
                      : 'border-border-default bg-surface-card text-content-secondary',
                  )}
                >
                  Day of month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(`${value.startDate || getLocalTodayYmd()}T12:00:00`);
                    const isoDay = d.getDay() === 0 ? 7 : d.getDay();
                    onChange({
                      ...value,
                      dayOfMonth: null,
                      weekOfMonth: value.weekOfMonth ?? 1,
                      weekdayOfMonth: value.weekdayOfMonth ?? isoDay,
                    });
                  }}
                  className={cn(
                    'rounded border px-2 py-1 text-[11px] font-medium cursor-pointer',
                    isMonthlyWeekdayMode
                      ? 'border-accent-primary bg-accent-primary-subtle text-accent-primary'
                      : 'border-border-default bg-surface-card text-content-secondary',
                  )}
                >
                  Weekday of month
                </button>
              </div>

              {!isMonthlyWeekdayMode ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <span className="text-[11px] text-content-muted">Day</span>
                    <Select
                      value={String(value.dayOfMonth ?? 1)}
                      onValueChange={(val) =>
                        onChange({
                          ...value,
                          dayOfMonth: Number(val),
                          weekOfMonth: null,
                          weekdayOfMonth: null,
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="-1">Last day of month</SelectItem>
                        {Array.from({length: 31}, (_, idx) => idx + 1).map((dayNum) => (
                          <SelectItem key={dayNum} value={String(dayNum)}>
                            Day {dayNum}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Select
                    value={String(value.weekOfMonth ?? 1)}
                    onValueChange={(val) => onChange({...value, weekOfMonth: Number(val)})}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1st</SelectItem>
                      <SelectItem value="2">2nd</SelectItem>
                      <SelectItem value="3">3rd</SelectItem>
                      <SelectItem value="4">4th</SelectItem>
                      <SelectItem value="-1">Last</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(value.weekdayOfMonth ?? 1)}
                    onValueChange={(val) => onChange({...value, weekdayOfMonth: Number(val)})}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEKDAY_BTNS.map((d) => (
                        <SelectItem key={d.iso} value={String(d.iso)}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Yearly Pattern */}
          {value.frequency === 'yearly' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-content-secondary">Month</span>
                <Select
                  value={String(value.monthOfYear ?? 1)}
                  onValueChange={(val) => onChange({...value, monthOfYear: Number(val)})}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((mName, idx) => (
                      <SelectItem key={mName} value={String(idx + 1)}>
                        {mName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-content-secondary">Day of Month</span>
                <Select
                  value={String(value.dayOfMonth ?? 1)}
                  onValueChange={(val) =>
                    onChange({
                      ...value,
                      dayOfMonth: Number(val),
                      weekOfMonth: null,
                      weekdayOfMonth: null,
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="-1">Last day of month</SelectItem>
                    {Array.from({length: 31}, (_, idx) => idx + 1).map((dayNum) => (
                      <SelectItem key={dayNum} value={String(dayNum)}>
                        Day {dayNum}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Short-Month / Leap-Year Policy */}
          {showMonthlyPolicy && (
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-content-secondary">
                Short Month / Leap-Year Policy
              </span>
              <Select
                value={value.monthlyPolicy}
                onValueChange={(val: MonthlyPolicy) => onChange({...value, monthlyPolicy: val})}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="clamp">
                    Clamp to last day of shorter month (e.g. Feb 28)
                  </SelectItem>
                  <SelectItem value="skip">Skip months without that calendar day</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* End Condition */}
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-content-secondary">Ends</span>
              <Select
                value={value.endCondition}
                onValueChange={(val: EndCondition) =>
                  onChange({
                    ...value,
                    endCondition: val,
                    endDate: val === 'on_date' ? (value.endDate ?? value.startDate) : null,
                    maxOccurrences: val === 'after_count' ? (value.maxOccurrences ?? 10) : null,
                  })
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="never">Never (30-day rolling window)</SelectItem>
                  <SelectItem value="on_date">On date</SelectItem>
                  <SelectItem value="after_count">After N occurrences</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {value.endCondition === 'on_date' && (
              <div className="space-y-1">
                <label
                  htmlFor="recurrence-end-date"
                  className="text-[11px] font-medium text-content-secondary"
                >
                  End Date
                </label>
                <Input
                  id="recurrence-end-date"
                  type="date"
                  value={value.endDate ?? ''}
                  onChange={(e) => onChange({...value, endDate: e.target.value || null})}
                  className="h-8 font-mono text-xs tabular-nums"
                />
              </div>
            )}

            {value.endCondition === 'after_count' && (
              <div className="space-y-1">
                <label
                  htmlFor="recurrence-max-occ"
                  className="text-[11px] font-medium text-content-secondary"
                >
                  Occurrences
                </label>
                <Input
                  id="recurrence-max-occ"
                  type="number"
                  min={1}
                  max={1000}
                  value={value.maxOccurrences ?? 1}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      maxOccurrences: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                    })
                  }
                  className="h-8 font-mono text-xs tabular-nums"
                />
              </div>
            )}
          </div>

          {/* Validation or Live Next Occurrences Preview */}
          {preview && (
            <div className="rounded-md border border-border-subtle bg-surface-card p-2.5 text-xs space-y-1.5">
              {!preview.valid ? (
                <div className="flex items-start gap-1.5 text-status-danger">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{preview.validationError}</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-content-main">{preview.summary}</span>
                    <span className="font-mono text-[11px] text-content-muted">
                      Next {preview.dates.length} dates
                    </span>
                  </div>
                  {preview.policyNote && (
                    <p className="text-[11px] text-content-secondary">{preview.policyNote}</p>
                  )}
                  {preview.dates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {preview.dates.map((ymd) => (
                        <span
                          key={ymd}
                          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-secondary/60 px-1.5 py-0.5 font-mono text-[11px] text-content-main tabular-nums"
                        >
                          <CalendarDays className="h-2.5 w-2.5 text-content-muted" />
                          {ymd}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
