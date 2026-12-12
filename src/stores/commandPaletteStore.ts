import {create} from 'zustand';
import {persist} from 'zustand/middleware';

const MAX_RECENT_COMMANDS = 6;

interface CommandPaletteState {
  isOpen: boolean;
  query: string;
  recentCommandIds: string[];
  openPalette: (initialQuery?: string) => void;
  closePalette: () => void;
  togglePalette: () => void;
  setQuery: (query: string) => void;
  recordRecentCommand: (commandId: string) => void;
}

export const useCommandPaletteStore = create<CommandPaletteState>()(
  persist(
    (set) => ({
      isOpen: false,
      query: '',
      recentCommandIds: [],
      openPalette: (initialQuery = '') => set({isOpen: true, query: initialQuery}),
      closePalette: () => set({isOpen: false, query: ''}),
      togglePalette: () =>
        set((state) => ({
          isOpen: !state.isOpen,
          query: state.isOpen ? '' : state.query,
        })),
      setQuery: (query) => set({query}),
      recordRecentCommand: (commandId) =>
        set((state) => ({
          recentCommandIds: [
            commandId,
            ...state.recentCommandIds.filter((id) => id !== commandId),
          ].slice(0, MAX_RECENT_COMMANDS),
        })),
    }),
    {
      name: 'taskora-command-palette',
      partialize: (state) => ({recentCommandIds: state.recentCommandIds}),
    },
  ),
);
