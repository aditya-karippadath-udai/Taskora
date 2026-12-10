import {create} from 'zustand';
import {searchService} from '@/features/search/services/searchService';
import type {
  SearchHistoryEntry,
  SearchSettings,
  UpdateSearchSettingsInput,
} from '@/features/search/types/search';

export type SearchCategory =
  'all' | 'tasks' | 'projects' | 'sections' | 'labels' | 'filters' | 'settings';

const DEFAULT_SETTINGS: SearchSettings = {
  id: 'default',
  enableSearchHistory: true,
  defaultSearchScope: 'all',
  defaultResultLimit: 50,
  searchInDescriptions: true,
  includeCompletedInSearch: true,
  showSearchSuggestions: true,
  enableAdvancedQuerySyntax: true,
  updatedAt: '',
};

interface SearchState {
  isOpen: boolean;
  query: string;
  activeCategory: SearchCategory;
  settings: SearchSettings;
  settingsLoaded: boolean;
  history: SearchHistoryEntry[];
  openSearch: (initialQuery?: string) => void;
  closeSearch: () => void;
  toggleSearch: () => void;
  setQuery: (query: string) => void;
  setActiveCategory: (category: SearchCategory) => void;
  loadSettings: () => Promise<SearchSettings>;
  updateSettings: (input: UpdateSearchSettingsInput) => Promise<SearchSettings>;
  loadHistory: () => Promise<SearchHistoryEntry[]>;
  saveHistory: (query: string, resultCount: number) => Promise<void>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  markSavedAsFilter: (query: string) => Promise<void>;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  isOpen: false,
  query: '',
  activeCategory: 'all',
  settings: DEFAULT_SETTINGS,
  settingsLoaded: false,
  history: [],

  openSearch: (initialQuery) =>
    set((state) => ({
      isOpen: true,
      query: initialQuery !== undefined ? initialQuery : state.query,
    })),

  closeSearch: () => set({isOpen: false, query: '', activeCategory: 'all'}),

  toggleSearch: () =>
    set((state) =>
      state.isOpen ? {isOpen: false, query: '', activeCategory: 'all'} : {isOpen: true},
    ),

  setQuery: (query) => set({query}),

  setActiveCategory: (activeCategory) => set({activeCategory}),

  loadSettings: async () => {
    const settings = await searchService.getSettings();
    set({settings, settingsLoaded: true});
    return settings;
  },

  updateSettings: async (input) => {
    const settings = await searchService.updateSettings(input);
    set({settings, settingsLoaded: true});
    return settings;
  },

  loadHistory: async () => {
    const history = await searchService.getHistory(25);
    set({history});
    return history;
  },

  saveHistory: async (query, resultCount) => {
    const {settings} = get();
    if (!settings.enableSearchHistory || !query.trim()) return;
    const history = await searchService.saveHistory(query, resultCount);
    set({history});
  },

  deleteHistoryEntry: async (id) => {
    await searchService.deleteHistoryEntry(id);
    set((state) => ({history: state.history.filter((h) => h.id !== id)}));
  },

  clearHistory: async () => {
    await searchService.clearHistory();
    set({history: []});
  },

  markSavedAsFilter: async (query) => {
    await searchService.markSavedAsFilter(query);
    await get().loadHistory();
  },
}));
