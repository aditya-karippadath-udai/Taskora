import {invoke} from '@tauri-apps/api/core';
import {
  validateFilterDefinition,
  webFilterStorage,
} from '@/features/filters/services/webFilterStorage';
import type {
  CreateCustomFilterInput,
  CustomFilter,
  ExecuteCustomFilterInput,
  FilterDefinition,
  FilterExecutionPage,
  FilterPreviewResult,
  FilterValidationResult,
  PreviewFilterInput,
  ReorderCustomFiltersInput,
  UpdateCustomFilterInput,
} from '@/features/filters/types/filter';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {isTauriRuntime} from '@/services/tauri';

export const filterService = {
  async listCustomFilters(includeDeleted = false): Promise<CustomFilter[]> {
    if (!isTauriRuntime()) {
      return webFilterStorage.listCustomFilters(includeDeleted);
    }
    return invoke<CustomFilter[]>('list_custom_filters', {includeDeleted});
  },

  async getCustomFilter(id: string): Promise<CustomFilter> {
    if (!isTauriRuntime()) {
      return webFilterStorage.getCustomFilter(id);
    }
    return invoke<CustomFilter>('get_custom_filter', {id});
  },

  async createCustomFilter(input: CreateCustomFilterInput): Promise<CustomFilter> {
    if (!isTauriRuntime()) {
      return webFilterStorage.createCustomFilter(input);
    }
    return invoke<CustomFilter>('create_custom_filter', {input});
  },

  async updateCustomFilter(input: UpdateCustomFilterInput): Promise<CustomFilter> {
    if (!isTauriRuntime()) {
      return webFilterStorage.updateCustomFilter(input);
    }
    return invoke<CustomFilter>('update_custom_filter', {input});
  },

  async deleteCustomFilter(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webFilterStorage.deleteCustomFilter(id);
      return;
    }
    return invoke<void>('delete_custom_filter', {id});
  },

  async restoreCustomFilter(id: string): Promise<CustomFilter> {
    if (!isTauriRuntime()) {
      return webFilterStorage.restoreCustomFilter(id);
    }
    return invoke<CustomFilter>('restore_custom_filter', {id});
  },

  async duplicateCustomFilter(id: string): Promise<CustomFilter> {
    if (!isTauriRuntime()) {
      return webFilterStorage.duplicateCustomFilter(id);
    }
    return invoke<CustomFilter>('duplicate_custom_filter', {id});
  },

  async reorderCustomFilters(input: ReorderCustomFiltersInput): Promise<CustomFilter[]> {
    if (!isTauriRuntime()) {
      return webFilterStorage.reorderCustomFilters(input);
    }
    return invoke<CustomFilter[]>('reorder_custom_filters', {input});
  },

  async validateDefinition(queryDefinition: FilterDefinition): Promise<FilterValidationResult> {
    if (!isTauriRuntime()) {
      return validateFilterDefinition(queryDefinition);
    }
    return invoke<FilterValidationResult>('validate_filter_definition', {queryDefinition});
  },

  async previewCustomFilter(input: PreviewFilterInput): Promise<FilterPreviewResult> {
    const payload = {todayDate: getLocalTodayYmd(), ...input};
    if (!isTauriRuntime()) {
      return webFilterStorage.previewCustomFilter(payload);
    }
    return invoke<FilterPreviewResult>('preview_custom_filter', {input: payload});
  },

  async executeCustomFilter(input: ExecuteCustomFilterInput): Promise<FilterExecutionPage> {
    const payload = {todayDate: getLocalTodayYmd(), ...input};
    if (!isTauriRuntime()) {
      return webFilterStorage.executeCustomFilter(payload);
    }
    return invoke<FilterExecutionPage>('execute_custom_filter', {input: payload});
  },
};
