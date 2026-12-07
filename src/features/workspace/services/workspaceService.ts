import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webWorkspaceStorage} from '@/features/workspace/services/webWorkspaceStorage';
import type {
  CreateSavedFilterInput,
  DashboardSummary,
  FavoriteItemsResponse,
  RecentSearchItem,
  SavedFilter,
  UpdateSavedFilterInput,
  ViewPreferences,
} from '@/features/tasks/types/task';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

export const workspaceService = {
  async getDashboardSummary(): Promise<DashboardSummary> {
    const todayDate = getLocalTodayYmd();
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.getDashboardSummary(todayDate);
    }
    return invoke<DashboardSummary>('get_dashboard_summary', {todayDate});
  },

  async getFavoriteItems(): Promise<FavoriteItemsResponse> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.getFavoriteItems();
    }
    return invoke<FavoriteItemsResponse>('get_favorite_items');
  },

  async getRecentSearches(): Promise<RecentSearchItem[]> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.getRecentSearches();
    }
    return invoke<RecentSearchItem[]>('get_recent_searches');
  },

  async saveRecentSearch(query: string): Promise<RecentSearchItem[]> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.saveRecentSearch(query);
    }
    return invoke<RecentSearchItem[]>('save_recent_search', {query});
  },

  async clearSearchHistory(): Promise<void> {
    if (!isTauriRuntime()) {
      webWorkspaceStorage.clearSearchHistory();
      return;
    }
    return invoke<void>('clear_search_history');
  },

  async getViewPreferences(scopeKey: string): Promise<ViewPreferences> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.getViewPreferences(scopeKey);
    }
    return invoke<ViewPreferences>('get_view_preferences', {scopeKey});
  },

  async saveViewPreferences(prefs: ViewPreferences): Promise<ViewPreferences> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.saveViewPreferences(prefs);
    }
    return invoke<ViewPreferences>('save_view_preferences', {prefs});
  },

  async getSavedFilters(): Promise<SavedFilter[]> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.getSavedFilters();
    }
    return invoke<SavedFilter[]>('get_saved_filters');
  },

  async createSavedFilter(input: CreateSavedFilterInput): Promise<SavedFilter> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.createSavedFilter(input);
    }
    return invoke<SavedFilter>('create_saved_filter', {input});
  },

  async updateSavedFilter(input: UpdateSavedFilterInput): Promise<SavedFilter> {
    if (!isTauriRuntime()) {
      return webWorkspaceStorage.updateSavedFilter(input);
    }
    return invoke<SavedFilter>('update_saved_filter', {input});
  },

  async deleteSavedFilter(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webWorkspaceStorage.deleteSavedFilter(id);
      return;
    }
    return invoke<void>('delete_saved_filter', {id});
  },
};
