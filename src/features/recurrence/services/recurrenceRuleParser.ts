import type {
  EndCondition,
  ParsedRecurrence,
  RecurrenceFrequency,
} from '@/features/recurrence/types/recurrence';
import {
  addDays,
  formatRuleSummary,
  formatYmd,
  generateOccurrenceDates,
  parseYmd,
  validateAndNormalizeSpec,
} from '@/features/recurrence/services/recurrenceDateCalculator';

export interface TextRange {
  start: number;
  end: number;
}

export interface RecurrenceParseResult {
  recurrence: ParsedRecurrence;
  consumedRanges: TextRange[];
}

interface WordToken {
  start: number;
  end: number;
  raw: string;
  lower: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAY_MAP: Record<string, number> = {
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
  sunday: 7,
  sun: 7,
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  a: 1,
  an: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
};

function monthFromWord(word: string): number | null {
  return MONTH_MAP[word.toLowerCase()] ?? null;
}

function weekdayFromWord(word: string): number | null {
  const clean = word.toLowerCase().replace(/s$/, '');
  return WEEKDAY_MAP[clean] ?? null;
}

function ordinalWordOrToken(word: string): number | null {
  const lower = word.toLowerCase();
  if (lower === 'first' || lower === '1st') return 1;
  if (lower === 'second' || lower === '2nd') return 2;
  if (lower === 'third' || lower === '3rd') return 3;
  if (lower === 'fourth' || lower === '4th') return 4;
  if (lower === 'last' || lower === 'final') return -1;
  const m = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(lower);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 31 ? n : null;
}

function numberWordOrInt(word: string): number | null {
  if (/^\d+$/.test(word)) {
    const n = Number(word);
    return n > 0 ? n : null;
  }
  return NUMBER_WORDS[word.toLowerCase()] ?? null;
}

function tokenizeWords(text: string): WordToken[] {
  const tokens: WordToken[] = [];
  const regex = /[A-Za-z0-9-]+/g;
  for (const match of text.matchAll(regex)) {
    if (match.index === undefined) continue;
    const raw = match[0];
    const trimmed = raw.replace(/^-+|-+$/g, '');
    if (!trimmed) continue;
    const lead = raw.length - raw.replace(/^-+/, '').length;
    const start = match.index + lead;
    const end = start + trimmed.length;
    tokens.push({start, end, raw: trimmed, lower: trimmed.toLowerCase()});
  }
  return tokens;
}

function parseEndDateAfter(
  tokens: WordToken[],
  idx: number,
  referenceDate: Date,
): {date: Date; nextIdx: number} | null {
  if (idx >= tokens.length) return null;
  const t = tokens[idx];
  const iso = parseYmd(t.raw);
  if (iso) {
    return {date: iso, nextIdx: idx + 1};
  }
  const month = monthFromWord(t.lower);
  if (month !== null && idx + 1 < tokens.length) {
    const dayClean = tokens[idx + 1].lower.replace(/(?:st|nd|rd|th)$/, '');
    if (/^\d{1,2}$/.test(dayClean)) {
      const day = Number(dayClean);
      let nextIdx = idx + 2;
      let explicitYear: number | null = null;
      if (nextIdx < tokens.length && /^\d{4}$/.test(tokens[nextIdx].raw)) {
        const yr = Number(tokens[nextIdx].raw);
        if (yr >= 2000 && yr <= 2100) {
          explicitYear = yr;
          nextIdx += 1;
        }
      }
      const refStr = formatYmd(referenceDate);
      const year =
        explicitYear ??
        (() => {
          const curY = referenceDate.getFullYear();
          const cand = new Date(curY, month - 1, day);
          if (
            cand.getMonth() === month - 1 &&
            cand.getDate() === day &&
            formatYmd(cand) >= refStr
          ) {
            return curY;
          }
          return curY + 1;
        })();
      const resolved = new Date(year, month - 1, day);
      if (
        resolved.getFullYear() === year &&
        resolved.getMonth() === month - 1 &&
        resolved.getDate() === day
      ) {
        return {date: resolved, nextIdx};
      }
    }
  }
  return null;
}

function parseEndModifier(
  tokens: WordToken[],
  startIdx: number,
  referenceDate: Date,
): {
  endDate: Date | null;
  maxOccurrences: number | null;
  span: TextRange | null;
} {
  if (startIdx >= tokens.length) {
    return {endDate: null, maxOccurrences: null, span: null};
  }

  if (
    (tokens[startIdx].lower === 'until' || tokens[startIdx].lower === 'till') &&
    startIdx + 1 < tokens.length
  ) {
    const parsed = parseEndDateAfter(tokens, startIdx + 1, referenceDate);
    if (parsed) {
      return {
        endDate: parsed.date,
        maxOccurrences: null,
        span: {start: tokens[startIdx].start, end: tokens[parsed.nextIdx - 1].end},
      };
    }
  }

  if (tokens[startIdx].lower === 'for' && startIdx + 2 < tokens.length) {
    const n = numberWordOrInt(tokens[startIdx + 1].lower);
    const unit = tokens[startIdx + 2].lower;
    if (
      n !== null &&
      (unit === 'occurrence' || unit === 'occurrences' || unit === 'time' || unit === 'times')
    ) {
      return {
        endDate: null,
        maxOccurrences: n,
        span: {start: tokens[startIdx].start, end: tokens[startIdx + 2].end},
      };
    }
  }

  if (startIdx + 1 < tokens.length) {
    const n = numberWordOrInt(tokens[startIdx].lower);
    const unit = tokens[startIdx + 1].lower;
    if (
      n !== null &&
      (unit === 'occurrence' || unit === 'occurrences' || unit === 'time' || unit === 'times')
    ) {
      return {
        endDate: null,
        maxOccurrences: n,
        span: {start: tokens[startIdx].start, end: tokens[startIdx + 1].end},
      };
    }
  }

  return {endDate: null, maxOccurrences: null, span: null};
}

interface MatchedRecurrence {
  frequency: RecurrenceFrequency;
  interval: number;
  daysOfWeek: number[];
  dayOfMonth: number | null;
  monthOfYear: number | null;
  weekOfMonth: number | null;
  weekdayOfMonth: number | null;
  startTok: number;
  endTok: number;
  confidence: number;
}

export function parseRecurrencePhraseInWeb(
  text: string,
  referenceDate: Date,
  explicitStartDate: Date | null = null,
): RecurrenceParseResult | null {
  const tokens = tokenizeWords(text);
  if (tokens.length === 0) return null;

  let matched: MatchedRecurrence | null = null;

  // Pass 1: Explicit multi-word patterns
  for (let i = 0; i < tokens.length; i += 1) {
    const w = tokens[i].lower;

    if (w === 'on' && i + 4 < tokens.length && tokens[i + 1].lower === 'the') {
      const ord = ordinalWordOrToken(tokens[i + 2].lower);
      if (ord !== null) {
        if (
          tokens[i + 3].lower === 'day' &&
          i + 6 < tokens.length &&
          tokens[i + 4].lower === 'of' &&
          (tokens[i + 5].lower === 'every' || tokens[i + 5].lower === 'each') &&
          tokens[i + 6].lower === 'month'
        ) {
          matched = {
            frequency: 'monthly',
            interval: 1,
            daysOfWeek: [],
            dayOfMonth: ord,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 7,
            confidence: 0.96,
          };
          break;
        }
        const wd = weekdayFromWord(tokens[i + 3].lower);
        if (
          wd !== null &&
          ((ord >= 1 && ord <= 4) || ord === -1) &&
          i + 6 < tokens.length &&
          tokens[i + 4].lower === 'of' &&
          (tokens[i + 5].lower === 'every' ||
            tokens[i + 5].lower === 'each' ||
            tokens[i + 5].lower === 'the') &&
          tokens[i + 6].lower === 'month'
        ) {
          matched = {
            frequency: 'monthly',
            interval: 1,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: ord,
            weekdayOfMonth: wd,
            startTok: i,
            endTok: i + 7,
            confidence: 0.96,
          };
          break;
        }
        if (
          i + 5 < tokens.length &&
          tokens[i + 3].lower === 'of' &&
          (tokens[i + 4].lower === 'every' || tokens[i + 4].lower === 'each') &&
          tokens[i + 5].lower === 'month'
        ) {
          matched = {
            frequency: 'monthly',
            interval: 1,
            daysOfWeek: [],
            dayOfMonth: ord,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 6,
            confidence: 0.95,
          };
          break;
        }
      }
    }

    if (w === 'every' || w === 'each') {
      if (i + 1 >= tokens.length) continue;
      const w1 = tokens[i + 1].lower;

      if (w1 === 'other' && i + 2 < tokens.length) {
        const w2 = tokens[i + 2].lower;
        if (w2 === 'day') {
          matched = {
            frequency: 'daily',
            interval: 2,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.94,
          };
          break;
        }
        if (w2 === 'week') {
          matched = {
            frequency: 'weekly',
            interval: 2,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.94,
          };
          break;
        }
        if (w2 === 'month') {
          matched = {
            frequency: 'monthly',
            interval: 2,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.94,
          };
          break;
        }
        if (w2 === 'year') {
          matched = {
            frequency: 'yearly',
            interval: 2,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.94,
          };
          break;
        }
        const wd = weekdayFromWord(w2);
        if (wd !== null) {
          matched = {
            frequency: 'weekly',
            interval: 2,
            daysOfWeek: [wd],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.93,
          };
          break;
        }
      }

      if (w1 === 'weekday' || w1 === 'weekdays') {
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: [1, 2, 3, 4, 5],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 2,
          confidence: 0.97,
        };
        break;
      }

      if (w1 === 'weekend' || w1 === 'weekends') {
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: [6, 7],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 2,
          confidence: 0.96,
        };
        break;
      }

      const ord1 = ordinalWordOrToken(w1);
      if (
        ord1 !== null &&
        i + 4 < tokens.length &&
        tokens[i + 2].lower === 'of' &&
        (tokens[i + 3].lower === 'the' || tokens[i + 3].lower === 'every') &&
        tokens[i + 4].lower === 'month'
      ) {
        matched = {
          frequency: 'monthly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: ord1,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 5,
          confidence: 0.95,
        };
        break;
      }

      const interval = numberWordOrInt(w1);
      if (interval !== null && i + 2 < tokens.length) {
        const unit = tokens[i + 2].lower;
        if (unit === 'day' || unit === 'days') {
          matched = {
            frequency: 'daily',
            interval,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.96,
          };
          break;
        }
        if (unit === 'week' || unit === 'weeks') {
          let endTok = i + 3;
          const days: number[] = [];
          if (endTok < tokens.length && tokens[endTok].lower === 'on') {
            let j = endTok + 1;
            while (j < tokens.length) {
              if (tokens[j].lower === 'and') {
                j += 1;
                continue;
              }
              const wd = weekdayFromWord(tokens[j].lower);
              if (wd !== null) {
                days.push(wd);
                j += 1;
                endTok = j;
              } else {
                break;
              }
            }
          }
          matched = {
            frequency: 'weekly',
            interval,
            daysOfWeek: days,
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok,
            confidence: 0.96,
          };
          break;
        }
        if (unit === 'month' || unit === 'months') {
          matched = {
            frequency: 'monthly',
            interval,
            daysOfWeek: [],
            dayOfMonth: null,
            monthOfYear: null,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok: i + 3,
            confidence: 0.96,
          };
          break;
        }
        if (unit === 'year' || unit === 'years') {
          let endTok = i + 3;
          let dom: number | null = null;
          let moy: number | null = null;
          if (endTok + 2 < tokens.length && tokens[endTok].lower === 'on') {
            const m = monthFromWord(tokens[endTok + 1].lower);
            const dClean = tokens[endTok + 2].lower.replace(/(?:st|nd|rd|th)$/, '');
            if (m !== null && /^\d{1,2}$/.test(dClean)) {
              const d = Number(dClean);
              if (d >= 1 && d <= 31) {
                moy = m;
                dom = d;
                endTok += 3;
              }
            }
          }
          matched = {
            frequency: 'yearly',
            interval,
            daysOfWeek: [],
            dayOfMonth: dom,
            monthOfYear: moy,
            weekOfMonth: null,
            weekdayOfMonth: null,
            startTok: i,
            endTok,
            confidence: 0.96,
          };
          break;
        }
      }

      if (w1 === 'day') {
        matched = {
          frequency: 'daily',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 2,
          confidence: 0.97,
        };
        break;
      }

      if (w1 === 'week') {
        let endTok = i + 2;
        const days: number[] = [];
        if (endTok < tokens.length && tokens[endTok].lower === 'on') {
          let j = endTok + 1;
          while (j < tokens.length) {
            if (tokens[j].lower === 'and') {
              j += 1;
              continue;
            }
            const wd = weekdayFromWord(tokens[j].lower);
            if (wd !== null) {
              days.push(wd);
              j += 1;
              endTok = j;
            } else {
              break;
            }
          }
        }
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: days,
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok,
          confidence: 0.96,
        };
        break;
      }

