import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import type {Task} from '@/features/tasks/types/task';
import type {
  ApplyNaturalLanguageUpdateInput,
  DateOrder,
  NaturalLanguageUpdatePreview,
  ParseContextInput,
  ParsedTask,
} from '@/features/tasks/types/parsedTask';
import {
  applyTaskUpdateInWeb,
  parseTaskInWeb,
  previewTaskUpdateInWeb,
  resolveReferencesInWeb,
} from '@/features/tasks/services/webNaturalLanguageParser';

export function detectLocaleDateOrder(): DateOrder {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(new Date(2026, 11, 20));
    const first = parts.find((p) => p.type === 'month' || p.type === 'day');
    if (first?.type === 'month') {
      return 'month_first';
    }
    if (first?.type === 'day') {
      return 'day_first';
    }
  } catch {
    // ignore locale inspection errors
  }
  return 'auto';
}

export const naturalLanguageService = {
  async parseTask(input: string, context?: ParseContextInput): Promise<ParsedTask> {
    const normalizedCtx: ParseContextInput = {
      dateOrder: detectLocaleDateOrder(),
      ...context,
    };
    if (!isTauriRuntime()) {
      return parseTaskInWeb(input, normalizedCtx);
    }
    return invoke<ParsedTask>('parse_natural_language_task', {
      input,
      context: normalizedCtx,
    });
  },

  async previewTask(input: string, context?: ParseContextInput): Promise<ParsedTask> {
    const normalizedCtx: ParseContextInput = {
      dateOrder: detectLocaleDateOrder(),
      ...context,
    };
    if (!isTauriRuntime()) {
      return resolveReferencesInWeb(parseTaskInWeb(input, normalizedCtx));
    }
    return invoke<ParsedTask>('preview_natural_language_task', {
      input,
      context: normalizedCtx,
    });
  },

  async resolveReferences(parsed: ParsedTask): Promise<ParsedTask> {
    if (!isTauriRuntime()) {
      return resolveReferencesInWeb(parsed);
    }
    return invoke<ParsedTask>('resolve_natural_language_references', {parsed});
  },

  async previewUpdate(
    taskId: string,
    input: string,
    context?: ParseContextInput,
  ): Promise<NaturalLanguageUpdatePreview> {
    const normalizedCtx: ParseContextInput = {
      dateOrder: detectLocaleDateOrder(),
      ...context,
    };
    if (!isTauriRuntime()) {
      return previewTaskUpdateInWeb(taskId, input, normalizedCtx);
    }
    return invoke<NaturalLanguageUpdatePreview>('preview_natural_language_update', {
      taskId,
      input,
      context: normalizedCtx,
    });
  },

  async applyUpdate(input: ApplyNaturalLanguageUpdateInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return applyTaskUpdateInWeb(input);
    }
    return invoke<Task>('apply_natural_language_update', {input});
  },
};
