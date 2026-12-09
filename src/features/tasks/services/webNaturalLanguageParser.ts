import type {Label} from '@/features/labels/types/label';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import type {
  ApplyNaturalLanguageUpdateInput,
  DateOrder,
  LabelCandidate,
  NaturalLanguageUpdateChange,
  NaturalLanguageUpdatePreview,
  ParseContextInput,
  ParsedConfidence,
  ParsedReminder,
  ParsedTask,
  ProjectCandidate,
  SectionCandidate,
} from '@/features/tasks/types/parsedTask';
import {parseRecurrencePhraseInWeb} from '@/features/recurrence/services/recurrenceRuleParser';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {readLabels, readProjects, readSections} from '@/services/webStorageCore';

interface TextRange {
  start: number;
  end: number;
}

interface SpanMatch<T> {
  value: T;
  range: TextRange;
  confidence: number;
}

function rangesOverlap(a: TextRange, b: TextRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function isBlocked(range: TextRange, blocked: TextRange[]): boolean {
  return blocked.some((r) => rangesOverlap(r, range));
}

function maskBlockedRanges(text: string, blocked: TextRange[]): string {
  if (blocked.length === 0) return text;
  const chars = text.split('');
  for (const r of blocked) {
    const start = Math.max(0, r.start);
    const end = Math.min(text.length, r.end);
    for (let i = start; i < end; i += 1) {
      chars[i] = '\u0007';
    }
  }
  return chars.join('');
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

function isWordBoundary(text: string, start: number, end: number): boolean {
  const before = start > 0 ? text[start - 1] : undefined;
  const after = end < text.length ? text[end] : undefined;
  return !isWordChar(before) && !isWordChar(after);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

function makeValidDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

function parseYmd(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) {
    return null;
  }
  return makeValidDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function addMonthsClamped(date: Date, months: number): Date {
  const targetMonthIndex = date.getMonth() + months;
  const year = date.getFullYear() + Math.floor(targetMonthIndex / 12);
  const month = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(year, month + 1, 0).getDate();
  const clampedDay = Math.min(date.getDate(), lastDayOfTargetMonth);
  return new Date(year, month, clampedDay);
}

function toYmd(date: Date): string {
  return formatYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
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

// Mon=0 .. Sun=6 (matches Rust chrono num_days_from_monday)
const WEEKDAY_MAP: Record<string, {numFromMon: number; label: string}> = {
  monday: {numFromMon: 0, label: 'Monday'},
  mon: {numFromMon: 0, label: 'Monday'},
  tuesday: {numFromMon: 1, label: 'Tuesday'},
  tue: {numFromMon: 1, label: 'Tuesday'},
  tues: {numFromMon: 1, label: 'Tuesday'},
  wednesday: {numFromMon: 2, label: 'Wednesday'},
  wed: {numFromMon: 2, label: 'Wednesday'},
  thursday: {numFromMon: 3, label: 'Thursday'},
  thu: {numFromMon: 3, label: 'Thursday'},
  thur: {numFromMon: 3, label: 'Thursday'},
  thurs: {numFromMon: 3, label: 'Thursday'},
  friday: {numFromMon: 4, label: 'Friday'},
  fri: {numFromMon: 4, label: 'Friday'},
  saturday: {numFromMon: 5, label: 'Saturday'},
  sat: {numFromMon: 5, label: 'Saturday'},
  sunday: {numFromMon: 6, label: 'Sunday'},
  sun: {numFromMon: 6, label: 'Sunday'},
};

function mondayIndex(date: Date): number {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

function resolveCalendarDate(
  refDate: Date,
  month: number,
  day: number,
  explicitYear: number | null,
): {ymd: string | null; error?: string} {
  if (explicitYear !== null) {
    const valid = makeValidDate(explicitYear, month, day);
    if (!valid) {
      return {
        ymd: null,
        error: `Invalid calendar date: ${formatYmd(explicitYear, month, day)}.`,
      };
    }
    return {ymd: toYmd(valid)};
  }

  const currentYear = refDate.getFullYear();
  const candidate = makeValidDate(currentYear, month, day);
  if (candidate) {
    if (toYmd(candidate) >= toYmd(refDate)) {
      return {ymd: toYmd(candidate)};
    }
    const nextYear = makeValidDate(currentYear + 1, month, day);
    if (nextYear) {
      return {ymd: toYmd(nextYear)};
    }
  }

  if (month === 2 && day === 29) {
    for (let offset = 1; offset <= 8; offset += 1) {
      const leap = makeValidDate(currentYear + offset, 2, 29);
      if (leap) {
        return {ymd: toYmd(leap)};
      }
    }
  }

  return {ymd: null, error: `Invalid calendar date: month ${month}, day ${day}.`};
}

function parseNumberWord(raw: string): number | null {
  const map: Record<string, number> = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
  };
  const lower = raw.trim().toLowerCase();
  if (lower in map) {
    return map[lower];
  }
  if (/^\d+$/.test(lower)) {
    return Number(lower);
  }
  return null;
}

function stripLeadingPrep(text: string, pos: number, preps: string[]): number {
  const prefix = text.slice(0, pos).toLowerCase();
  for (const prep of preps) {
    if (prefix.endsWith(prep)) {
      const candidateStart = pos - prep.length;
      if (candidateStart === 0 || !isWordChar(text[candidateStart - 1])) {
        return candidateStart;
      }
    }
  }
  return pos;
}

function parseExplicitDescription(text: string): {
  description: string | null;
  range: TextRange | null;
} {
  const lower = text.toLowerCase();
  for (const marker of ['description:', 'notes:', 'note:']) {
    const pos = lower.indexOf(marker);
    if (pos !== -1 && (pos === 0 || !isWordChar(lower[pos - 1]))) {
      const val = text.slice(pos + marker.length).trim();
      if (val) {
        return {description: val, range: {start: pos, end: text.length}};
      }
    }
  }
  return {description: null, range: null};
}

function parseExplicitSubtasks(
  text: string,
  blocked: TextRange[],
): {subtasks: string[]; range: TextRange | null} {
  const lower = text.toLowerCase();
  for (const marker of ['with subtasks:', 'subtasks:', 'with steps:', 'steps:']) {
    const pos = lower.indexOf(marker);
    if (pos !== -1) {
      const range = {start: pos, end: text.length};
      if (!isBlocked(range, blocked)) {
        const items = text
          .slice(pos + marker.length)
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (items.length > 0) {
          return {subtasks: items, range};
        }
      }
    }
  }
  return {subtasks: [], range: null};
}

function parseFavoritePhrase(text: string, blocked: TextRange[]): SpanMatch<boolean> | null {
  const lower = text.toLowerCase();
  const phrases = [
    'and mark this as favorite',
    'and mark as favorite',
    'and add to favorites',
    'mark this as favorite',
    'mark it as favorite',
    'mark as favorite',
    'add to favorites',
    'favorite this task',
    'favourite this task',
    'mark as favourite',
  ];
  for (const phrase of phrases) {
    const pos = lower.indexOf(phrase);
    if (pos !== -1) {
      const range = {start: pos, end: pos + phrase.length};
      if (isWordBoundary(lower, range.start, range.end) && !isBlocked(range, blocked)) {
        return {value: true, range, confidence: 0.97};
      }
    }
  }
  return null;
}

function parseLabels(
  text: string,
  labels: Label[],
  blocked: TextRange[],
): {
  labelIds: string[];
  removeLabelIds: string[];
  resolvedLabels: LabelCandidate[];
  confidence: number | null;
  warnings: string[];
  unresolvedExpressions: string[];
  consumedRanges: TextRange[];
} {
  const labelIds: string[] = [];
  const removeLabelIds: string[] = [];
  const resolvedLabels: LabelCandidate[] = [];
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];

  const pushLabel = (lbl: Label) => {
    if (!labelIds.includes(lbl.id)) {
      labelIds.push(lbl.id);
      resolvedLabels.push({id: lbl.id, name: lbl.name, color: lbl.color});
    }
  };

  const matchSingleLabel = (token: string): Label | null => {
    const clean = token.trim();
    if (!clean) return null;
    const exact = labels.find((l) => l.name.toLowerCase() === clean.toLowerCase());
    if (exact) return exact;
    const prefix = labels.filter((l) => l.name.toLowerCase().startsWith(clean.toLowerCase()));
    return prefix.length === 1 ? prefix[0] : null;
  };

  // 1. Remove label phrases
  const removeRegex =
    /\b(?:remove\s+(?:the\s+)?labels?|untag)\s+([A-Za-z0-9 _,-]+?)(?=(?:\s+(?:tomorrow|today|next|this|in|under|for|at|by|,|\.|$))|$)/gi;
  for (const match of text.matchAll(removeRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
    const rawList = match[1].replace(/\s+labels?$/i, '');
    for (const part of rawList.split(/,|\band\b/i)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const found = matchSingleLabel(trimmed);
      if (found && !removeLabelIds.includes(found.id)) {
        removeLabelIds.push(found.id);
      }
    }
    consumedRanges.push(range);
  }

  // 2. Add label phrases: "add the urgent label", "tag as Development", "with labels Study, Reading"
  const addRegex =
    /\b(?:tagged\s+as|tag\s+as|with\s+labels?|add\s+(?:the\s+)?labels?|labels?:)\s+([A-Za-z0-9 _,'-]+?)(?=(?:[.;\n]|,\s*(?:urgent\b|critical\b|(?:highest|high|low|normal|medium)\s+priority\b|p[1-4]\b|tomorrow\b|today\b|yesterday\b|next\s|this\s|coming\s|under\s|in\s|for\s|at\s|by\s|and\s+(?:mark|add)\b|deadline\b|with\s+subtasks?:|subtasks?:|description:|notes?:)|\s+(?:tomorrow\b|today\b|yesterday\b|next\s|this\s|coming\s|under\s|in\s+(?:\d|the\s)|for\s+\d|at\s+\d|by\s+|and\s+mark\b|(?:highest|high|low|normal|medium)\s+priority\b|p[1-4]\b|urgent\b|critical\b)|$))/gi;
  for (const match of text.matchAll(addRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
    const rawList = match[1].replace(/\s+labels?$/i, '');
    let matchedAny = false;
    for (const part of rawList.split(/,|\band\b/i)) {
      const trimmed = part.replace(/^["']|["']$/g, '').trim();
      if (!trimmed) continue;
      const found = matchSingleLabel(trimmed);
      if (found) {
        pushLabel(found);
        matchedAny = true;
      } else {
        warnings.push(`Unknown label "${trimmed}" was not auto-created.`);
        unresolvedExpressions.push(trimmed);
      }
    }
    if (matchedAny || rawList.trim()) {
      consumedRanges.push(range);
    }
  }

  // "add the <x> label(s)" or "add <x> label"
  const addSuffixRegex = /\badd\s+(?:the\s+)?([A-Za-z0-9 _,-]+?)\s+labels?\b/gi;
  for (const match of text.matchAll(addSuffixRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
    for (const part of match[1].split(/,|\band\b/i)) {
      const trimmed = part.replace(/^["']|["']$/g, '').trim();
      if (!trimmed) continue;
      const found = matchSingleLabel(trimmed);
      if (found) {
        pushLabel(found);
      } else {
        warnings.push(`Unknown label "${trimmed}" was not auto-created.`);
        unresolvedExpressions.push(trimmed);
      }
    }
    consumedRanges.push(range);
  }

  // 3. Hashtags (#tag)
  const hashRegex = /(?:^|\s)(#[A-Za-z0-9_-]+)/g;
  for (const match of text.matchAll(hashRegex)) {
    if (match.index === undefined) continue;
    const token = match[1];
    const hashPos = match.index + match[0].indexOf('#');
    const range = {start: hashPos, end: hashPos + token.length};
    if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
    const name = token.slice(1);
    const found = matchSingleLabel(name);
    if (found) {
      pushLabel(found);
    } else {
      warnings.push(`Unknown label "${name}" was not auto-created.`);
      unresolvedExpressions.push(token);
    }
    consumedRanges.push(range);
  }

  return {
    labelIds,
    removeLabelIds,
    resolvedLabels,
    confidence: labelIds.length > 0 ? 0.94 : null,
    warnings,
    unresolvedExpressions,
    consumedRanges,
  };
}

function trimProjectSectionTail(raw: string): string {
  const stopMarkers = [
    ',',
    '.',
    ';',
    '\n',
    ' today',
    ' tomorrow',
    ' yesterday',
    ' next ',
    ' this ',
    ' coming ',
    ' at ',
    ' by ',
    ' for ',
    ' with label',
    ' tag as',
    ' tagged as',
    ' add label',
    ' and add ',
    ' and mark ',
    ' high priority',
    ' urgent',
    ' critical',
    ' low priority',
    ' normal priority',
    ' medium priority',
    ' p1',
    ' p2',
    ' p3',
    ' p4',
  ];
  let cut = raw.length;
  const lower = raw.toLowerCase();
  for (const marker of stopMarkers) {
    const idx = lower.indexOf(marker);
    if (idx !== -1 && idx < cut) {
      cut = idx;
    }
  }
  return raw.slice(0, cut).trim();
}

function matchProjectsByPhrase(phrase: string, projects: Project[]): Project[] {
  const clean = phrase.trim();
  if (!clean) return [];
  const lower = clean.toLowerCase();
  const active = projects.filter((p) => !p.isArchived && p.deletedAt === null);
  const exact = active.filter((p) => p.name.toLowerCase() === lower);
  if (exact.length > 0) return exact;
  if (lower.length >= 2) {
    const prefix = active.filter((p) => p.name.toLowerCase().startsWith(lower));
    if (prefix.length > 0) return prefix;
    const contains = active.filter((p) => p.name.toLowerCase().includes(lower));
    if (contains.length > 0) return contains;
  }
  return [];
}

function matchSectionsByPhrase(
  phrase: string,
  sections: Section[],
  scopedProjectId: string | null,
): Section[] {
  const clean = phrase.trim();
  if (!clean) return [];
  const lower = clean.toLowerCase();
  const pool = scopedProjectId ? sections.filter((s) => s.projectId === scopedProjectId) : sections;
  const exact = pool.filter((s) => s.name.toLowerCase() === lower);
  if (exact.length > 0) return exact;
  if (lower.length >= 2) {
    const prefix = pool.filter((s) => s.name.toLowerCase().startsWith(lower));
    if (prefix.length > 0) return prefix;
    const contains = pool.filter((s) => s.name.toLowerCase().includes(lower));
    if (contains.length > 0) return contains;
  }
  return [];
}

function parseProjectAndSection(
  text: string,
  projects: Project[],
  sections: Section[],
  defaultProjectId: string | null | undefined,
  defaultSectionId: string | null | undefined,
  blocked: TextRange[],
): {
  projectId: SpanMatch<string> | null;
  resolvedProjectName: string | null;
  projectCandidates: ProjectCandidate[];
  sectionId: SpanMatch<string> | null;
  resolvedSectionName: string | null;
  sectionCandidates: SectionCandidate[];
  warnings: string[];
  unresolvedExpressions: string[];
  consumedRanges: TextRange[];
} {
  let projectId: SpanMatch<string> | null = null;
  let resolvedProjectName: string | null = null;
  let projectCandidates: ProjectCandidate[] = [];
  let sectionId: SpanMatch<string> | null = null;
  let resolvedSectionName: string | null = null;
  let sectionCandidates: SectionCandidate[] = [];
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];

  const activeProjects = projects.filter((p) => !p.isArchived && p.deletedAt === null);

  // Explicit "<name> project" or "under/in <name> project"
  const projectMasked = maskBlockedRanges(text, blocked);
  const explicitProjectRegex =
    /(?:^|\s)(?:(?:under|in|to|into|for)\s+)?([A-Za-z0-9 &_-]{1,60}?)\s+project\b/gi;
  for (const match of projectMasked.matchAll(explicitProjectRegex)) {
    if (match.index === undefined) continue;
    const full = match[0];
    const startOffset = full.startsWith(' ') ? 1 : 0;
    const range = {start: match.index + startOffset, end: match.index + full.length};
    if (isBlocked(range, blocked)) continue;

    // Trim leading non-project words inside group 1 if regex grabbed sentence prefix
    const rawPhrase = match[1].trim();
    let matches = matchProjectsByPhrase(rawPhrase, activeProjects);
    if (matches.length === 0) {
      // Try shorter suffix of words in rawPhrase if preceded by title words
      const words = rawPhrase.split(/\s+/);
      for (let i = 1; i < words.length; i += 1) {
        const sub = words.slice(i).join(' ');
        const subMatches = matchProjectsByPhrase(sub, activeProjects);
        if (subMatches.length > 0) {
          matches = subMatches;
          const subIdx = text.toLowerCase().indexOf(sub.toLowerCase(), range.start);
          if (subIdx !== -1) {
            const prepStart = stripLeadingPrep(text, subIdx, ['under ', 'in ', 'to ', 'into ']);
            range.start = prepStart;
          }
          break;
        }
      }
    }

    if (matches.length === 1) {
      projectId = {value: matches[0].id, range, confidence: 0.96};
      resolvedProjectName = matches[0].name;
      consumedRanges.push(range);
      break;
    } else if (matches.length > 1) {
      projectCandidates = matches.map((p) => ({id: p.id, name: p.name, color: p.color}));
      warnings.push(`Multiple projects matched "${rawPhrase}". Select the intended project.`);
      unresolvedExpressions.push(rawPhrase);
      consumedRanges.push(range);
      break;
    } else {
      warnings.push(`Unknown project "${rawPhrase}" was not auto-created.`);
      unresolvedExpressions.push(`${rawPhrase} project`);
      consumedRanges.push(range);
      break;
    }
  }

  // Fallback: "under <Project>" / "in <Project>" without trailing "project" word
  if (!projectId && projectCandidates.length === 0) {
    const prepRegex = /\b(?:under|in|into|move to)\s+([A-Za-z0-9 &_-]{2,60})/gi;
    for (const match of projectMasked.matchAll(prepRegex)) {
      if (match.index === undefined) continue;
      const phrase = trimProjectSectionTail(match[1]);
      if (!phrase) continue;
      const lowerPhrase = phrase.toLowerCase();
      if (
        lowerPhrase === 'inbox' ||
        lowerPhrase === 'the morning' ||
        lowerPhrase === 'the afternoon' ||
        lowerPhrase === 'the evening' ||
        lowerPhrase === 'morning' ||
        lowerPhrase === 'evening' ||
        lowerPhrase === 'night' ||
        lowerPhrase.endsWith(' section')
      ) {
        continue;
      }
      if (
        /^\d+\s+(?:day|days|week|weeks|month|months|hour|hours|minute|minutes|min|mins|hr|hrs)\b/i.test(
          lowerPhrase,
        )
      ) {
        continue;
      }

      const end = match.index + match[0].indexOf(match[1]) + phrase.length;
      const range = {start: match.index, end};
      if (isBlocked(range, [...blocked, ...consumedRanges])) continue;

      const matches = matchProjectsByPhrase(phrase, activeProjects);
      if (matches.length === 1) {
        projectId = {value: matches[0].id, range, confidence: 0.91};
        resolvedProjectName = matches[0].name;
        consumedRanges.push(range);
        break;
      } else if (matches.length > 1) {
        projectCandidates = matches.map((p) => ({id: p.id, name: p.name, color: p.color}));
        warnings.push(`Multiple projects matched "${phrase}". Select the intended project.`);
        unresolvedExpressions.push(phrase);
        consumedRanges.push(range);
        break;
      } else if (match[0].toLowerCase().startsWith('under ')) {
        warnings.push(`Unknown project "${phrase}" was not auto-created.`);
        unresolvedExpressions.push(phrase);
        consumedRanges.push(range);
        break;
      }
    }
  }

  const effectiveProjectId = projectId?.value ?? defaultProjectId ?? null;
  const sectionMasked = maskBlockedRanges(text, [...blocked, ...consumedRanges]);

  // Explicit section matching: "<name> section" or "in section <name>"
  const secSuffixRegex =
    /(?:^|\s)(?:(?:under|in|to|into)\s+)?([A-Za-z0-9 &_-]{1,50}?)\s+section\b/gi;
  for (const match of sectionMasked.matchAll(secSuffixRegex)) {
    if (match.index === undefined) continue;
    const full = match[0];
    const startOffset = full.startsWith(' ') ? 1 : 0;
    const range = {start: match.index + startOffset, end: match.index + full.length};
    if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
    const rawPhrase = match[1].trim();
    let matches = matchSectionsByPhrase(rawPhrase, sections, effectiveProjectId);
    if (matches.length === 0) {
      const words = rawPhrase.split(/\s+/);
      for (let i = 1; i < words.length; i += 1) {
        const sub = words.slice(i).join(' ');
        const subMatches = matchSectionsByPhrase(sub, sections, effectiveProjectId);
        if (subMatches.length > 0) {
          matches = subMatches;
          const subIdx = text.toLowerCase().indexOf(sub.toLowerCase(), range.start);
          if (subIdx !== -1) {
            range.start = stripLeadingPrep(text, subIdx, ['under ', 'in ', 'to ', 'into ']);
          }
          break;
        }
      }
    }

    if (matches.length === 1) {
      const sec = matches[0];
      if (effectiveProjectId && sec.projectId !== effectiveProjectId) {
        warnings.push(`Section "${sec.name}" does not belong to the selected project.`);
      } else {
        sectionId = {value: sec.id, range, confidence: 0.94};
        resolvedSectionName = sec.name;
        if (!projectId && !defaultProjectId) {
          const parentProj = activeProjects.find((p) => p.id === sec.projectId);
          if (parentProj) {
            projectId = {value: parentProj.id, range, confidence: 0.85};
            resolvedProjectName = parentProj.name;
          }
        }
      }
      consumedRanges.push(range);
      break;
    } else if (matches.length > 1) {
      sectionCandidates = matches.map((s) => ({
        id: s.id,
        projectId: s.projectId,
        projectName: activeProjects.find((p) => p.id === s.projectId)?.name ?? 'Project',
        name: s.name,
      }));
      warnings.push(`Multiple sections matched "${rawPhrase}". Select the intended section.`);
      unresolvedExpressions.push(rawPhrase);
      consumedRanges.push(range);
      break;
    } else {
      warnings.push(`Unknown section "${rawPhrase}" was not found.`);
      unresolvedExpressions.push(`${rawPhrase} section`);
      consumedRanges.push(range);
      break;
    }
  }

  // "in section <name>"
  if (!sectionId && sectionCandidates.length === 0) {
    const secPrefixRegex = /\b(?:in|under|to)\s+section\s+([A-Za-z0-9 &_-]{1,50})/gi;
    for (const match of sectionMasked.matchAll(secPrefixRegex)) {
      if (match.index === undefined) continue;
      const phrase = trimProjectSectionTail(match[1]);
      if (!phrase) continue;
      const end = match.index + match[0].indexOf(match[1]) + phrase.length;
      const range = {start: match.index, end};
      if (isBlocked(range, [...blocked, ...consumedRanges])) continue;
      const matches = matchSectionsByPhrase(phrase, sections, effectiveProjectId);
      if (matches.length === 1) {
        sectionId = {value: matches[0].id, range, confidence: 0.94};
        resolvedSectionName = matches[0].name;
      } else if (matches.length > 1) {
        sectionCandidates = matches.map((s) => ({
          id: s.id,
          projectId: s.projectId,
          projectName: activeProjects.find((p) => p.id === s.projectId)?.name ?? 'Project',
          name: s.name,
        }));
        warnings.push(`Multiple sections matched "${phrase}". Select the intended section.`);
        unresolvedExpressions.push(phrase);
      } else {
        warnings.push(`Unknown section "${phrase}" was not found.`);
        unresolvedExpressions.push(phrase);
      }
      consumedRanges.push(range);
      break;
    }
  }

  // Context fallback when user did not explicitly specify a project
  if (!projectId && projectCandidates.length === 0 && defaultProjectId) {
    const defProj = activeProjects.find((p) => p.id === defaultProjectId);
    if (defProj) {
      projectId = {value: defProj.id, range: {start: 0, end: 0}, confidence: 1.0};
      resolvedProjectName = defProj.name;
    }
  }
  if (!sectionId && sectionCandidates.length === 0 && defaultSectionId) {
    const defSec = sections.find(
      (s) => s.id === defaultSectionId && (!projectId || s.projectId === projectId.value),
    );
    if (defSec) {
      sectionId = {value: defSec.id, range: {start: 0, end: 0}, confidence: 1.0};
      resolvedSectionName = defSec.name;
    }
  }

  return {
    projectId,
    resolvedProjectName,
    projectCandidates,
    sectionId,
    resolvedSectionName,
    sectionCandidates,
    warnings,
    unresolvedExpressions,
    consumedRanges,
  };
}

function parsePriority(text: string, blocked: TextRange[]): SpanMatch<TaskPriority> | null {
  const lower = text.toLowerCase();

  // Explicit P1..P4
  const pTagRegex = /\b(?:priority\s+)?p([1-4])\b/gi;
  for (const match of lower.matchAll(pTagRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (!isBlocked(range, blocked)) {
      return {value: Number(match[1]) as TaskPriority, range, confidence: 0.99};
    }
  }

  const phrases: Array<{phrase: string; value: TaskPriority; conf: number}> = [
    {phrase: 'highest priority', value: 1, conf: 0.97},
    {phrase: 'urgent priority', value: 1, conf: 0.98},
    {phrase: 'critical priority', value: 1, conf: 0.97},
    {phrase: 'make it urgent', value: 1, conf: 0.96},
    {phrase: 'mark as urgent', value: 1, conf: 0.96},
    {phrase: 'high priority', value: 2, conf: 0.97},
    {phrase: 'make this high priority', value: 2, conf: 0.97},
    {phrase: 'mark it as important', value: 2, conf: 0.95},
    {phrase: 'mark this as important', value: 2, conf: 0.95},
    {phrase: 'mark as important', value: 2, conf: 0.95},
    {phrase: 'make it important', value: 2, conf: 0.94},
    {phrase: 'medium priority', value: 3, conf: 0.96},
    {phrase: 'normal priority', value: 3, conf: 0.96},
    {phrase: 'low priority', value: 4, conf: 0.96},
    {phrase: 'not important', value: 4, conf: 0.92},
  ];

  for (const item of phrases) {
    const idx = lower.indexOf(item.phrase);
    if (idx !== -1) {
      let start = idx;
      const prefix = lower.slice(0, start);
      if (prefix.endsWith('and ')) {
        start -= 4;
      } else if (prefix.endsWith('with ')) {
        start -= 5;
      }
      const range = {start, end: idx + item.phrase.length};
      if (isWordBoundary(lower, idx, idx + item.phrase.length) && !isBlocked(range, blocked)) {
        return {value: item.value, range, confidence: item.conf};
      }
    }
  }

  // Standalone trailing/comma "urgent" or "critical" (not ordinary title nouns unless comma/with-separated or trailing)
  const standaloneUrgent = /\b(urgent|critical)\b/gi;
  for (const match of lower.matchAll(standaloneUrgent)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    return {value: 1, range, confidence: 0.91};
  }

  // Comma-prefixed ", important" at end/clause boundary
  const commaImportant = /,\s*(important)\b/gi;
  for (const match of lower.matchAll(commaImportant)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (!isBlocked(range, blocked)) {
      return {value: 2, range, confidence: 0.9};
    }
  }

  return null;
}

function parseDuration(text: string, blocked: TextRange[]): SpanMatch<number> | null {
  const clampDuration = (mins: number): number | null => (mins >= 1 && mins <= 10080 ? mins : null);

  // Compound: "for 1h 30m" / "1h 30m"
  const compoundRegex =
    /\b(?:(?:for|approximately|about|approx\.?)\s+)*(\d+)\s*(?:hours?|hrs?|h)\s*(?:and\s+)?(\d+)\s*(?:minutes?|mins?|m)\b/gi;
  for (const match of text.matchAll(compoundRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    const prefix = text.slice(0, match.index).toLowerCase();
    if (prefix.endsWith('in ')) continue;
    const mins = clampDuration(Number(match[1]) * 60 + Number(match[2]));
    if (mins !== null) {
      return {value: mins, range, confidence: 0.95};
    }
  }

  // Single unit with explicit duration cue ("for 2 hours", "about 45 min") or standalone "45 min"
  const singleRegex =
    /\b(?:(for|approximately|about|approx\.?)\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|h|minutes?|mins?|min|m)\b/gi;
  for (const match of text.matchAll(singleRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    const prefix = text.slice(0, match.index).toLowerCase();
    if (prefix.endsWith('in ') && !match[1]) {
      continue;
    }
    const qty = Number(match[2]);
    if (Number.isNaN(qty)) continue;
    const unit = match[3].toLowerCase();
    const minutes = unit.startsWith('h') ? Math.round(qty * 60) : Math.round(qty);
    const clamped = clampDuration(minutes);
    if (clamped !== null) {
      return {value: clamped, range, confidence: match[1] ? 0.94 : 0.87};
    }
  }

  return null;
}

function parseTime(
  text: string,
  refDate: Date,
  refTimeParts: {hour: number; minute: number},
  blocked: TextRange[],
): {
  dueTime: SpanMatch<string> | null;
  inferredDateFromOffset: string | null;
  warnings: string[];
  unresolvedExpressions: string[];
} {
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];

  // 1. Relative time offset: "in 2 hours", "in 30 minutes"
  const relRegex =
    /\bin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(hours?|hrs?|hr|minutes?|mins?|min)\b/gi;
  for (const match of text.matchAll(relRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    const qty = parseNumberWord(match[1]);
    if (qty === null) continue;
    const unit = match[2].toLowerCase();
    const totalMinutes =
      refTimeParts.hour * 60 + refTimeParts.minute + (unit.startsWith('h') ? qty * 60 : qty);
    const dayOffset = Math.floor(totalMinutes / (24 * 60));
    const rem = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
    const hh = Math.floor(rem / 60);
    const mm = rem % 60;
    const targetDate = addDays(refDate, dayOffset);
    return {
      dueTime: {value: `${pad2(hh)}:${pad2(mm)}`, range, confidence: 0.92},
      inferredDateFromOffset: toYmd(targetDate),
      warnings,
      unresolvedExpressions,
    };
  }

  // 2. 12-hour format: "5 PM", "5:30 PM", "around 6 PM", "at 12:15 am"
  const amPmRegex =
    /\b(?:(?:at|around|about)\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm|a\.m\.|p\.m\.)\b/gi;
  for (const match of text.matchAll(amPmRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    let hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const meridiem = match[3].toLowerCase();
    if (meridiem.startsWith('p') && hour < 12) {
      hour += 12;
    } else if (meridiem.startsWith('a') && hour === 12) {
      hour = 0;
    }
    return {
      dueTime: {value: `${pad2(hour)}:${pad2(minute)}`, range, confidence: 0.97},
      inferredDateFromOffset: null,
      warnings,
      unresolvedExpressions,
    };
  }

  // 3. Noon / midnight
  const namedRegex = /\b(?:(?:at|around)\s+)?(noon|midnight)\b/gi;
  for (const match of text.matchAll(namedRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    const val = match[1].toLowerCase() === 'noon' ? '12:00' : '00:00';
    return {
      dueTime: {value: val, range, confidence: 0.96},
      inferredDateFromOffset: null,
      warnings,
      unresolvedExpressions,
    };
  }

  // 4. 24-hour HH:MM
  const h24Regex = /\b(?:(?:at|around)\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/gi;
  for (const match of text.matchAll(h24Regex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    return {
      dueTime: {value: `${pad2(hh)}:${pad2(mm)}`, range, confidence: 0.95},
      inferredDateFromOffset: null,
      warnings,
      unresolvedExpressions,
    };
  }

  // 5. Vague time expressions (warn & do NOT invent clock time)
  const vagueRegex =
    /\b(?:in\s+the\s+(?:morning|afternoon|evening)|tonight|this\s+(?:morning|afternoon|evening))\b/gi;
  for (const match of text.matchAll(vagueRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isBlocked(range, blocked)) continue;
    warnings.push(
      `Vague time "${match[0]}" was not converted to a specific time; set a time manually if needed.`,
    );
    unresolvedExpressions.push(match[0]);
  }

  return {
    dueTime: null,
    inferredDateFromOffset: null,
    warnings,
    unresolvedExpressions,
  };
}

function parseSingleCalendarToken(
  token: string,
  refDate: Date,
  dateOrder: DateOrder,
): {ymd: string | null; warning?: string; error?: string} {
  const clean = token.trim();
  // YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean);
  if (iso) {
    return resolveCalendarDate(refDate, Number(iso[2]), Number(iso[3]), Number(iso[1]));
  }

  // Month Day[, Year]
  const md = /^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i.exec(clean);
  if (md && md[1].toLowerCase() in MONTH_MAP) {
    return resolveCalendarDate(
      refDate,
      MONTH_MAP[md[1].toLowerCase()],
      Number(md[2]),
      md[3] ? Number(md[3]) : null,
    );
  }

  // Day Month [Year]
  const dm = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)(?:\s+(\d{4}))?$/i.exec(clean);
  if (dm && dm[2].toLowerCase() in MONTH_MAP) {
    return resolveCalendarDate(
      refDate,
      MONTH_MAP[dm[2].toLowerCase()],
      Number(dm[1]),
      dm[3] ? Number(dm[3]) : null,
    );
  }

  // Numeric slash/dash DD/MM/YYYY or MM/DD/YYYY
  const num = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/.exec(clean);
  if (num) {
    const a = Number(num[1]);
    const b = Number(num[2]);
    let year = refDate.getFullYear();
    if (num[3]) {
      const y = Number(num[3]);
      year = y < 100 ? 2000 + y : y;
    }
    if (a > 12 && b <= 12) {
      return resolveCalendarDate(refDate, b, a, year);
    }
    if (b > 12 && a <= 12) {
      return resolveCalendarDate(refDate, a, b, year);
    }
    if (a <= 12 && b <= 12) {
      if (dateOrder === 'month_first') {
        return resolveCalendarDate(refDate, a, b, year);
      }
      if (dateOrder === 'day_first') {
        return resolveCalendarDate(refDate, b, a, year);
      }
      const res = resolveCalendarDate(refDate, b, a, year);
      return {
        ...res,
        warning: `Ambiguous numeric date "${clean}" interpreted as day-first (${res.ymd ?? clean}).`,
      };
    }
    return {ymd: null, error: `Invalid numeric date: "${clean}".`};
  }

  return {ymd: null};
}

function parseDates(
  text: string,
  refDate: Date,
  dateOrder: DateOrder,
  blocked: TextRange[],
): {
  dueDate: SpanMatch<string> | null;
  deadline: SpanMatch<string> | null;
  dateRangeNote: SpanMatch<string> | null;
  warnings: string[];
  unresolvedExpressions: string[];
  consumedRanges: TextRange[];
} {
  let dueDate: SpanMatch<string> | null = null;
  let deadline: SpanMatch<string> | null = null;
  let dateRangeNote: SpanMatch<string> | null = null;
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];

  const isLocalBlocked = (range: TextRange) => isBlocked(range, [...blocked, ...consumedRanges]);

  // 1. Date ranges: "between X and Y", "from X to Y"
  const rangeRegex =
    /\b(?:between|from)\s+([A-Za-z0-9,/-]+(?:\s+[A-Za-z0-9,/-]+){0,2})\s+(?:and|to|through|-)\s+([A-Za-z0-9,/-]+(?:\s+[A-Za-z0-9,/-]+){0,2})/gi;
  for (const match of text.matchAll(rangeRegex)) {
    if (match.index === undefined) continue;
    const range = {start: match.index, end: match.index + match[0].length};
    if (isLocalBlocked(range)) continue;
    const startRes = parseSingleCalendarToken(match[1], refDate, dateOrder);
    const endRes = parseSingleCalendarToken(match[2], refDate, dateOrder);
    if (startRes.ymd && endRes.ymd) {
      dueDate = {value: startRes.ymd, range, confidence: 0.88};
      dateRangeNote = {
        value: `Date range: ${startRes.ymd} to ${endRes.ymd}`,
        range,
        confidence: 0.88,
      };
      warnings.push(
        `Date range "${match[0]}" mapped start date to ${startRes.ymd} and preserved range in description.`,
      );
      consumedRanges.push(range);
      break;
    }
  }

  // 2. Explicit deadline: "by December 20", "before 2026-12-20", "deadline tomorrow"
  const deadlineRegex =
    /\b(?:deadline(?:\s+is)?|by|before|due\s+by)\s+([A-Za-z0-9,/-]+(?:\s+[A-Za-z0-9,/-]+){0,2})/gi;
  for (const match of text.matchAll(deadlineRegex)) {
    if (match.index === undefined) continue;
    const phrase = match[1].trim();
    const lowerPhrase = phrase.toLowerCase();
    // Try single token or relative words
    let resolvedYmd: string | null = null;
    let usedLen = phrase.length;

    if (lowerPhrase.startsWith('tomorrow')) {
      resolvedYmd = toYmd(addDays(refDate, 1));
      usedLen = 'tomorrow'.length;
    } else if (lowerPhrase.startsWith('today')) {
      resolvedYmd = toYmd(refDate);
      usedLen = 'today'.length;
    } else {
      const cal = parseSingleCalendarToken(phrase, refDate, dateOrder);
      if (cal.ymd) {
        resolvedYmd = cal.ymd;
        if (cal.warning) warnings.push(cal.warning);
      } else {
        // Try first two tokens or first token
        const parts = phrase.split(/\s+/);
        for (const len of [2, 1]) {
          if (parts.length >= len) {
            const sub = parts.slice(0, len).join(' ');
            const subCal = parseSingleCalendarToken(sub, refDate, dateOrder);
            if (subCal.ymd) {
              resolvedYmd = subCal.ymd;
              usedLen = sub.length;
              if (subCal.warning) warnings.push(subCal.warning);
              break;
            }
          }
        }
      }
    }

    if (resolvedYmd) {
      const valStart = match.index + match[0].indexOf(match[1]);
      const range = {start: match.index, end: valStart + usedLen};
      if (!isLocalBlocked(range)) {
        deadline = {value: resolvedYmd, range, confidence: 0.93};
        consumedRanges.push(range);
        break;
      }
    }
  }

  // 3. Relative keywords
  const relPatterns: Array<{regex: RegExp; offset: number | null; warning?: string; conf: number}> =
    [
      {regex: /\b(?:on\s+)?day\s+after\s+tomorrow\b/gi, offset: 2, conf: 0.98},
      {regex: /\b(?:on\s+)?tomorrow\b/gi, offset: 1, conf: 0.99},
      {regex: /\b(?:for\s+)?today\b/gi, offset: 0, conf: 0.99},
      {
        regex: /\byesterday\b/gi,
        offset: null,
        warning: '"yesterday" refers to a past date and was not assigned automatically.',
        conf: 0.0,
      },
    ];

  for (const pat of relPatterns) {
    for (const match of text.matchAll(pat.regex)) {
      if (match.index === undefined) continue;
      const range = {start: match.index, end: match.index + match[0].length};
      if (isLocalBlocked(range)) continue;
      if (pat.offset === null) {
        if (pat.warning) warnings.push(pat.warning);
        unresolvedExpressions.push(match[0]);
      } else if (!dueDate) {
        dueDate = {value: toYmd(addDays(refDate, pat.offset)), range, confidence: pat.conf};
        consumedRanges.push(range);
      }
      break;
    }
  }

  // 4. Relative offsets: "in N days/weeks/months"
  if (!dueDate) {
    const offsetRegex =
      /\bin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(days?|weeks?|wks?|months?|mos?)\b/gi;
    for (const match of text.matchAll(offsetRegex)) {
      if (match.index === undefined) continue;
      const range = {start: match.index, end: match.index + match[0].length};
      if (isLocalBlocked(range)) continue;
      const qty = parseNumberWord(match[1]);
      if (qty === null) continue;
      const unit = match[2].toLowerCase();
      let resolved: Date;
      if (unit.startsWith('d')) {
        resolved = addDays(refDate, qty);
      } else if (unit.startsWith('w')) {
        resolved = addDays(refDate, qty * 7);
      } else {
        resolved = addMonthsClamped(refDate, qty);
      }
      dueDate = {value: toYmd(resolved), range, confidence: 0.96};
      consumedRanges.push(range);
      break;
    }
  }

  // 5. Weekdays: "(this|next|coming|on)? Monday..Sunday"
  // Rule: "next <weekday>" resolves to that weekday in the next Mon-Sun calendar week;
  // "this <weekday>" resolves to that weekday in the current Mon-Sun week (or +7 days if already passed);
  // bare "<weekday>" resolves to the next upcoming occurrence strictly after today (or +7 days if today).
  if (!dueDate) {
    const weekdayRegex =
      /\b(?:(on|this|next|coming)\s+)?(monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat|sunday|sun)\b/gi;
    for (const match of text.matchAll(weekdayRegex)) {
      if (match.index === undefined) continue;
      const range = {start: match.index, end: match.index + match[0].length};
      if (isLocalBlocked(range)) continue;
      const mod = match[1]?.toLowerCase() ?? null;
      const wdInfo = WEEKDAY_MAP[match[2].toLowerCase()];
      if (!wdInfo) continue;

      const refIdx = mondayIndex(refDate);
      const targetIdx = wdInfo.numFromMon;
      let deltaDays = 0;

      if (mod === 'next') {
        const daysUntilNextMonday = 7 - refIdx;
        deltaDays = daysUntilNextMonday + targetIdx;
      } else if (mod === 'this') {
        if (targetIdx >= refIdx) {
          deltaDays = targetIdx - refIdx;
          if (deltaDays === 0) {
            warnings.push(`"this ${wdInfo.label}" resolved to today.`);
          }
        } else {
          deltaDays = 7 - (refIdx - targetIdx);
          warnings.push(`"this ${wdInfo.label}" already passed this week; moved to next week.`);
        }
      } else {
        const diff = (targetIdx - refIdx + 7) % 7;
        if (diff === 0) {
          deltaDays = 7;
          warnings.push(
            `Today is ${wdInfo.label}; "${wdInfo.label}" resolved to next ${wdInfo.label}.`,
          );
        } else {
          deltaDays = diff;
        }
      }

      dueDate = {value: toYmd(addDays(refDate, deltaDays)), range, confidence: 0.94};
      consumedRanges.push(range);
      break;
    }
  }

  // 6. Calendar ISO / named / numeric dates
  if (!dueDate) {
    const monthNames =
      '(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';
    const calendarRegex = new RegExp(
      `\\b(?:(?:on|for)\\s+)?(\\d{4}-\\d{1,2}-\\d{1,2}|${monthNames}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+${monthNames}(?:\\s+\\d{4})?|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?)\\b`,
      'gi',
    );
    for (const match of text.matchAll(calendarRegex)) {
      if (match.index === undefined) continue;
      const range = {start: match.index, end: match.index + match[0].length};
      if (isLocalBlocked(range)) continue;
      const res = parseSingleCalendarToken(match[1], refDate, dateOrder);
      if (res.error) {
        warnings.push(res.error);
        unresolvedExpressions.push(match[1]);
      } else if (res.ymd) {
        if (res.warning) {
          warnings.push(res.warning);
        }
        dueDate = {value: res.ymd, range, confidence: res.warning ? 0.8 : 0.95};
        consumedRanges.push(range);
        break;
      }
    }
  }

  return {
    dueDate,
    deadline,
    dateRangeNote,
    warnings,
    unresolvedExpressions,
    consumedRanges,
  };
}

interface PendingParsedReminder {
  reminder: ParsedReminder;
  pendingClockTime: {hour: number; minute: number} | null;
}

function toUtcIsoSeconds(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function parseReminderNumberWord(raw: string): number | null {
  const map: Record<string, number> = {
    a: 1,
    an: 1,
    one: 1,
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
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    'forty-five': 45,
    fortyfive: 45,
    half: 30,
  };
  const lower = raw.trim().toLowerCase();
  if (lower in map) return map[lower];
  if (/^\d+$/.test(lower)) {
    const n = Number(lower);
    return n > 0 ? n : null;
  }
  return null;
}

function reminderUnitInfo(unit: string): {mult: number; singular: string; plural: string} | null {
  switch (unit.toLowerCase()) {
    case 'minute':
    case 'minutes':
    case 'min':
    case 'mins':
    case 'm':
      return {mult: 1, singular: 'minute', plural: 'minutes'};
    case 'hour':
    case 'hours':
    case 'hr':
    case 'hrs':
    case 'h':
      return {mult: 60, singular: 'hour', plural: 'hours'};
    case 'day':
    case 'days':
    case 'd':
      return {mult: 1440, singular: 'day', plural: 'days'};
    case 'week':
    case 'weeks':
    case 'wk':
    case 'wks':
    case 'w':
      return {mult: 10080, singular: 'week', plural: 'weeks'};
    default:
      return null;
  }
}

function parseReminderClockTokens(
  tokens: Array<{start: number; end: number; raw: string; lower: string}>,
  idx: number,
): {hour: number; minute: number; nextIdx: number} | null {
  if (idx >= tokens.length) return null;
  const tok = tokens[idx].lower;
  if (tok === 'noon') return {hour: 12, minute: 0, nextIdx: idx + 1};
  if (tok === 'midnight') return {hour: 0, minute: 0, nextIdx: idx + 1};

  const cleanTok = tok.replace(/\./g, '');
  let body = cleanTok;
  let inlineMer: 'am' | 'pm' | null = null;
  if (cleanTok.endsWith('am') && cleanTok.length > 2) {
    body = cleanTok.slice(0, -2);
    inlineMer = 'am';
  } else if (cleanTok.endsWith('pm') && cleanTok.length > 2) {
    body = cleanTok.slice(0, -2);
    inlineMer = 'pm';
  }

  let meridiem: 'am' | 'pm' | null = inlineMer;
  let endIdx = idx + 1;
  if (!meridiem && idx + 1 < tokens.length) {
    const nxt = tokens[idx + 1].lower.replace(/\./g, '');
    if (nxt === 'am' || nxt === 'pm') {
      meridiem = nxt;
      endIdx = idx + 2;
    }
  }

  if (body.includes(':')) {
    const parts = body.split(':');
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
      let h = Number(parts[0]);
      const m = Number(parts[1]);
      if (m < 60) {
        if (meridiem) {
          if (h >= 1 && h <= 12) {
            if (meridiem === 'am') h = h === 12 ? 0 : h;
            if (meridiem === 'pm') h = h === 12 ? 12 : h + 12;
            return {hour: h, minute: m, nextIdx: endIdx};
          }
        } else if (h <= 23) {
          return {hour: h, minute: m, nextIdx: endIdx};
        }
      }
    }
  } else if (meridiem && /^\d+$/.test(body)) {
    let h = Number(body);
    if (h >= 1 && h <= 12) {
      if (meridiem === 'am') h = h === 12 ? 0 : h;
      if (meridiem === 'pm') h = h === 12 ? 12 : h + 12;
      return {hour: h, minute: 0, nextIdx: endIdx};
    }
  }
  return null;
}

function parseSimpleReminderDateToken(
  tokens: Array<{start: number; end: number; raw: string; lower: string}>,
  idx: number,
  refDate: Date,
): {date: Date; nextIdx: number} | null {
  if (idx >= tokens.length) return null;
  const w = tokens[idx].lower;
  if (w === 'today') return {date: refDate, nextIdx: idx + 1};
  if (w === 'tomorrow') return {date: addDays(refDate, 1), nextIdx: idx + 1};
  if (
    w === 'day' &&
    idx + 2 < tokens.length &&
    tokens[idx + 1].lower === 'after' &&
    tokens[idx + 2].lower === 'tomorrow'
  ) {
    return {date: addDays(refDate, 2), nextIdx: idx + 3};
  }
  const iso = parseYmd(tokens[idx].raw);
  if (iso) return {date: iso, nextIdx: idx + 1};
  if ((w === 'next' || w === 'this' || w === 'on') && idx + 1 < tokens.length) {
    const wd = WEEKDAY_MAP[tokens[idx + 1].lower];
    if (wd) {
      const cur = mondayIndex(refDate);
      const tgt = wd.numFromMon;
      let delta = 0;
      if (w === 'next') {
        delta = 7 - cur + tgt;
      } else {
        const d = (((tgt - cur) % 7) + 7) % 7;
        delta = d === 0 && w === 'on' ? 7 : d;
      }
      return {date: addDays(refDate, delta), nextIdx: idx + 2};
    }
  }
  const bareWd = WEEKDAY_MAP[w];
  if (bareWd) {
    const cur = mondayIndex(refDate);
    const d = (((bareWd.numFromMon - cur) % 7) + 7) % 7;
    return {date: addDays(refDate, d === 0 ? 7 : d), nextIdx: idx + 1};
  }
  return null;
}

function consumeReminderAnchor(tokens: Array<{lower: string}>, idx: number): number {
  const patterns: string[][] = [
    ['every', 'recurring', 'task'],
    ['each', 'recurring', 'task'],
    ['the', 'recurring', 'task'],
    ['every', 'occurrence'],
    ['each', 'occurrence'],
    ['this', 'task', 'is', 'due'],
    ['the', 'task', 'is', 'due'],
    ['it', 'is', 'due'],
    ["it's", 'due'],
    ['the', 'due', 'date'],
    ['the', 'due', 'time'],
    ['due', 'date'],
    ['due', 'time'],
    ['the', 'deadline'],
    ['deadline'],
    ['due'],
  ];
  for (const pat of patterns) {
    if (idx + pat.length <= tokens.length) {
      if (pat.every((p, off) => tokens[idx + off].lower === p)) {
        return idx + pat.length;
      }
    }
  }
  return idx;
}

function matchAtDuePhraseTokens(tokens: Array<{lower: string}>, idx: number): number | null {
  const patterns: string[][] = [
    ['at', 'the', 'time', 'this', 'task', 'is', 'due'],
    ['at', 'the', 'time', 'the', 'task', 'is', 'due'],
    ['at', 'the', 'time', 'it', 'is', 'due'],
    ['when', 'this', 'task', 'is', 'due'],
    ['when', 'the', 'task', 'is', 'due'],
    ['when', 'it', 'is', 'due'],
    ['at', 'the', 'due', 'time'],
    ['at', 'due', 'time'],
    ['at', 'the', 'deadline'],
    ['at', 'deadline'],
    ['when', 'due'],
  ];
  for (const pat of patterns) {
    if (idx + pat.length <= tokens.length) {
      if (pat.every((p, off) => tokens[idx + off].lower === p)) {
        return idx + pat.length;
      }
    }
  }
  return null;
}

function parseReminders(
  text: string,
  refDate: Date,
  refTimeParts: {hour: number; minute: number},
  blocked: TextRange[],
): {
  reminders: PendingParsedReminder[];
  inferredDueDate: string | null;
  warnings: string[];
  unresolvedExpressions: string[];
  consumedRanges: TextRange[];
} {
  const reminders: PendingParsedReminder[] = [];
  let inferredDueDate: string | null = null;
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];

  const pushUnique = (item: PendingParsedReminder) => {
    const exists = reminders.some(
      (ex) =>
        ex.reminder.reminderType === item.reminder.reminderType &&
        ex.reminder.relativeOffsetMinutes === item.reminder.relativeOffsetMinutes &&
        ex.reminder.triggerAt === item.reminder.triggerAt &&
        ex.pendingClockTime?.hour === item.pendingClockTime?.hour &&
        ex.pendingClockTime?.minute === item.pendingClockTime?.minute,
    );
    if (!exists) reminders.push(item);
  };

  // Ambiguous reminder expressions
  const vaguePhrases = [
    'remind me earlier',
    'remind me later',
    'remind me soon',
    'remind me beforehand',
    'remind me ahead of time',
    'remind me sometime',
  ];
  const lower = text.toLowerCase();
  for (const vague of vaguePhrases) {
    const pos = lower.indexOf(vague);
    if (pos !== -1) {
      const range = {start: pos, end: pos + vague.length};
      if (isWordBoundary(lower, range.start, range.end) && !isBlocked(range, blocked)) {
        const orig = text.slice(range.start, range.end);
        warnings.push(
          `Reminder phrase '${orig}' does not specify an exact time or offset; add a reminder manually if needed.`,
        );
        unresolvedExpressions.push(orig);
      }
    }
  }

  const tokens: Array<{start: number; end: number; raw: string; lower: string}> = [];
  const tokRx = /[A-Za-z0-9:.-]+/g;
  for (const m of text.matchAll(tokRx)) {
    if (m.index === undefined) continue;
    const rawMatched = m[0];
    const trimmed = rawMatched.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
    if (!trimmed) continue;
    const lead = rawMatched.length - rawMatched.replace(/^[^A-Za-z0-9]+/, '').length;
    const start = m.index + lead;
    const end = start + trimmed.length;
    tokens.push({start, end, raw: trimmed, lower: trimmed.toLowerCase()});
  }

  let i = 0;
  while (i + 1 < tokens.length) {
    if (tokens[i].lower === 'remind' && tokens[i + 1].lower === 'me') {
      let clauseStart = tokens[i].start;
      if (i > 0 && tokens[i - 1].lower === 'and') {
        const between = text.slice(tokens[i - 1].end, tokens[i].start).trim();
        if (between === '' || between === ',') {
          clauseStart = tokens[i - 1].start;
        }
      }

      let cur = i + 2;
      if (cur >= tokens.length) break;
      if (tokens[cur].lower === 'to') {
        i += 1;
        continue;
      }

      let isAgain = false;
      if (tokens[cur].lower === 'again') {
        isAgain = true;
        cur += 1;
        if (cur >= tokens.length) break;
      }

      // 1. Overdue
      if (
        (tokens[cur].lower === 'when' || tokens[cur].lower === 'if') &&
        cur + 1 < tokens.length &&
        tokens[cur + 1].lower === 'overdue'
      ) {
        const range = {start: clauseStart, end: tokens[cur + 1].end};
        if (!isBlocked(range, [...blocked, ...consumedRanges])) {
          pushUnique({
            reminder: {
              reminderType: 'overdue',
              relativeOffsetMinutes: 15,
              triggerAt: null,
              label: '15 minutes after overdue',
              confidence: 0.91,
            },
            pendingClockTime: null,
          });
          consumedRanges.push(range);
          i = cur + 2;
          continue;
        }
      }

      // 2. At due
      const afterAtDue = matchAtDuePhraseTokens(tokens, cur);
      if (afterAtDue !== null) {
        const range = {start: clauseStart, end: tokens[afterAtDue - 1].end};
        if (!isBlocked(range, [...blocked, ...consumedRanges])) {
          pushUnique({
            reminder: {
              reminderType: 'at_due',
              relativeOffsetMinutes: 0,
              triggerAt: null,
              label: 'At due time',
              confidence: 0.96,
            },
            pendingClockTime: null,
          });
          consumedRanges.push(range);
          i = afterAtDue;
          continue;
        }
      }

      // 3. Relative before/after
      const qty = parseReminderNumberWord(tokens[cur].lower);
      if (qty !== null && cur + 2 < tokens.length) {
        const unit = reminderUnitInfo(tokens[cur + 1].lower);
        const dir = tokens[cur + 2].lower;
        if (unit && (dir === 'before' || dir === 'after')) {
          const offsetMins = qty * unit.mult;
          if (offsetMins >= 1 && offsetMins <= 525600) {
            const afterAnchor = consumeReminderAnchor(tokens, cur + 3);
            const range = {start: clauseStart, end: tokens[afterAnchor - 1].end};
            if (!isBlocked(range, [...blocked, ...consumedRanges])) {
              const unitLabel = qty === 1 ? unit.singular : unit.plural;
              pushUnique({
                reminder: {
                  reminderType: dir === 'before' ? 'before_due' : 'after_due',
                  relativeOffsetMinutes: offsetMins,
                  triggerAt: null,
                  label: `${qty} ${unitLabel} ${dir}`,
                  confidence: 0.95,
                },
                pendingClockTime: null,
              });
              consumedRanges.push(range);
              i = afterAnchor;
              continue;
            }
          }
        }
      }

      // 4. "in <qty> minutes/hours" -> Absolute from reference time
      if (tokens[cur].lower === 'in' && cur + 2 < tokens.length) {
        const inQty = parseReminderNumberWord(tokens[cur + 1].lower);
        const unit = reminderUnitInfo(tokens[cur + 2].lower);
        if (inQty !== null && unit) {
          const offsetMins = inQty * unit.mult;
          if (offsetMins >= 1 && offsetMins <= 525600) {
            const range = {start: clauseStart, end: tokens[cur + 2].end};
            if (!isBlocked(range, [...blocked, ...consumedRanges])) {
              const target = new Date(
                refDate.getFullYear(),
                refDate.getMonth(),
                refDate.getDate(),
                refTimeParts.hour,
                refTimeParts.minute + offsetMins,
                0,
              );
              const unitLabel = inQty === 1 ? unit.singular : unit.plural;
              pushUnique({
                reminder: {
                  reminderType: 'absolute',
                  relativeOffsetMinutes: null,
                  triggerAt: toUtcIsoSeconds(target),
                  label: isAgain ? `Again in ${inQty} ${unitLabel}` : `In ${inQty} ${unitLabel}`,
                  confidence: 0.93,
                },
                pendingClockTime: null,
              });
              consumedRanges.push(range);
              i = cur + 3;
              continue;
            }
          }
        }
      }

      // 5. Absolute date + time
      let probe = cur;
      if (
        probe < tokens.length &&
        (tokens[probe].lower === 'on' || tokens[probe].lower === 'for')
      ) {
        probe += 1;
      }
      let foundDate = parseSimpleReminderDateToken(tokens, probe, refDate);
      if (foundDate) probe = foundDate.nextIdx;
      if (
        probe < tokens.length &&
        (tokens[probe].lower === 'at' || tokens[probe].lower === 'around')
      ) {
        probe += 1;
      }
      const clock = parseReminderClockTokens(tokens, probe);
      if (clock) {
        let endIdx = clock.nextIdx;
        if (!foundDate) {
          const trailingDate = parseSimpleReminderDateToken(tokens, clock.nextIdx, refDate);
          if (trailingDate) {
            foundDate = trailingDate;
            endIdx = trailingDate.nextIdx;
          }
        }
        const range = {start: clauseStart, end: tokens[endIdx - 1].end};
        if (!isBlocked(range, [...blocked, ...consumedRanges])) {
          const explicitDate = foundDate?.date ?? null;
          if (explicitDate && !inferredDueDate) {
            inferredDueDate = toYmd(explicitDate);
          }
          const hhmm = `${pad2(clock.hour)}:${pad2(clock.minute)}`;
          const triggerAt = explicitDate
            ? toUtcIsoSeconds(
                new Date(
                  explicitDate.getFullYear(),
                  explicitDate.getMonth(),
                  explicitDate.getDate(),
                  clock.hour,
                  clock.minute,
                  0,
                ),
              )
            : null;
          pushUnique({
            reminder: {
              reminderType: 'absolute',
              relativeOffsetMinutes: null,
              triggerAt,
              label: explicitDate ? `${toYmd(explicitDate)} at ${hhmm}` : `At ${hhmm}`,
              confidence: 0.94,
            },
            pendingClockTime: explicitDate ? null : {hour: clock.hour, minute: clock.minute},
          });
          consumedRanges.push(range);
          i = endIdx;
          continue;
        }
      }
    }
    i += 1;
  }

  return {
    reminders,
    inferredDueDate,
    warnings,
    unresolvedExpressions,
    consumedRanges,
  };
}

function extractTitle(
  original: string,
  consumedRanges: TextRange[],
): {title: string; confidence: number} {
  const validRanges = consumedRanges
    .filter((r) => r.start < r.end && r.end <= original.length)
    .sort((a, b) => a.start - b.start);

  const merged: TextRange[] = [];
  for (const r of validRanges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({...r});
    }
  }

  let kept = '';
  let cursor = 0;
  for (const r of merged) {
    if (cursor < r.start) {
      kept += original.slice(cursor, r.start);
    }
    kept += ' ';
    cursor = r.end;
  }
  if (cursor < original.length) {
    kept += original.slice(cursor);
  }

  let cleaned = kept.replace(/\s+/g, ' ').trim();

  // Strip polite task-creation prefixes
  const prefixes = [
    /^create\s+(?:a\s+)?task\s+to\s+/i,
    /^add\s+(?:a\s+)?task\s+to\s+/i,
    /^remind\s+me\s+to\s+/i,
    /^need\s+to\s+/i,
    /^please\s+/i,
  ];
  for (const rx of prefixes) {
    if (rx.test(cleaned)) {
      cleaned = cleaned.replace(rx, '').trim();
      break;
    }
  }

  if (merged.length > 0 && /^to\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^to\s+/i, '').trim();
  }

  // Clean dangling connectors/punctuation left at edges
  let prev = '';
  while (prev !== cleaned) {
    prev = cleaned;
    cleaned = cleaned
      .replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, '')
      .replace(/\s+(?:and|or|with|by|at|on|for|in|under|into|to)$/i, '')
      .replace(/^(?:and|with|under|into)\s+/i, '')
      .trim();
  }

  if (!cleaned) {
    return {title: original.trim(), confidence: 0.4};
  }
  return {title: cleaned, confidence: 0.95};
}

export function getWebNaturalLanguageReferences(): {
  projects: Project[];
  sections: Section[];
  labels: Label[];
} {
  const projects = readProjects().filter((p) => p.deletedAt === null && !p.isArchived);
  const projectIds = new Set(projects.map((p) => p.id));
  const sections = readSections().filter((s) => projectIds.has(s.projectId));
  const labels = readLabels();
  return {projects, sections, labels};
}

export function parseTaskInWeb(input: string, context: ParseContextInput = {}): ParsedTask {
  const originalText = input;
  const trimmed = input.trim();
  const refs = getWebNaturalLanguageReferences();

  if (!trimmed) {
    return {
      originalText,
      title: '',
      description: null,
      dueDate: context.defaultDueDate ?? null,
      dueTime: null,
      deadline: null,
      priority: null,
      projectId: context.defaultProjectId ?? null,
      sectionId: context.defaultSectionId ?? null,
      labelIds: [],
      estimatedDuration: null,
      isFavorite: false,
      subtasks: [],
      confidence: {
        title: 0,
        dueDate: null,
        dueTime: null,
        deadline: null,
        priority: null,
        project: null,
        section: null,
        labels: null,
        duration: null,
        favorite: null,
        recurrence: null,
        reminders: null,
      },
      warnings: ['Enter a task sentence to parse.'],
      unresolvedExpressions: [],
      projectCandidates: [],
      sectionCandidates: [],
      resolvedProjectName: context.defaultProjectId
        ? (refs.projects.find((p) => p.id === context.defaultProjectId)?.name ?? null)
        : null,
      resolvedSectionName: context.defaultSectionId
        ? (refs.sections.find((s) => s.id === context.defaultSectionId)?.name ?? null)
        : null,
      resolvedLabels: [],
      recurrence: null,
      reminders: [],
    };
  }

  const warnings: string[] = [];
  let refDate = parseYmd(getLocalTodayYmd()) ?? new Date();
  if (context.referenceDate) {
    const parsedRef = parseYmd(context.referenceDate);
    if (parsedRef) {
      refDate = parsedRef;
    } else {
      warnings.push('Invalid referenceDate supplied; fell back to local today.');
    }
  }

  const now = new Date();
  let refTimeParts = {hour: now.getHours(), minute: now.getMinutes()};
  if (context.referenceTime) {
    const timeMatch = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(context.referenceTime.trim());
    if (timeMatch) {
      refTimeParts = {hour: Number(timeMatch[1]), minute: Number(timeMatch[2])};
    }
  }

  const dateOrder: DateOrder = context.dateOrder ?? 'auto';
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];

  const descRes = parseExplicitDescription(input);
  let description = descRes.description;
  if (descRes.range) consumedRanges.push(descRes.range);

  const subRes = parseExplicitSubtasks(input, consumedRanges);
  if (subRes.range) consumedRanges.push(subRes.range);

  const favMatch = parseFavoritePhrase(input, consumedRanges);
  if (favMatch) consumedRanges.push(favMatch.range);

  const labelRes = parseLabels(input, refs.labels, consumedRanges);
  warnings.push(...labelRes.warnings);
  unresolvedExpressions.push(...labelRes.unresolvedExpressions);
  consumedRanges.push(...labelRes.consumedRanges);

  const projRes = parseProjectAndSection(
    input,
    refs.projects,
    refs.sections,
    context.defaultProjectId,
    context.defaultSectionId,
    consumedRanges,
  );
  warnings.push(...projRes.warnings);
  unresolvedExpressions.push(...projRes.unresolvedExpressions);
  consumedRanges.push(...projRes.consumedRanges);

  const prioMatch = parsePriority(input, consumedRanges);
  if (prioMatch) consumedRanges.push(prioMatch.range);

  const reminderRes = parseReminders(input, refDate, refTimeParts, consumedRanges);
  warnings.push(...reminderRes.warnings);
  unresolvedExpressions.push(...reminderRes.unresolvedExpressions);
  consumedRanges.push(...reminderRes.consumedRanges);

  const durMatch = parseDuration(input, consumedRanges);
  if (durMatch) consumedRanges.push(durMatch.range);

  const timeRes = parseTime(input, refDate, refTimeParts, consumedRanges);
  warnings.push(...timeRes.warnings);
  unresolvedExpressions.push(...timeRes.unresolvedExpressions);
  if (timeRes.dueTime) consumedRanges.push(timeRes.dueTime.range);

  // Recurrence runs BEFORE single-date parser so "every Monday" / "until Dec 31" aren't stolen
  const rawRecurrence = parseRecurrencePhraseInWeb(input, refDate, null);
  const recRes =
    rawRecurrence && !rawRecurrence.consumedRanges.some((r) => isBlocked(r, consumedRanges))
      ? rawRecurrence
      : null;
  if (recRes) {
    consumedRanges.push(...recRes.consumedRanges);
  }

  const dateRes = parseDates(input, refDate, dateOrder, consumedRanges);
  warnings.push(...dateRes.warnings);
  unresolvedExpressions.push(...dateRes.unresolvedExpressions);
  consumedRanges.push(...dateRes.consumedRanges);

  if (!description && dateRes.dateRangeNote) {
    description = dateRes.dateRangeNote.value;
  }

  const titleRes = extractTitle(input, consumedRanges);
  const parsedRecurrence = recRes ? {...recRes.recurrence} : null;
  if (parsedRecurrence && dateRes.dueDate) {
    parsedRecurrence.startDate = dateRes.dueDate.value;
  }

  const resolvedDueDate =
    dateRes.dueDate?.value ??
    timeRes.inferredDateFromOffset ??
    reminderRes.inferredDueDate ??
    parsedRecurrence?.startDate ??
    context.defaultDueDate ??
    null;

  const anchorDate = (resolvedDueDate ? parseYmd(resolvedDueDate) : null) ?? refDate;
  const parsedReminders: ParsedReminder[] = reminderRes.reminders.map((item) => {
    if (!item.pendingClockTime) {
      return item.reminder;
    }
    const {hour, minute} = item.pendingClockTime;
    const localDt = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate(),
      hour,
      minute,
      0,
    );
    return {
      ...item.reminder,
      triggerAt: toUtcIsoSeconds(localDt),
      label: `${toYmd(anchorDate)} at ${pad2(hour)}:${pad2(minute)}`,
    };
  });

  const remindersConf =
    parsedReminders.length > 0 ? Math.min(...parsedReminders.map((item) => item.confidence)) : null;

  const confidence: ParsedConfidence = {
    title: titleRes.confidence,
    dueDate:
      dateRes.dueDate?.confidence ??
      (resolvedDueDate &&
      (context.defaultDueDate || parsedRecurrence || reminderRes.inferredDueDate)
        ? 0.94
        : null),
    dueTime: timeRes.dueTime?.confidence ?? null,
    deadline: dateRes.deadline?.confidence ?? null,
    priority: prioMatch?.confidence ?? null,
    project: projRes.projectId?.confidence ?? null,
    section: projRes.sectionId?.confidence ?? null,
    labels: labelRes.confidence,
    duration: durMatch?.confidence ?? null,
    favorite: favMatch?.confidence ?? null,
    recurrence: parsedRecurrence?.confidence ?? null,
    reminders: remindersConf,
  };

  return {
    originalText,
    title: titleRes.title,
    description,
    dueDate: resolvedDueDate,
    dueTime: timeRes.dueTime?.value ?? null,
    deadline: dateRes.deadline?.value ?? null,
    priority: prioMatch?.value ?? null,
    projectId: projRes.projectId?.value ?? null,
    sectionId: projRes.sectionId?.value ?? null,
    labelIds: labelRes.labelIds,
    estimatedDuration: durMatch?.value ?? null,
    isFavorite: favMatch?.value ?? false,
    subtasks: subRes.subtasks,
    confidence,
    warnings,
    unresolvedExpressions,
    projectCandidates: projRes.projectCandidates,
    sectionCandidates: projRes.sectionCandidates,
    resolvedProjectName: projRes.resolvedProjectName,
    resolvedSectionName: projRes.resolvedSectionName,
    resolvedLabels: labelRes.resolvedLabels,
    recurrence: parsedRecurrence,
    reminders: parsedReminders,
  };
}

export function resolveReferencesInWeb(parsed: ParsedTask): ParsedTask {
  const refs = getWebNaturalLanguageReferences();
  const next: ParsedTask = {
    ...parsed,
    warnings: [...parsed.warnings],
    labelIds: [...parsed.labelIds],
  };

  if (next.projectId) {
    const project = refs.projects.find((p) => p.id === next.projectId);
    if (project) {
      next.resolvedProjectName = project.name;
    } else {
      next.warnings.push(
        'Selected project is unavailable or archived; cleared project assignment.',
      );
      next.projectId = null;
      next.resolvedProjectName = null;
      next.sectionId = null;
      next.resolvedSectionName = null;
    }
  } else {
    next.resolvedProjectName = null;
  }

  if (next.sectionId) {
    const section = refs.sections.find((s) => s.id === next.sectionId);
    if (section) {
      if (next.projectId === section.projectId) {
        next.resolvedSectionName = section.name;
      } else if (!next.projectId) {
        const parent = refs.projects.find((p) => p.id === section.projectId);
        if (parent) {
          next.projectId = parent.id;
          next.resolvedProjectName = parent.name;
          next.resolvedSectionName = section.name;
        } else {
          next.sectionId = null;
          next.resolvedSectionName = null;
        }
      } else {
        next.warnings.push(
          `Section "${section.name}" does not belong to the selected project and was cleared.`,
        );
        next.sectionId = null;
        next.resolvedSectionName = null;
      }
    } else {
      next.warnings.push('Selected section no longer exists and was cleared.');
      next.sectionId = null;
      next.resolvedSectionName = null;
    }
  } else {
    next.resolvedSectionName = null;
  }

  const validIds: string[] = [];
  const resolvedLabels: LabelCandidate[] = [];
  for (const id of next.labelIds) {
    const found = refs.labels.find((l) => l.id === id);
    if (found && !validIds.includes(found.id)) {
      validIds.push(found.id);
      resolvedLabels.push({id: found.id, name: found.name, color: found.color});
    }
  }
  next.labelIds = validIds;
  next.resolvedLabels = resolvedLabels;

  return next;
}

export function previewTaskUpdateInWeb(
  taskId: string,
  input: string,
  context: ParseContextInput = {},
): NaturalLanguageUpdatePreview {
  const task: Task = webTaskStorage.getTask(taskId);
  if (task.deletedAt !== null) {
    throw new Error('Cannot update a deleted task.');
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      taskId: task.id,
      originalText: input,
      proposedTitle: null,
      proposedDescription: undefined,
      proposedPriority: null,
      proposedDueDate: undefined,
      proposedDueTime: undefined,
      proposedDeadline: undefined,
      proposedEstimatedDuration: undefined,
      proposedIsFavorite: null,
      proposedProjectId: undefined,
      proposedSectionId: undefined,
      addLabelIds: [],
      removeLabelIds: [],
      changes: [],
      warnings: [
        "Enter an update command (e.g. 'Move this task to tomorrow' or 'Make this high priority').",
      ],
      unresolvedExpressions: [],
      projectCandidates: [],
      sectionCandidates: [],
    };
  }

  const refs = getWebNaturalLanguageReferences();
  const refDate =
    (context.referenceDate ? parseYmd(context.referenceDate) : null) ??
    parseYmd(getLocalTodayYmd()) ??
    new Date();
  const now = new Date();
  let refTimeParts = {hour: now.getHours(), minute: now.getMinutes()};
  if (context.referenceTime) {
    const tm = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(context.referenceTime.trim());
    if (tm) {
      refTimeParts = {hour: Number(tm[1]), minute: Number(tm[2])};
    }
  }

  const dateOrder: DateOrder = context.dateOrder ?? 'auto';
  const lower = trimmed.toLowerCase();
  const warnings: string[] = [];
  const unresolvedExpressions: string[] = [];
  const consumedRanges: TextRange[] = [];
  const changes: NaturalLanguageUpdateChange[] = [];

  const clearDueDate = lower.includes('clear due date') || lower.includes('remove due date');
  const clearDueTime = lower.includes('clear due time') || lower.includes('remove due time');
  const unfavorite = lower.includes('remove from favorites') || lower.includes('unfavorite');

  const favMatch = parseFavoritePhrase(input, consumedRanges);
  if (favMatch) consumedRanges.push(favMatch.range);

  const labelRes = parseLabels(input, refs.labels, consumedRanges);
  warnings.push(...labelRes.warnings);
  unresolvedExpressions.push(...labelRes.unresolvedExpressions);
  consumedRanges.push(...labelRes.consumedRanges);

  const projRes = parseProjectAndSection(
    input,
    refs.projects,
    refs.sections,
    null,
    null,
    consumedRanges,
  );
  warnings.push(...projRes.warnings);
  unresolvedExpressions.push(...projRes.unresolvedExpressions);
  consumedRanges.push(...projRes.consumedRanges);

  const prioMatch = parsePriority(input, consumedRanges);
  if (prioMatch) consumedRanges.push(prioMatch.range);

  const durMatch = parseDuration(input, consumedRanges);
  if (durMatch) consumedRanges.push(durMatch.range);

  const timeRes = parseTime(input, refDate, refTimeParts, consumedRanges);
  warnings.push(...timeRes.warnings);
  unresolvedExpressions.push(...timeRes.unresolvedExpressions);
  if (timeRes.dueTime) consumedRanges.push(timeRes.dueTime.range);

  const dateRes = parseDates(input, refDate, dateOrder, consumedRanges);
  warnings.push(...dateRes.warnings);
  unresolvedExpressions.push(...dateRes.unresolvedExpressions);
  consumedRanges.push(...dateRes.consumedRanges);

  let proposedTitle: string | null = null;
  for (const prefix of ['rename to ', 'rename task to ', 'change title to ']) {
    const pos = lower.indexOf(prefix);
    if (pos !== -1) {
      const nextTitle = input.slice(pos + prefix.length).trim();
      if (nextTitle && nextTitle !== task.title) {
        proposedTitle = nextTitle;
        changes.push({
          field: 'title',
          label: 'Title',
          previousValue: task.title,
          nextValue: nextTitle,
        });
      }
      break;
    }
  }

  let proposedDueDate: string | null | undefined;
  if (clearDueDate && task.dueDate !== null) {
    proposedDueDate = null;
    changes.push({
      field: 'dueDate',
      label: 'Due Date',
      previousValue: task.dueDate,
      nextValue: 'None',
    });
  } else if (dateRes.dueDate && task.dueDate !== dateRes.dueDate.value) {
    proposedDueDate = dateRes.dueDate.value;
    changes.push({
      field: 'dueDate',
      label: 'Due Date',
      previousValue: task.dueDate,
      nextValue: dateRes.dueDate.value,
    });
  } else if (
    !dateRes.dueDate &&
    timeRes.inferredDateFromOffset &&
    task.dueDate !== timeRes.inferredDateFromOffset
  ) {
    proposedDueDate = timeRes.inferredDateFromOffset;
    changes.push({
      field: 'dueDate',
      label: 'Due Date',
      previousValue: task.dueDate,
      nextValue: timeRes.inferredDateFromOffset,
    });
  }

  let proposedDueTime: string | null | undefined;
  if (clearDueTime && task.dueTime !== null) {
    proposedDueTime = null;
    changes.push({
      field: 'dueTime',
      label: 'Due Time',
      previousValue: task.dueTime,
      nextValue: 'None',
    });
  } else if (timeRes.dueTime && task.dueTime !== timeRes.dueTime.value) {
    proposedDueTime = timeRes.dueTime.value;
    changes.push({
      field: 'dueTime',
      label: 'Due Time',
      previousValue: task.dueTime,
      nextValue: timeRes.dueTime.value,
    });
  }

  let proposedDeadline: string | null | undefined;
  if (dateRes.deadline && task.deadline !== dateRes.deadline.value) {
    proposedDeadline = dateRes.deadline.value;
    changes.push({
      field: 'deadline',
      label: 'Deadline',
      previousValue: task.deadline,
      nextValue: dateRes.deadline.value,
    });
  }

  let proposedPriority: TaskPriority | null = null;
  if (prioMatch && task.priority !== prioMatch.value) {
    proposedPriority = prioMatch.value;
    changes.push({
      field: 'priority',
      label: 'Priority',
      previousValue: `P${task.priority}`,
      nextValue: `P${prioMatch.value}`,
    });
  }

  let proposedEstimatedDuration: number | null | undefined;
  if (durMatch && task.estimatedDuration !== durMatch.value) {
    proposedEstimatedDuration = durMatch.value;
    changes.push({
      field: 'estimatedDuration',
      label: 'Estimated Duration',
      previousValue: task.estimatedDuration !== null ? `${task.estimatedDuration}m` : null,
      nextValue: `${durMatch.value}m`,
    });
  }

  let proposedIsFavorite: boolean | null = null;
  if (unfavorite && task.isFavorite) {
    proposedIsFavorite = false;
    changes.push({
      field: 'isFavorite',
      label: 'Favorite',
      previousValue: 'Yes',
      nextValue: 'No',
    });
  } else if (favMatch && !task.isFavorite) {
    proposedIsFavorite = true;
    changes.push({
      field: 'isFavorite',
      label: 'Favorite',
      previousValue: 'No',
      nextValue: 'Yes',
    });
  }

  let proposedProjectId: string | null | undefined;
  if (lower.includes('move to inbox') || lower.includes('move this to inbox')) {
    if (task.projectId !== null) {
      const prevName = refs.projects.find((p) => p.id === task.projectId)?.name ?? 'Project';
      proposedProjectId = null;
      changes.push({
        field: 'projectId',
        label: 'Project',
        previousValue: prevName,
        nextValue: 'Inbox',
      });
    }
  } else if (projRes.projectId && task.projectId !== projRes.projectId.value) {
    const prevName = task.projectId
      ? (refs.projects.find((p) => p.id === task.projectId)?.name ?? 'Project')
      : 'Inbox';
    proposedProjectId = projRes.projectId.value;
    changes.push({
      field: 'projectId',
      label: 'Project',
      previousValue: prevName,
      nextValue: projRes.resolvedProjectName,
    });
  }

  let proposedSectionId: string | null | undefined;
  if (projRes.sectionId && task.sectionId !== projRes.sectionId.value) {
    const prevSec = task.sectionId
      ? (refs.sections.find((s) => s.id === task.sectionId)?.name ?? 'Section')
      : 'Unsectioned';
    proposedSectionId = projRes.sectionId.value;
    changes.push({
      field: 'sectionId',
      label: 'Section',
      previousValue: prevSec,
      nextValue: projRes.resolvedSectionName,
    });
  }

  const existingLabelIds = task.labels.map((l) => l.id);
  const addLabelIds = labelRes.labelIds.filter((id) => !existingLabelIds.includes(id));
  const removeLabelIds = labelRes.removeLabelIds.filter((id) => existingLabelIds.includes(id));

  if (addLabelIds.length > 0) {
    const names = addLabelIds
      .map((id) => refs.labels.find((l) => l.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    changes.push({
      field: 'addLabels',
      label: 'Add Labels',
      previousValue: null,
      nextValue: names.join(', '),
    });
  }

  if (removeLabelIds.length > 0) {
    const names = removeLabelIds
      .map((id) => refs.labels.find((l) => l.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    changes.push({
      field: 'removeLabels',
      label: 'Remove Labels',
      previousValue: names.join(', '),
      nextValue: 'Removed',
    });
  }

  if (changes.length === 0 && warnings.length === 0) {
    warnings.push(
      "No explicit update command was recognized. Try 'Move this task to tomorrow' or 'Make this high priority'.",
    );
  }

  return {
    taskId: task.id,
    originalText: input,
    proposedTitle,
    proposedDescription: undefined,
    proposedPriority,
    proposedDueDate,
    proposedDueTime,
    proposedDeadline,
    proposedEstimatedDuration,
    proposedIsFavorite,
    proposedProjectId,
    proposedSectionId,
    addLabelIds,
    removeLabelIds,
    changes,
    warnings,
    unresolvedExpressions,
    projectCandidates: projRes.projectCandidates,
    sectionCandidates: projRes.sectionCandidates,
  };
}

export function applyTaskUpdateInWeb(input: ApplyNaturalLanguageUpdateInput): Task {
  return webTaskStorage.updateTask({
    id: input.taskId,
    title: input.title,
    description: input.description,
    priority: input.priority,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
    deadline: input.deadline,
    estimatedDuration: input.estimatedDuration,
    isFavorite: input.isFavorite,
    projectId: input.projectId,
    sectionId: input.sectionId,
    labelIds: input.labelIds,
  });
}