      if (w1 === 'month') {
        let endTok = i + 2;
        let dom: number | null = null;
        let wom: number | null = null;
        let wdom: number | null = null;
        if (
          endTok + 2 < tokens.length &&
          tokens[endTok].lower === 'on' &&
          tokens[endTok + 1].lower === 'the'
        ) {
          const ord = ordinalWordOrToken(tokens[endTok + 2].lower);
          if (ord !== null) {
            if (endTok + 3 < tokens.length) {
              const wd = weekdayFromWord(tokens[endTok + 3].lower);
              if (wd !== null && ((ord >= 1 && ord <= 4) || ord === -1)) {
                wom = ord;
                wdom = wd;
                endTok += 4;
              } else if (tokens[endTok + 3].lower === 'day') {
                dom = ord;
                endTok += 4;
              } else {
                dom = ord;
                endTok += 3;
              }
            } else {
              dom = ord;
              endTok += 3;
            }
          }
        }
        matched = {
          frequency: 'monthly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: dom,
          monthOfYear: null,
          weekOfMonth: wom,
          weekdayOfMonth: wdom,
          startTok: i,
          endTok,
          confidence: 0.96,
        };
        break;
      }

      if (w1 === 'year') {
        let endTok = i + 2;
        let dom: number | null = null;
        let moy: number | null = null;
        if (endTok + 2 < tokens.length && tokens[endTok].lower === 'on') {
          const m = monthFromWord(tokens[endTok + 1].lower);
          const dClean = tokens[endTok + 2].lower.replace(/(?:st|nd|rd|th)$/, '');
          if (m !== null && /^\d{1,2}$/.test(dClean)) {
            const d = Number(dClean);
            if (d >= 1 && d <= 31) {
              moy = m;
              dom = d;
              endTok += 3;
            }
          }
        }
        matched = {
          frequency: 'yearly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: dom,
          monthOfYear: moy,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok,
          confidence: 0.96,
        };
        break;
      }

