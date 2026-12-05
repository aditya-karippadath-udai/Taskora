import {create} from 'zustand';

export type SearchCategory = 'all' | 'tasks' | 'projects' | 'labels' | 'settings';

interface SearchState {
  isOpen: boolean;
  query: string;
  activeCategory: SearchCategory;
  openSearch: () => void;
  closeSearch: () => void;
  toggleSearch: () => void;
  setQuery: (query: string) => void;
  setActiveCategory: (category: SearchCategory) => void;
}

export const useSearchStore = create<SearchState>((set) => ({
  isOpen: false,
  query: '',
  activeCategory: 'all',
  openSearch: () => set({isOpen: true}),
  closeSearch: () => set({isOpen: false, query: '', activeCategory: 'all'}),
  toggleSearch: () =>
    set((state) =>
      state.isOpen ? {isOpen: false, query: '', activeCategory: 'all'} : {isOpen: true},
    ),
  setQuery: (query) => set({query}),
  setActiveCategory: (activeCategory) => set({activeCategory}),
}));
