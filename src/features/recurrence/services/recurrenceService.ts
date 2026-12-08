import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webRecurrenceStorage} from '@/features/recurrence/services/webRecurrenceStorage';
import type {
  CreateRecurrenceRuleInput,
  CreateRecurrenceRuleResponse,
  DeleteOccurrenceInput,
  EditOccurrenceInput,
  GenerationResult,
  RecurrencePreviewRequest,
  RecurrencePreviewResponse,
  RecurrenceRule,
  RescheduleOccurrenceInput,
  SeriesOccurrencesResponse,
  UpdateRecurrenceRuleInput,
} from '@/features/recurrence/types/recurrence';
import type {Task} from '@/features/tasks/types/task';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

export const recurrenceService = {
  async createRecurrenceRule(
    input: CreateRecurrenceRuleInput,
  ): Promise<CreateRecurrenceRuleResponse> {
    const payload: CreateRecurrenceRuleInput = {
      ...input,
      todayDate: input.todayDate ?? getLocalTodayYmd(),
    };
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.createRecurrenceRule(payload);
    }
    return invoke<CreateRecurrenceRuleResponse>('create_recurrence_rule', {input: payload});
  },

  async updateRecurrenceRule(input: UpdateRecurrenceRuleInput): Promise<RecurrenceRule> {
    const payload: UpdateRecurrenceRuleInput = {
      ...input,
      todayDate: input.todayDate ?? getLocalTodayYmd(),
    };
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.updateRecurrenceRule(payload);
    }
    return invoke<RecurrenceRule>('update_recurrence_rule', {input: payload});
  },

  async getRecurrenceRule(ruleId: string): Promise<RecurrenceRule> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.getRecurrenceRule(ruleId);
    }
    return invoke<RecurrenceRule>('get_recurrence_rule', {ruleId});
  },

  async listRecurrenceRules(includeInactive: boolean = true): Promise<RecurrenceRule[]> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.listRecurrenceRules(includeInactive);
    }
    return invoke<RecurrenceRule[]>('list_recurrence_rules', {includeInactive});
  },

  async previewRecurrenceDates(
    request: RecurrencePreviewRequest,
  ): Promise<RecurrencePreviewResponse> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.previewRecurrenceDates(request);
    }
    return invoke<RecurrencePreviewResponse>('preview_recurrence_dates', {request});
  },

  async generateOccurrences(
    todayDate: string = getLocalTodayYmd(),
    windowDays?: number,
  ): Promise<GenerationResult> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.generateOccurrences(todayDate, windowDays);
    }
    return invoke<GenerationResult>('generate_recurrence_occurrences', {todayDate, windowDays});
  },

  async getSeriesOccurrences(
    ruleId: string,
    options: {todayDate?: string; limit?: number; offset?: number} = {},
  ): Promise<SeriesOccurrencesResponse> {
    const todayDate = options.todayDate ?? getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.getSeriesOccurrences(
        ruleId,
        todayDate,
        options.limit,
        options.offset,
      );
    }
    return invoke<SeriesOccurrencesResponse>('get_series_occurrences', {
      ruleId,
      todayDate,
      limit: options.limit,
      offset: options.offset,
    });
  },

  async completeOccurrence(taskId: string, todayDate: string = getLocalTodayYmd()): Promise<Task> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.completeOccurrence(taskId, todayDate);
    }
    return invoke<Task>('complete_recurrence_occurrence', {taskId, todayDate});
  },

  async editOccurrence(input: EditOccurrenceInput): Promise<Task> {
    const payload: EditOccurrenceInput = {
      ...input,
      todayDate: input.todayDate ?? getLocalTodayYmd(),
    };
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.editOccurrence(payload);
    }
    return invoke<Task>('edit_recurrence_occurrence', {input: payload});
  },

  async deleteOccurrence(input: DeleteOccurrenceInput): Promise<void> {
    if (!isTauriRuntime()) {
      webRecurrenceStorage.deleteOccurrence(input);
      return;
    }
    return invoke<void>('delete_recurrence_occurrence', {input});
  },

  async pauseSeries(ruleId: string): Promise<RecurrenceRule> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.pauseSeries(ruleId);
    }
    return invoke<RecurrenceRule>('pause_recurrence_series', {ruleId});
  },

  async resumeSeries(
    ruleId: string,
    todayDate: string = getLocalTodayYmd(),
  ): Promise<RecurrenceRule> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.resumeSeries(ruleId, todayDate);
    }
    return invoke<RecurrenceRule>('resume_recurrence_series', {ruleId, todayDate});
  },

  async stopSeries(
    ruleId: string,
    deleteFutureUncompleted: boolean = false,
    todayDate: string = getLocalTodayYmd(),
  ): Promise<RecurrenceRule> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.stopSeries(ruleId, deleteFutureUncompleted, todayDate);
    }
    return invoke<RecurrenceRule>('stop_recurrence_series', {
      ruleId,
      deleteFutureUncompleted,
      todayDate,
    });
  },

  async skipOccurrence(taskId: string, todayDate: string = getLocalTodayYmd()): Promise<void> {
    if (!isTauriRuntime()) {
      webRecurrenceStorage.skipOccurrence(taskId, todayDate);
      return;
    }
    return invoke<void>('skip_recurrence_occurrence', {taskId, todayDate});
  },

  async rescheduleOccurrence(input: RescheduleOccurrenceInput): Promise<Task> {
    if (!isTauriRuntime()) {
      return webRecurrenceStorage.rescheduleOccurrence(input);
    }
    return invoke<Task>('reschedule_recurrence_occurrence', {input});
  },
};