      const firstWd = weekdayFromWord(w1);
      if (firstWd !== null) {
        const days = [firstWd];
        let endTok = i + 2;
        let j = i + 2;
        while (j < tokens.length) {
          if (tokens[j].lower === 'and') {
            j += 1;
            continue;
          }
          const wd = weekdayFromWord(tokens[j].lower);
          if (wd !== null) {
            days.push(wd);
            j += 1;
            endTok = j;
          } else {
            break;
          }
        }
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: days,
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok,
          confidence: 0.96,
        };
        break;
      }
    }
  }

  // Pass 2: Standalone frequency keywords right-to-left
  if (!matched) {
    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const w = tokens[i].lower;
      if (w === 'daily') {
        matched = {
          frequency: 'daily',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.92,
        };
        break;
      }
      if (w === 'weekly') {
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.91,
        };
        break;
      }
      if (w === 'weekdays') {
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: [1, 2, 3, 4, 5],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.9,
        };
        break;
      }
      if (w === 'weekends') {
        matched = {
          frequency: 'weekly',
          interval: 1,
          daysOfWeek: [6, 7],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.9,
        };
        break;
      }
      if (w === 'monthly') {
        matched = {
          frequency: 'monthly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.91,
        };
        break;
      }
      if (w === 'yearly' || w === 'annually') {
        matched = {
          frequency: 'yearly',
          interval: 1,
          daysOfWeek: [],
          dayOfMonth: null,
          monthOfYear: null,
          weekOfMonth: null,
          weekdayOfMonth: null,
          startTok: i,
          endTok: i + 1,
          confidence: 0.91,
        };
        break;
      }
    }
  }

  if (!matched) return null;

  const consumedRanges: TextRange[] = [
    {start: tokens[matched.startTok].start, end: tokens[matched.endTok - 1].end},
  ];

  const endMod = parseEndModifier(tokens, matched.endTok, referenceDate);
  if (endMod.span) {
    consumedRanges.push(endMod.span);
  }

  const endCondition: EndCondition = endMod.endDate
    ? 'on_date'
    : endMod.maxOccurrences !== null
      ? 'after_count'
      : 'never';

  const baseStart = explicitStartDate ?? referenceDate;
  const endDateStr = endMod.endDate ? formatYmd(endMod.endDate) : null;

  const tempSpecRes = validateAndNormalizeSpec({
    frequency: matched.frequency,
    interval: matched.interval,
    startDate: formatYmd(baseStart),
    endDate: endDateStr,
    maxOccurrences: endMod.maxOccurrences,
    daysOfWeek: matched.daysOfWeek,
    dayOfMonth: matched.dayOfMonth,
    monthOfYear: matched.monthOfYear,
    weekOfMonth: matched.weekOfMonth,
    weekdayOfMonth: matched.weekdayOfMonth,
    monthlyPolicy: 'clamp',
    endCondition,
  });
  if (!tempSpecRes.ok) return null;

  const alignedStart = explicitStartDate
    ? baseStart
    : (generateOccurrenceDates(tempSpecRes.spec, addDays(baseStart, 735), 1)[0]?.date ?? baseStart);

  const finalSpecRes = validateAndNormalizeSpec({
    frequency: matched.frequency,
    interval: matched.interval,
    startDate: formatYmd(alignedStart),
    endDate: endDateStr,
    maxOccurrences: endMod.maxOccurrences,
    daysOfWeek: matched.daysOfWeek,
    dayOfMonth: matched.dayOfMonth,
    monthOfYear: matched.monthOfYear,
    weekOfMonth: matched.weekOfMonth,
    weekdayOfMonth: matched.weekdayOfMonth,
    monthlyPolicy: 'clamp',
    endCondition,
  });
  if (!finalSpecRes.ok) return null;

  const finalSpec = finalSpecRes.spec;

  return {
    recurrence: {
      frequency: finalSpec.frequency,
      interval: finalSpec.interval,
      startDate: finalSpec.startDateStr,
      endDate: finalSpec.endDateStr,
      maxOccurrences: finalSpec.maxOccurrences,
      daysOfWeek: finalSpec.daysOfWeek,
      dayOfMonth: finalSpec.dayOfMonth,
      monthOfYear: finalSpec.monthOfYear,
      weekOfMonth: finalSpec.weekOfMonth,
      weekdayOfMonth: finalSpec.weekdayOfMonth,
      monthlyPolicy: finalSpec.monthlyPolicy,
      endCondition: finalSpec.endCondition,
      summary: formatRuleSummary(finalSpec),
      confidence: matched.confidence,
    },
    consumedRanges,
  };
}
