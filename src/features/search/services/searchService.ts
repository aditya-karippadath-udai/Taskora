import {invoke} from '@tauri-apps/api/core';
import {parseSearchQuery} from '@/features/search/services/searchQueryParser';
import {webSearchStorage} from '@/features/search/services/webSearchStorage';
import type {
  ParsedSearchQuery,
  SearchAllResponse,
  SearchHistoryEntry,
  SearchLabelHit,
  SearchProjectHit,
  SearchRequest,
  SearchSectionHit,
  SearchSettings,
  SearchSuggestionItem,
  SearchTasksPage,
  UpdateSearchSettingsInput,
} from '@/features/search/types/search';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {isTauriRuntime} from '@/services/tauri';

export const searchService = {
  async parseQuery(query: string, useAdvancedSyntax = true): Promise<ParsedSearchQuery> {
    if (!isTauriRuntime()) {
      return parseSearchQuery(query, useAdvancedSyntax);
    }
    return invoke<ParsedSearchQuery>('parse_search_query', {query, useAdvancedSyntax});
  },

  async searchAll(request: SearchRequest): Promise<SearchAllResponse> {
    const withDate = {todayDate: getLocalTodayYmd(), ...request};
    if (!isTauriRuntime()) {
      return webSearchStorage.searchAll(withDate);
    }
    return invoke<SearchAllResponse>('search_all', {request: withDate});
  },

  async searchTasksPage(request: SearchRequest): Promise<SearchTasksPage> {
    const withDate = {todayDate: getLocalTodayYmd(), ...request};
    if (!isTauriRuntime()) {
      return webSearchStorage.searchTasksPage(withDate);
    }
    return invoke<SearchTasksPage>('search_tasks_page', {request: withDate});
  },

  async searchProjects(query: string, limit = 25): Promise<SearchProjectHit[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.searchAll({query, scope: 'projects', limit}).projects;
    }
    return invoke<SearchProjectHit[]>('search_project_hits', {query, limit});
  },

  async searchSections(query: string, limit = 25): Promise<SearchSectionHit[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.searchAll({query, scope: 'sections', limit}).sections;
    }
    return invoke<SearchSectionHit[]>('search_sections', {query, limit});
  },

  async searchLabels(query: string, limit = 25): Promise<SearchLabelHit[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.searchAll({query, scope: 'labels', limit}).labels;
    }
    return invoke<SearchLabelHit[]>('search_labels', {query, limit});
  },

  async getSuggestions(
    partialQuery: string,
    cursorPosition?: number,
  ): Promise<SearchSuggestionItem[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.getSearchSuggestions(partialQuery, cursorPosition);
    }
    return invoke<SearchSuggestionItem[]>('get_search_suggestions', {
      partialQuery,
      cursorPosition,
    });
  },

  async getHistory(limit = 25): Promise<SearchHistoryEntry[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.getSearchHistory(limit);
    }
    return invoke<SearchHistoryEntry[]>('get_search_history', {limit});
  },

  async saveHistory(query: string, resultCount: number): Promise<SearchHistoryEntry[]> {
    if (!isTauriRuntime()) {
      return webSearchStorage.saveSearchHistory(query, resultCount);
    }
    return invoke<SearchHistoryEntry[]>('save_search_history', {query, resultCount});
  },

  async deleteHistoryEntry(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webSearchStorage.deleteSearchHistoryEntry(id);
      return;
    }
    return invoke<void>('delete_search_history_entry', {id});
  },

  async clearHistory(): Promise<void> {
    if (!isTauriRuntime()) {
      webSearchStorage.clearSearchHistory();
      return;
    }
    return invoke<void>('clear_search_history');
  },

  async markSavedAsFilter(query: string): Promise<void> {
    if (!isTauriRuntime()) {
      webSearchStorage.markSearchSavedAsFilter(query);
      return;
    }
    return invoke<void>('mark_search_saved_as_filter', {query});
  },

  async getSettings(): Promise<SearchSettings> {
    if (!isTauriRuntime()) {
      return webSearchStorage.getSearchSettings();
    }
    return invoke<SearchSettings>('get_search_settings');
  },

  async updateSettings(input: UpdateSearchSettingsInput): Promise<SearchSettings> {
    if (!isTauriRuntime()) {
      return webSearchStorage.updateSearchSettings(input);
    }
    return invoke<SearchSettings>('update_search_settings', {input});
  },
};
