import type {FilterConditionNode, FilterDefinition} from '@/features/filters/types/filter';
import type {Label} from '@/features/labels/types/label';
import type {Project, Section} from '@/features/projects/types/project';
import type {
  DateCondition,
  DurationCondition,
  DurationOperator,
  ParsedSearchQuery,
  SearchCondition,
} from '@/features/search/types/search';
import {addDaysToYmdString, getStartOfWeekYmd} from '@/features/tasks/utils/taskValidation';

type Token =
  | {type: 'lparen'}
  | {type: 'rparen'}
  | {type: 'and'}
  | {type: 'or'}
  | {type: 'not'}
  | {type: 'term'; text: string; quoted: boolean; negated: boolean}
  | {type: 'operator'; name: string; value: string; negated: boolean};

export function validateYmdString(raw: string): string {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid calendar date '${trimmed}'. Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    throw new Error(`Invalid calendar date '${trimmed}'.`);
  }
  return trimmed;
}

export function parsePriorityValue(raw: string): number {
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case 'p1':
    case '1':
    case 'urgent':
      return 1;
    case 'p2':
    case '2':
    case 'high':
      return 2;
    case 'p3':
    case '3':
    case 'medium':
      return 3;
    case 'p4':
    case '4':
    case 'low':
    case 'none':
      return 4;
    default:
      throw new Error(
        `Invalid priority '${raw}'. Expected p1, p2, p3, p4 (or urgent, high, medium, low).`,
      );
  }
}

export function parseStatusValue(raw: string): 'active' | 'completed' | 'overdue' | 'archived' {
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case 'active':
    case 'todo':
    case 'open':
    case 'incomplete':
      return 'active';
    case 'completed':
    case 'complete':
    case 'done':
      return 'completed';
    case 'overdue':
      return 'overdue';
    case 'archived':
      return 'archived';
    default:
      throw new Error(`Invalid status '${raw}'. Expected active, completed, overdue, or archived.`);
  }
}

export function parseBoolValue(operator: string, raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  if (['true', 'yes', '1'].includes(normalized)) return true;
  if (['false', 'no', '0'].includes(normalized)) return false;
  throw new Error(`Invalid boolean value '${raw}' for '${operator}:'. Expected true or false.`);
}

export function parseDurationMinutes(expr: string): number {
  const clean = expr.trim().toLowerCase().replace(/\s+/g, '');
  if (!clean) {
    throw new Error('Duration expression cannot be empty.');
  }
  if (/^\d+$/.test(clean)) {
    const mins = Number(clean);
    if (mins < 0 || mins > 100800) {
      throw new Error('Duration minutes must be between 0 and 100800.');
    }
    return mins;
  }

  let total = 0;
  let i = 0;
  let consumedUnit = false;
  while (i < clean.length) {
    const numMatch = /^\d+/.exec(clean.slice(i));
    if (!numMatch) {
      throw new Error(`Invalid duration '${expr}'. Expected formats like 30m, 2h, 1h30m, >60m.`);
    }
    const val = Number(numMatch[0]);
    i += numMatch[0].length;
    if (i >= clean.length) {
      if (!consumedUnit) {
        throw new Error(`Invalid duration '${expr}'.`);
      }
      total += val;
      break;
    }
    const unitMatch = /^[a-z]+/.exec(clean.slice(i));
    if (!unitMatch) {
      throw new Error(`Invalid duration unit in '${expr}'.`);
    }
    const unit = unitMatch[0];
    i += unit.length;
    let multiplier = 1;
    if (['h', 'hr', 'hrs', 'hour', 'hours'].includes(unit)) {
      multiplier = 60;
    } else if (!['m', 'min', 'mins', 'minute', 'minutes'].includes(unit)) {
      throw new Error(
        `Unknown duration unit '${unit}' in '${expr}'. Use 'm' (minutes) or 'h' (hours).`,
      );
    }
    consumedUnit = true;
    total += val * multiplier;
  }

  if (total < 0 || total > 100800) {
    throw new Error('Duration must be between 0 and 100800 minutes.');
  }
  return total;
}

