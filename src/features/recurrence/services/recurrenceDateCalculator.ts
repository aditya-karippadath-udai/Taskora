import type {
  EndCondition,
  MonthlyPolicy,
  RecurrenceFrequency,
  RecurrencePreviewRequest,
  RecurrencePreviewResponse,
} from '@/features/recurrence/types/recurrence';

export interface NormalizedRuleSpec {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: Date;
  startDateStr: string;
  endDate: Date | null;
  endDateStr: string | null;
  maxOccurrences: number | null;
  daysOfWeek: number[];
  dayOfMonth: number | null;
  monthOfYear: number | null;
  weekOfMonth: number | null;
  weekdayOfMonth: number | null;
  monthlyPolicy: MonthlyPolicy;
  endCondition: EndCondition;
}

const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const MONTH_NAMES = [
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

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYmd(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseYmd(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function isoWeekday(date: Date): number {
  const js = date.getDay();
  return js === 0 ? 7 : js;
}

export function ordinal(n: number): string {
  if (n === -1) return 'last';
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function validateAndNormalizeSpec(input: {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  monthOfYear?: number | null;
  weekOfMonth?: number | null;
  weekdayOfMonth?: number | null;
  monthlyPolicy?: MonthlyPolicy;
  endCondition?: EndCondition;
}): {ok: true; spec: NormalizedRuleSpec} | {ok: false; error: string} {
  if (!Number.isInteger(input.interval) || input.interval < 1 || input.interval > 3650) {
    return {ok: false, error: 'Recurrence interval must be between 1 and 3650.'};
  }

  const startDate = parseYmd(input.startDate);
  if (!startDate) {
    return {ok: false, error: 'Start date must be a valid YYYY-MM-DD calendar date.'};
  }
  const startDateStr = formatYmd(startDate);

  const endCondition: EndCondition =
    input.endCondition ??
    (input.endDate ? 'on_date' : input.maxOccurrences ? 'after_count' : 'never');

  let endDate: Date | null = null;
  let endDateStr: string | null = null;
  let maxOccurrences: number | null = null;

  if (endCondition === 'on_date') {
    const raw = input.endDate?.trim() ?? '';
    if (!raw) {
      return {ok: false, error: 'End date is required when ending on a specific date.'};
    }
    const parsedEnd = parseYmd(raw);
    if (!parsedEnd) {
      return {ok: false, error: 'End date must be a valid YYYY-MM-DD calendar date.'};
    }
    if (formatYmd(parsedEnd) < startDateStr) {
      return {ok: false, error: 'Recurrence end date cannot be before start date.'};
    }
    endDate = parsedEnd;
    endDateStr = formatYmd(parsedEnd);
  } else if (endCondition === 'after_count') {
    const count = input.maxOccurrences;
    if (
      count === null ||
      count === undefined ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 1000
    ) {
      return {ok: false, error: 'Max occurrences must be between 1 and 1000.'};
    }
    maxOccurrences = count;
  }

  let daysOfWeek = [...(input.daysOfWeek ?? [])];
  for (const d of daysOfWeek) {
    if (!Number.isInteger(d) || d < 1 || d > 7) {
      return {
        ok: false,
        error: 'Days of week must be ISO weekday numbers 1 (Mon) through 7 (Sun).',
      };
    }
  }
  daysOfWeek = Array.from(new Set(daysOfWeek)).sort((a, b) => a - b);

  if (input.frequency === 'weekly' && daysOfWeek.length === 0) {
    daysOfWeek = [isoWeekday(startDate)];
  }
  if (input.frequency !== 'weekly') {
    daysOfWeek = [];
  }

  if (input.dayOfMonth !== undefined && input.dayOfMonth !== null) {
    if (input.dayOfMonth !== -1 && (input.dayOfMonth < 1 || input.dayOfMonth > 31)) {
      return {ok: false, error: 'Day of month must be 1..31 or -1 for the last day of month.'};
    }
  }
  if (input.monthOfYear !== undefined && input.monthOfYear !== null) {
    if (input.monthOfYear < 1 || input.monthOfYear > 12) {
      return {ok: false, error: 'Month of year must be between 1 and 12.'};
    }
  }
  if (input.weekOfMonth !== undefined && input.weekOfMonth !== null) {
    if (input.weekOfMonth !== -1 && (input.weekOfMonth < 1 || input.weekOfMonth > 4)) {
      return {ok: false, error: 'Week of month must be 1..4 or -1 for the last week.'};
    }
  }
  if (input.weekdayOfMonth !== undefined && input.weekdayOfMonth !== null) {
    if (input.weekdayOfMonth < 1 || input.weekdayOfMonth > 7) {
      return {ok: false, error: 'Weekday of month must be 1 (Mon) through 7 (Sun).'};
    }
  }

  const hasWom = input.weekOfMonth !== undefined && input.weekOfMonth !== null;
  const hasWdom = input.weekdayOfMonth !== undefined && input.weekdayOfMonth !== null;
  if (hasWom !== hasWdom) {
    return {
      ok: false,
      error: 'Both week of month and weekday of month must be specified together.',
    };
  }

  let dayOfMonth: number | null = null;
  let monthOfYear: number | null = null;
  let weekOfMonth: number | null = null;
  let weekdayOfMonth: number | null = null;

  if (input.frequency === 'monthly') {
    if (hasWom) {
      weekOfMonth = input.weekOfMonth ?? null;
      weekdayOfMonth = input.weekdayOfMonth ?? null;
    } else {
      dayOfMonth = input.dayOfMonth ?? startDate.getDate();
    }
  } else if (input.frequency === 'yearly') {
    monthOfYear = input.monthOfYear ?? startDate.getMonth() + 1;
    if (hasWom) {
      weekOfMonth = input.weekOfMonth ?? null;
      weekdayOfMonth = input.weekdayOfMonth ?? null;
    } else {
      dayOfMonth = input.dayOfMonth ?? startDate.getDate();
    }
  }

  return {
    ok: true,
    spec: {
      frequency: input.frequency,
      interval: input.interval,
      startDate,
      startDateStr,
      endDate,
      endDateStr,
      maxOccurrences,
      daysOfWeek,
      dayOfMonth,
      monthOfYear,
      weekOfMonth,
      weekdayOfMonth,
      monthlyPolicy: input.monthlyPolicy ?? 'clamp',
      endCondition,
    },
  };
}

function addMonths(year: number, month1To12: number, deltaMonths: number): [number, number] {
  const total = year * 12 + (month1To12 - 1) + deltaMonths;
  const newYear = Math.floor(total / 12);
  const newMonth = (((total % 12) + 12) % 12) + 1;
  return [newYear, newMonth];
}

function resolveMonthDay(
  year: number,
  month1To12: number,
  dom: number,
  policy: MonthlyPolicy,
): Date | null {
  const dim = daysInMonth(year, month1To12);
  if (dom === -1) {
    return new Date(year, month1To12 - 1, dim);
  }
  if (dom <= dim) {
    return new Date(year, month1To12 - 1, dom);
  }
  return policy === 'clamp' ? new Date(year, month1To12 - 1, dim) : null;
}

function resolveNthWeekdayInMonth(
  year: number,
  month1To12: number,
  weekOfMonth: number,
  weekdayIso: number,
): Date | null {
  const dim = daysInMonth(year, month1To12);
  if (weekOfMonth === -1) {
    for (let day = dim; day >= 1; day -= 1) {
      const d = new Date(year, month1To12 - 1, day);
      if (isoWeekday(d) === weekdayIso) {
        return d;
      }
    }
    return null;
  }
  let count = 0;
  for (let day = 1; day <= dim; day += 1) {
    const d = new Date(year, month1To12 - 1, day);
    if (isoWeekday(d) === weekdayIso) {
      count += 1;
      if (count === weekOfMonth) {
        return d;
      }
    }
  }
  return null;
}

export function generateOccurrenceDates(
  spec: NormalizedRuleSpec,
  horizon: Date,
  maxItems: number,
): Array<{index: number; date: Date; ymd: string}> {
  const horizonStr = formatYmd(horizon);
  const effectiveHorizonStr =
    spec.endCondition === 'on_date' && spec.endDateStr && spec.endDateStr < horizonStr
      ? spec.endDateStr
      : horizonStr;

  if (effectiveHorizonStr < spec.startDateStr || maxItems <= 0) {
    return [];
  }

  const maxByRule =
    spec.endCondition === 'after_count'
      ? Math.max(1, spec.maxOccurrences ?? 1)
      : Number.MAX_SAFE_INTEGER;
  const hardCap = Math.min(maxItems, maxByRule);

  const results: Array<{index: number; date: Date; ymd: string}> = [];
  let seqIndex = 0;

  if (spec.frequency === 'daily') {
    let current = spec.startDate;
    const step = Math.max(1, spec.interval);
    while (formatYmd(current) <= effectiveHorizonStr && results.length < hardCap) {
      seqIndex += 1;
      results.push({index: seqIndex, date: current, ymd: formatYmd(current)});
      current = addDays(current, step);
    }
  } else if (spec.frequency === 'weekly') {
    const startWd = isoWeekday(spec.startDate) - 1;
    const weekMondayStart = addDays(spec.startDate, -startWd);
    const stepWeeks = Math.max(1, spec.interval);
    let weekIdx = 0;

    while (weekIdx <= 200000) {
      const cycleMonday = addDays(weekMondayStart, weekIdx * stepWeeks * 7);
      if (formatYmd(cycleMonday) > effectiveHorizonStr || results.length >= hardCap) {
        break;
      }
      for (const isoDay of spec.daysOfWeek) {
        const candidate = addDays(cycleMonday, isoDay - 1);
        const ymd = formatYmd(candidate);
        if (ymd < spec.startDateStr) continue;
        if (ymd > effectiveHorizonStr) break;
        seqIndex += 1;
        results.push({index: seqIndex, date: candidate, ymd});
        if (results.length >= hardCap) break;
      }
      weekIdx += 1;
    }
  } else if (spec.frequency === 'monthly') {
    const startY = spec.startDate.getFullYear();
    const startM = spec.startDate.getMonth() + 1;
    const stepMonths = Math.max(1, spec.interval);
    let stepIdx = 0;

    while (stepIdx <= 50000) {
      const [year, month] = addMonths(startY, startM, stepIdx * stepMonths);
      const firstOfMonth = formatYmd(new Date(year, month - 1, 1));
      if (firstOfMonth > effectiveHorizonStr || results.length >= hardCap) {
        break;
      }
      const candidate =
        spec.weekOfMonth !== null && spec.weekdayOfMonth !== null
          ? resolveNthWeekdayInMonth(year, month, spec.weekOfMonth, spec.weekdayOfMonth)
          : resolveMonthDay(
              year,
              month,
              spec.dayOfMonth ?? spec.startDate.getDate(),
              spec.monthlyPolicy,
            );
      if (candidate) {
        const ymd = formatYmd(candidate);
        if (ymd >= spec.startDateStr && ymd <= effectiveHorizonStr) {
          seqIndex += 1;
          results.push({index: seqIndex, date: candidate, ymd});
        }
      }
      stepIdx += 1;
    }
  } else {
    const startY = spec.startDate.getFullYear();
    const targetMonth = spec.monthOfYear ?? spec.startDate.getMonth() + 1;
    const stepYears = Math.max(1, spec.interval);
    const horizonYear = parseYmd(effectiveHorizonStr)?.getFullYear() ?? horizon.getFullYear();
    let stepIdx = 0;

    while (stepIdx <= 2000) {
      const year = startY + stepIdx * stepYears;
      if (year > horizonYear + 1 || results.length >= hardCap) {
        break;
      }
      const candidate =
        spec.weekOfMonth !== null && spec.weekdayOfMonth !== null
          ? resolveNthWeekdayInMonth(year, targetMonth, spec.weekOfMonth, spec.weekdayOfMonth)
          : resolveMonthDay(
              year,
              targetMonth,
              spec.dayOfMonth ?? spec.startDate.getDate(),
              spec.monthlyPolicy,
            );
      if (candidate) {
        const ymd = formatYmd(candidate);
        if (ymd >= spec.startDateStr && ymd <= effectiveHorizonStr) {
          seqIndex += 1;
          results.push({index: seqIndex, date: candidate, ymd});
        }
      }
      stepIdx += 1;
    }
  }

  return results;
}

export function buildPolicyNote(spec: NormalizedRuleSpec): string | null {
  if (spec.frequency === 'monthly' && spec.dayOfMonth !== null) {
    if (spec.dayOfMonth >= 29 && spec.dayOfMonth <= 31) {
      return spec.monthlyPolicy === 'clamp'
        ? `Months shorter than ${spec.dayOfMonth} days will clamp to the last day of that month.`
        : `Months shorter than ${spec.dayOfMonth} days will be skipped.`;
    }
  }
  if (spec.frequency === 'yearly' && spec.monthOfYear === 2 && spec.dayOfMonth === 29) {
    return spec.monthlyPolicy === 'clamp'
      ? 'In non-leap years, February 29 clamps to February 28.'
      : 'Non-leap years without February 29 will be skipped.';
  }
  return null;
}

function joinWithAnd(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function formatRuleSummary(spec: NormalizedRuleSpec): string {
  let base = '';
  if (spec.frequency === 'daily') {
    base = spec.interval === 1 ? 'Every day' : `Every ${spec.interval} days`;
  } else if (spec.frequency === 'weekly') {
    const days = Array.from(new Set(spec.daysOfWeek)).sort((a, b) => a - b);
    const key = days.join(',');
    if (spec.interval === 1 && key === '1,2,3,4,5') {
      base = 'Every weekday';
    } else if (spec.interval === 1 && key === '6,7') {
      base = 'Every weekend';
    } else if (spec.interval === 1 && key === '1,2,3,4,5,6,7') {
      base = 'Every day';
    } else {
      const names = days.map((d) => WEEKDAY_NAMES[d - 1] ?? 'Monday');
      const prefix = spec.interval === 1 ? 'Every week' : `Every ${spec.interval} weeks`;
      if (names.length === 0) {
        base = prefix;
      } else if (spec.interval === 1) {
        base = `Every ${joinWithAnd(names)}`;
      } else {
        base = `${prefix} on ${joinWithAnd(names)}`;
      }
    }
  } else if (spec.frequency === 'monthly') {
    const prefix = spec.interval === 1 ? 'Every month' : `Every ${spec.interval} months`;
    if (spec.weekOfMonth !== null && spec.weekdayOfMonth !== null) {
      base = `${prefix} on the ${ordinal(spec.weekOfMonth)} ${WEEKDAY_NAMES[spec.weekdayOfMonth - 1]}`;
    } else if (spec.dayOfMonth !== null) {
      base =
        spec.dayOfMonth === -1
          ? `${prefix} on the last day`
          : `${prefix} on the ${ordinal(spec.dayOfMonth)}`;
    } else {
      base = prefix;
    }
  } else {
    const prefix = spec.interval === 1 ? 'Every year' : `Every ${spec.interval} years`;
    const month = spec.monthOfYear ?? spec.startDate.getMonth() + 1;
    const mName = MONTH_NAMES[month - 1] ?? 'January';
    if (spec.weekOfMonth !== null && spec.weekdayOfMonth !== null) {
      base = `${prefix} on the ${ordinal(spec.weekOfMonth)} ${WEEKDAY_NAMES[spec.weekdayOfMonth - 1]} of ${mName}`;
    } else {
      const dom = spec.dayOfMonth ?? spec.startDate.getDate();
      base = dom === -1 ? `${prefix} on the last day of ${mName}` : `${prefix} on ${mName} ${dom}`;
    }
  }

  if (spec.endCondition === 'on_date' && spec.endDate) {
    const m = MONTH_SHORT[spec.endDate.getMonth()];
    return `${base} until ${m} ${spec.endDate.getDate()}, ${spec.endDate.getFullYear()}`;
  }
  if (spec.endCondition === 'after_count' && spec.maxOccurrences !== null) {
    return `${base} (${spec.maxOccurrences} ${spec.maxOccurrences === 1 ? 'time' : 'times'})`;
  }
  return base;
}

export function previewRecurrenceInWeb(req: RecurrencePreviewRequest): RecurrencePreviewResponse {
  const validated = validateAndNormalizeSpec({
    frequency: req.frequency,
    interval: req.interval,
    startDate: req.startDate,
    endDate: req.endDate,
    maxOccurrences: req.maxOccurrences,
    daysOfWeek: req.daysOfWeek,
    dayOfMonth: req.dayOfMonth,
    monthOfYear: req.monthOfYear,
    weekOfMonth: req.weekOfMonth,
    weekdayOfMonth: req.weekdayOfMonth,
    monthlyPolicy: req.monthlyPolicy,
    endCondition: req.endCondition,
  });

  if (!validated.ok) {
    return {
      valid: false,
      summary: '',
      policyNote: null,
      dates: [],
      validationError: validated.error,
    };
  }

  const count = Math.min(Math.max(req.count ?? 8, 1), 50);
  const horizon = addDays(validated.spec.startDate, 365 * 10);
  const dates = generateOccurrenceDates(validated.spec, horizon, count).map((item) => item.ymd);

  return {
    valid: true,
    summary: formatRuleSummary(validated.spec),
    policyNote: buildPolicyNote(validated.spec),
    dates,
    validationError: null,
  };
}