export function parseDurationCondition(raw: string): DurationCondition {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    throw new Error("Operator 'duration:' requires a value such as >30m or <2h.");
  }
  let op: DurationOperator = 'eq';
  let expr = trimmed;
  if (trimmed.startsWith('>=')) {
    op = 'gte';
    expr = trimmed.slice(2);
  } else if (trimmed.startsWith('<=')) {
    op = 'lte';
    expr = trimmed.slice(2);
  } else if (trimmed.startsWith('>')) {
    op = 'gt';
    expr = trimmed.slice(1);
  } else if (trimmed.startsWith('<')) {
    op = 'lt';
    expr = trimmed.slice(1);
  } else if (trimmed.startsWith('=')) {
    op = 'eq';
    expr = trimmed.slice(1);
  }
  return {op, minutes: parseDurationMinutes(expr)};
}

export function parseDateCondition(operator: string, raw: string): DateCondition {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Operator '${operator}:' requires a date value.`);
  }
  const lower = trimmed.toLowerCase();
  switch (lower) {
    case 'today':
      return {type: 'today'};
    case 'tomorrow':
      return {type: 'tomorrow'};
    case 'yesterday':
      return {type: 'yesterday'};
    case 'overdue':
      if (operator === 'due') return {type: 'overdue'};
      throw new Error(`'overdue' is only supported for 'due:' (not '${operator}:').`);
    case 'thisweek':
    case 'this_week':
    case 'this-week':
      return {type: 'this_week'};
    case 'nextweek':
    case 'next_week':
    case 'next-week':
      return {type: 'next_week'};
    case 'thismonth':
    case 'this_month':
    case 'this-month':
      return {type: 'this_month'};
    case 'nextmonth':
    case 'next_month':
    case 'next-month':
      return {type: 'next_month'};
    case 'next7days':
    case 'next_7_days':
    case 'next-7-days':
      return {type: 'next_days', days: 7};
    case 'none':
    case 'unscheduled':
      return {type: 'none'};
    default:
      break;
  }

  const overdueMatch = /^overdue>(=?)\s*(\d+)d?$/.exec(lower);
  if (overdueMatch) {
    const rawDays = Number(overdueMatch[2]);
    if (rawDays < 0 || rawDays > 3650) {
      throw new Error('Overdue day threshold must be between 0 and 3650.');
    }
    const adjusted = overdueMatch[1] === '=' ? Math.max(0, rawDays - 1) : rawDays;
    return {type: 'overdue_more_than_days', days: adjusted};
  }
  if (lower.startsWith('overdue>')) {
    throw new Error(`Invalid overdue day threshold '${trimmed}'. Example: due:overdue>3d`);
  }

  const nextDaysMatch = /^next[_-]?(\d+)days$/.exec(lower);
  if (nextDaysMatch) {
    const days = Number(nextDaysMatch[1]);
    if (days >= 1 && days <= 365) {
      return {type: 'next_days', days};
    }
  }

  if (trimmed.includes('..')) {
    const [startRaw, endRaw] = trimmed.split('..', 2);
    const start = validateYmdString(startRaw);
    const end = validateYmdString(endRaw);
    if (start > end) {
      throw new Error(`Date range start '${start}' cannot be after end '${end}'.`);
    }
    return {type: 'range', start, end};
  }

  if (trimmed.startsWith('<')) {
    return {type: 'before', date: validateYmdString(trimmed.slice(1))};
  }
  if (trimmed.startsWith('>')) {
    return {type: 'after', date: validateYmdString(trimmed.slice(1))};
  }

  try {
    return {type: 'exact', date: validateYmdString(trimmed)};
  } catch {
    throw new Error(
      `Invalid date value '${trimmed}' for '${operator}:'. Expected today, tomorrow, yesterday, thisweek, nextweek, thismonth, next7days, none, overdue, overdue>3d, or YYYY-MM-DD.`,
    );
  }
}

export function resolveDateBounds(
  condition: DateCondition,
  todayYmd: string,
):
  | {kind: 'null'}
  | {kind: 'eq'; date: string}
  | {kind: 'lt'; date: string}
  | {kind: 'gt'; date: string}
  | {kind: 'overdue_before'; cutoff: string}
  | {kind: 'between'; start: string; end: string} {
  switch (condition.type) {
    case 'today':
      return {kind: 'eq', date: todayYmd};
    case 'tomorrow':
      return {kind: 'eq', date: addDaysToYmdString(todayYmd, 1)};
    case 'yesterday':
      return {kind: 'eq', date: addDaysToYmdString(todayYmd, -1)};
    case 'overdue':
      return {kind: 'overdue_before', cutoff: todayYmd};
    case 'overdue_more_than_days':
      return {kind: 'overdue_before', cutoff: addDaysToYmdString(todayYmd, -condition.days)};
    case 'this_week': {
      const start = getStartOfWeekYmd(todayYmd);
      return {kind: 'between', start, end: addDaysToYmdString(start, 6)};
    }
    case 'next_week': {
      const start = addDaysToYmdString(getStartOfWeekYmd(todayYmd), 7);
      return {kind: 'between', start, end: addDaysToYmdString(start, 6)};
    }
    case 'this_month': {
      const [y, m] = todayYmd.split('-').map(Number);
      const start = `${y}-${String(m).padStart(2, '0')}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return {kind: 'between', start, end};
    }
    case 'next_month': {
      const [y, m] = todayYmd.split('-').map(Number);
      const nmYear = m === 12 ? y + 1 : y;
      const nmMonth = m === 12 ? 1 : m + 1;
      const start = `${nmYear}-${String(nmMonth).padStart(2, '0')}-01`;
      const lastDay = new Date(nmYear, nmMonth, 0).getDate();
      const end = `${nmYear}-${String(nmMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return {kind: 'between', start, end};
    }
    case 'next_days':
      return {
        kind: 'between',
        start: todayYmd,
        end: addDaysToYmdString(todayYmd, condition.days),
      };
    case 'none':
      return {kind: 'null'};
    case 'exact':
      return {kind: 'eq', date: condition.date};
    case 'before':
      return {kind: 'lt', date: condition.date};
    case 'after':
      return {kind: 'gt', date: condition.date};
    case 'range':
      return {kind: 'between', start: condition.start, end: condition.end};
  }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({type: 'lparen'});
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({type: 'rparen'});
      i += 1;
      continue;
    }
    if (ch === '"') {
      i += 1;
      const start = i;
      while (i < len && input[i] !== '"') i += 1;
      if (i >= len) {
        throw new Error("Unclosed quote '\"' in search query.");
      }
      const text = input.slice(start, i);
      i += 1;
      if (text.trim()) {
        tokens.push({type: 'term', text, quoted: true, negated: false});
      }
      continue;
    }

    let negated = false;
    if (ch === '-' && i + 1 < len && !/\s/.test(input[i + 1]) && input[i + 1] !== ')') {
      negated = true;
      i += 1;
      if (input[i] === '"') {
        i += 1;
        const start = i;
        while (i < len && input[i] !== '"') i += 1;
        if (i >= len) {
          throw new Error("Unclosed quote '\"' in search query.");
        }
        const text = input.slice(start, i);
        i += 1;
        if (text.trim()) {
          tokens.push({type: 'term', text, quoted: true, negated: true});
        }
        continue;
      }
    }

    const wordStart = i;
    let rawWord = '';
    let handledQuotedOperator = false;
    while (i < len && !/\s/.test(input[i]) && input[i] !== '(' && input[i] !== ')') {
      if (input[i] === ':' && i + 1 < len && input[i + 1] === '"') {
        const opName = rawWord;
        i += 2;
        const valStart = i;
        while (i < len && input[i] !== '"') i += 1;
        if (i >= len) {
          throw new Error("Unclosed quote '\"' in operator value.");
        }
        const val = input.slice(valStart, i);
        i += 1;
        tokens.push({type: 'operator', name: opName, value: val, negated});
        handledQuotedOperator = true;
        break;
      } else if (input[i] === '"') {
        break;
      } else {
        rawWord += input[i];
        i += 1;
      }
    }

    if (handledQuotedOperator) {
      continue;
    }
    if (!rawWord) {
      if (i === wordStart) i += 1;
      continue;
    }

    if (!negated) {
      if (rawWord === 'AND') {
        tokens.push({type: 'and'});
        continue;
      }
      if (rawWord === 'OR') {
        tokens.push({type: 'or'});
        continue;
      }
      if (rawWord === 'NOT') {
        tokens.push({type: 'not'});
        continue;
      }
    }

    const colonIdx = rawWord.indexOf(':');
    if (colonIdx > 0) {
      const opRaw = rawWord.slice(0, colonIdx);
      const valRaw = rawWord.slice(colonIdx + 1);
      if (
        /^[a-zA-Z_]+$/.test(opRaw) &&
        opRaw.toLowerCase() !== 'http' &&
        opRaw.toLowerCase() !== 'https'
      ) {
        tokens.push({type: 'operator', name: opRaw, value: valRaw, negated});
        continue;
      }
    }

    tokens.push({type: 'term', text: rawWord, quoted: false, negated});
  }

  return tokens;
}

function validateAstLimits(node: SearchCondition, depth = 1, state = {count: 0}): void {
  if (depth > 12) {
    throw new Error('Search query nesting is too deep (maximum 12 levels).');
  }
  state.count += 1;
  if (state.count > 80) {
    throw new Error('Search query contains too many conditions (maximum 80).');
  }
  if (node.kind === 'and' || node.kind === 'or') {
    for (const child of node.value) {
      validateAstLimits(child, depth + 1, state);
    }
  } else if (node.kind === 'not') {
    validateAstLimits(node.value, depth + 1, state);
  }
}

function collectHighlightTerms(node: SearchCondition, negated: boolean, out: string[]): void {
  if (node.kind === 'text' || node.kind === 'phrase') {
    if (
      !negated &&
      node.value.trim() &&
      !out.some((item) => item.toLowerCase() === node.value.toLowerCase())
    ) {
      out.push(node.value);
    }
    return;
  }
  if (node.kind === 'not') {
    collectHighlightTerms(node.value, true, out);
    return;
  }
  if (node.kind === 'and' || node.kind === 'or') {
    for (const item of node.value) {
      collectHighlightTerms(item, negated, out);
    }
  }
}

export function parseSearchQuery(rawQuery: string, useAdvancedSyntax = true): ParsedSearchQuery {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return {
      rawQuery,
      normalizedQuery: '',
      isValid: true,
      error: null,
      warnings: [],
      highlightTerms: [],
      operatorsDetected: [],
      ast: null,
    };
  }

  if (!useAdvancedSyntax) {
    const words = trimmed.split(/\s+/).filter(Boolean);
    const ast: SearchCondition | null =
      words.length === 1
        ? {kind: 'text', value: words[0]}
        : words.length > 1
          ? {kind: 'and', value: words.map((w) => ({kind: 'text', value: w}))}
          : null;
    return {
      rawQuery,
      normalizedQuery: trimmed,
      isValid: true,
      error: null,
      warnings: [],
      highlightTerms: words,
      operatorsDetected: [],
      ast,
    };
  }

  let tokens: Token[];
  try {
    tokens = tokenize(trimmed);
  } catch (err) {
    return {
      rawQuery,
      normalizedQuery: trimmed,
      isValid: false,
      error: err instanceof Error ? err.message : 'Invalid search query.',
      warnings: [],
      highlightTerms: [],
      operatorsDetected: [],
      ast: null,
    };
  }

  if (tokens.length === 0) {
    return {
      rawQuery,
      normalizedQuery: '',
      isValid: true,
      error: null,
      warnings: [],
      highlightTerms: [],
      operatorsDetected: [],
      ast: null,
    };
  }

  let pos = 0;
  const operators = new Set<string>();
  const peek = (): Token | undefined => tokens[pos];
  const next = (): Token | undefined => {
    const t = tokens[pos];
    if (t) pos += 1;
    return t;
  };

  function buildOperatorCondition(name: string, value: string): SearchCondition {
    const op = name.toLowerCase();
    const val = value.trim();
    if (!val) {
      throw new Error(`Operator '${op}:' requires a value.`);
    }
    switch (op) {
      case 'priority':
      case 'p':
        operators.add('priority');
        return {kind: 'priority', value: parsePriorityValue(val)};
      case 'status':
      case 'is':
        operators.add('status');
        return {kind: 'status', value: parseStatusValue(val)};
      case 'due':
        operators.add('due');
        return {kind: 'due_date', value: parseDateCondition('due', val)};
      case 'project':
        operators.add('project');
        return {kind: 'project', value: val};
      case 'section':
        operators.add('section');
        return {kind: 'section', value: val};
      case 'label':
      case 'tag':
        operators.add('label');
        return {kind: 'label', value: val.replace(/^[@#]+/, '')};
      case 'recurring':
        operators.add('recurring');
        return {kind: 'recurring', value: parseBoolValue('recurring', val)};
      case 'has': {
        operators.add('has');
        const lower = val.toLowerCase();
        if (lower === 'reminder' || lower === 'reminders') {
          return {kind: 'has_reminder', value: true};
        }
        if (['no-reminder', 'no_reminder', 'noreminder', 'none'].includes(lower)) {
          return {kind: 'has_reminder', value: false};
        }
        throw new Error(`Invalid value '${val}' for 'has:'. Expected 'reminder' or 'no-reminder'.`);
      }
      case 'favorite':
      case 'fav':
        operators.add('favorite');
        return {kind: 'favorite', value: parseBoolValue('favorite', val)};
      case 'duration':
        operators.add('duration');
        return {kind: 'duration', value: parseDurationCondition(val)};
      case 'created':
        operators.add('created');
        return {kind: 'created', value: parseDateCondition('created', val)};
      case 'completed':
        operators.add('completed');
        return {kind: 'completed', value: parseDateCondition('completed', val)};
      default:
        throw new Error(
          `Unknown search operator '${name}:'. Supported operators: priority, status, due, project, section, label, recurring, has, favorite, duration, created, completed.`,
        );
    }
  }

  function parseExpression(): SearchCondition {
    return parseOr();
  }

  function parseOr(): SearchCondition {
    const items: SearchCondition[] = [parseAnd()];
    while (peek()?.type === 'or') {
      next();
      const upcoming = peek();
      if (
        !upcoming ||
        upcoming.type === 'rparen' ||
        upcoming.type === 'or' ||
        upcoming.type === 'and'
      ) {
        throw new Error("Expected a search condition after 'OR'.");
      }
      items.push(parseAnd());
    }
    return items.length === 1 ? items[0] : {kind: 'or', value: items};
  }

  function parseAnd(): SearchCondition {
    const items: SearchCondition[] = [parseNot()];
    while (true) {
      const upcoming = peek();
      if (upcoming?.type === 'and') {
        next();
        const afterAnd = peek();
        if (
          !afterAnd ||
          afterAnd.type === 'rparen' ||
          afterAnd.type === 'and' ||
          afterAnd.type === 'or'
        ) {
          throw new Error("Expected a search condition after 'AND'.");
        }
        items.push(parseNot());
      } else if (
        upcoming &&
        (upcoming.type === 'not' ||
          upcoming.type === 'lparen' ||
          upcoming.type === 'term' ||
          upcoming.type === 'operator')
      ) {
        items.push(parseNot());
      } else {
        break;
      }
    }
    return items.length === 1 ? items[0] : {kind: 'and', value: items};
  }

  function parseNot(): SearchCondition {
    if (peek()?.type === 'not') {
      next();
      const upcoming = peek();
      if (
        !upcoming ||
        upcoming.type === 'rparen' ||
        upcoming.type === 'and' ||
        upcoming.type === 'or'
      ) {
        throw new Error("Expected a search condition after 'NOT'.");
      }
      return {kind: 'not', value: parseNot()};
    }
    return parsePrimary();
  }

  function parsePrimary(): SearchCondition {
    const tok = next();
    if (!tok) {
      throw new Error('Unexpected end of search query.');
    }
    if (tok.type === 'lparen') {
      if (peek()?.type === 'rparen') {
        throw new Error("Empty parentheses '()' are not allowed in search queries.");
      }
      if (!peek()) {
        throw new Error("Unmatched opening parenthesis '(' in search query.");
      }
      const inner = parseExpression();
      if (next()?.type !== 'rparen') {
        throw new Error("Unmatched opening parenthesis '(' in search query.");
      }
      return inner;
    }
    if (tok.type === 'rparen') {
      throw new Error("Unmatched closing parenthesis ')' in search query.");
    }
    if (tok.type === 'and') {
      throw new Error("Unexpected 'AND' without a preceding condition.");
    }
    if (tok.type === 'or') {
      throw new Error("Unexpected 'OR' without a preceding condition.");
    }
    if (tok.type === 'not') {
      throw new Error("Unexpected 'NOT'.");
    }
    if (tok.type === 'term') {
      if (tok.negated) return {kind: 'exclude_text', value: tok.text};
      return tok.quoted ? {kind: 'phrase', value: tok.text} : {kind: 'text', value: tok.text};
    }
    const cond = buildOperatorCondition(tok.name, tok.value);
    return tok.negated ? {kind: 'not', value: cond} : cond;
  }

  try {
    const ast = parseExpression();
    const trailing = peek();
    if (trailing) {
      throw new Error(
        trailing.type === 'rparen'
          ? "Unmatched closing parenthesis ')' in search query."
          : 'Unexpected trailing token in search query.',
      );
    }
    validateAstLimits(ast);
    const highlightTerms: string[] = [];
    collectHighlightTerms(ast, false, highlightTerms);

    return {
      rawQuery,
      normalizedQuery: trimmed,
      isValid: true,
      error: null,
      warnings: [],
      highlightTerms,
      operatorsDetected: Array.from(operators).sort(),
      ast,
    };
  } catch (err) {
    return {
      rawQuery,
      normalizedQuery: trimmed,
      isValid: false,
      error: err instanceof Error ? err.message : 'Invalid search query.',
      warnings: [],
      highlightTerms: [],
      operatorsDetected: [],
      ast: null,
    };
  }
}

function dateConditionToFilterNode(
  id: string,
  field: 'due_date' | 'created_date' | 'completed_date',
  cond: DateCondition,
  negate = false,
): FilterConditionNode {
  switch (cond.type) {
    case 'none':
      return {kind: 'condition', id, field, operator: 'is_empty', value: null, negate};
    case 'overdue_more_than_days':
      return {
        kind: 'condition',
        id,
        field,
        operator: 'overdue_gt_days',
        value: cond.days,
        negate,
      };
    case 'before':
      return {kind: 'condition', id, field, operator: 'before', value: cond.date, negate};
    case 'after':
      return {kind: 'condition', id, field, operator: 'after', value: cond.date, negate};
    case 'range':
      return {
        kind: 'condition',
        id,
        field,
        operator: 'between',
        value: {start: cond.start, end: cond.end},
        negate,
      };
    case 'exact':
      return {kind: 'condition', id, field, operator: 'is', value: cond.date, negate};
    default:
      return {kind: 'condition', id, field, operator: 'is', value: cond.type, negate};
  }
}

export function convertSearchAstToFilterDefinition(
  parsed: ParsedSearchQuery,
  projects: Project[],
  sections: Section[],
  labels: Label[],
): FilterDefinition {
  let seq = 0;
  const nextId = () => {
    seq += 1;
    return `saved-cond-${seq}`;
  };

  function convertNode(node: SearchCondition, negate = false): FilterConditionNode {
    switch (node.kind) {
      case 'text':
      case 'phrase':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'keyword',
          operator: negate ? 'not_contains' : 'contains',
          value: node.value,
        };
      case 'exclude_text':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'keyword',
          operator: negate ? 'contains' : 'not_contains',
          value: node.value,
        };
      case 'priority':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'priority',
          operator: negate ? 'is_not' : 'is',
          value: node.value,
        };
      case 'status':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'status',
          operator: negate ? 'is_not' : 'is',
          value: node.value,
        };
      case 'due_date':
        return dateConditionToFilterNode(nextId(), 'due_date', node.value, negate);
      case 'created':
        return dateConditionToFilterNode(nextId(), 'created_date', node.value, negate);
      case 'completed':
        return dateConditionToFilterNode(nextId(), 'completed_date', node.value, negate);
      case 'project': {
        const lower = node.value.trim().toLowerCase();
        if (lower === 'inbox' || lower === 'none') {
          return {
            kind: 'condition',
            id: nextId(),
            field: 'project',
            operator: 'is_empty',
            value: null,
            negate,
          };
        }
        const matched =
          projects.find((p) => !p.deletedAt && p.name.toLowerCase() === lower) ??
          projects.find((p) => !p.deletedAt && p.name.toLowerCase().includes(lower));
        return {
          kind: 'condition',
          id: nextId(),
          field: 'project',
          operator: negate ? 'is_not' : 'is',
          value: matched ? matched.id : '__unmatched__',
        };
      }
      case 'section': {
        const lower = node.value.trim().toLowerCase();
        if (lower === 'none' || lower === 'unsectioned') {
          return {
            kind: 'condition',
            id: nextId(),
            field: 'section',
            operator: 'is_empty',
            value: null,
            negate,
          };
        }
        const matched =
          sections.find((s) => s.name.toLowerCase() === lower) ??
          sections.find((s) => s.name.toLowerCase().includes(lower));
        return {
          kind: 'condition',
          id: nextId(),
          field: 'section',
          operator: negate ? 'is_not' : 'is',
          value: matched ? matched.id : node.value,
        };
      }
      case 'label': {
        const lower = node.value.trim().toLowerCase();
        if (lower === 'none') {
          return {
            kind: 'condition',
            id: nextId(),
            field: 'label',
            operator: 'is_empty',
            value: null,
            negate,
          };
        }
        const matched =
          labels.find((l) => l.name.toLowerCase() === lower) ??
          labels.find((l) => l.name.toLowerCase().includes(lower));
        return {
          kind: 'condition',
          id: nextId(),
          field: 'label',
          operator: negate ? 'not_has' : 'has',
          value: matched ? matched.id : node.value,
        };
      }
      case 'recurring':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'recurring',
          operator: 'is',
          value: negate ? !node.value : node.value,
        };
      case 'has_reminder':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'reminder',
          operator: (negate ? !node.value : node.value) ? 'has_active' : 'none',
          value: null,
        };
      case 'favorite':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'favorite',
          operator: 'is',
          value: negate ? !node.value : node.value,
        };
      case 'duration':
        return {
          kind: 'condition',
          id: nextId(),
          field: 'duration',
          operator: node.value.op,
          value: node.value.minutes,
          negate,
        };
      case 'not':
        return convertNode(node.value, !negate);
      case 'and':
        return {
          kind: 'group',
          id: nextId(),
          logic: 'all',
          conditions: node.value.map((child) => convertNode(child, false)),
        };
      case 'or':
        return {
          kind: 'group',
          id: nextId(),
          logic: 'any',
          conditions: node.value.map((child) => convertNode(child, false)),
        };
    }
  }

  if (!parsed.ast) {
    return {version: 1, logic: 'all', conditions: []};
  }

  const root = convertNode(parsed.ast);
  if (root.kind === 'group') {
    return {
      version: 1,
      logic: root.logic,
      conditions: root.conditions,
    };
  }
  return {
    version: 1,
    logic: 'all',
    conditions: [root],
  };
}
