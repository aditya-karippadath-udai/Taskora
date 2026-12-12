import {create} from 'zustand';
import type {UndoHistoryEntry} from '@/features/undo/types/undo';

export const MAX_UNDO_HISTORY = 50;

interface UndoStoreState {
  undoStack: UndoHistoryEntry[];
  redoStack: UndoHistoryEntry[];
  isExecuting: boolean;
  lastActionNotice: string | null;

  pushEntry: (entry: Omit<UndoHistoryEntry, 'id' | 'timestamp'>) => UndoHistoryEntry;
  undoLast: () => Promise<{ok: boolean; message: string}>;
  redoLast: () => Promise<{ok: boolean; message: string}>;
  clearHistory: () => void;
  setLastActionNotice: (message: string | null) => void;
}

export const useUndoStore = create<UndoStoreState>((set, get) => ({
  undoStack: [],
  redoStack: [],
  isExecuting: false,
  lastActionNotice: null,

  pushEntry: (entry) => {
    const fullEntry: UndoHistoryEntry = {
      ...entry,
      id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
    };
    set((state) => ({
      undoStack: [...state.undoStack, fullEntry].slice(-MAX_UNDO_HISTORY),
      redoStack: [],
      lastActionNotice: null,
    }));
    return fullEntry;
  },

  undoLast: async () => {
    const {undoStack, isExecuting} = get();
    if (isExecuting) {
      return {ok: false, message: 'Another undo or redo operation is currently in progress.'};
    }
    const target = undoStack[undoStack.length - 1];
    if (!target) {
      return {ok: false, message: 'Nothing left to undo.'};
    }

    set({isExecuting: true});
    try {
      const result = await target.undo();
      if (result.ok) {
        set((state) => ({
          undoStack: state.undoStack.slice(0, -1),
          redoStack: [...state.redoStack, target].slice(-MAX_UNDO_HISTORY),
          isExecuting: false,
          lastActionNotice: result.message,
        }));
      } else {
        // Remove stale conflicting entry so the user isn't blocked from undoing earlier items
        set((state) => ({
          undoStack: state.undoStack.slice(0, -1),
          isExecuting: false,
          lastActionNotice: result.message,
        }));
      }
      return result;
    } catch (error) {
      set({isExecuting: false});
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Unable to undo last action.',
      };
    }
  },

  redoLast: async () => {
    const {redoStack, isExecuting} = get();
    if (isExecuting) {
      return {ok: false, message: 'Another undo or redo operation is currently in progress.'};
    }
    const target = redoStack[redoStack.length - 1];
    if (!target) {
      return {ok: false, message: 'Nothing left to redo.'};
    }

    set({isExecuting: true});
    try {
      const result = await target.redo();
      if (result.ok) {
        set((state) => ({
          redoStack: state.redoStack.slice(0, -1),
          undoStack: [...state.undoStack, target].slice(-MAX_UNDO_HISTORY),
          isExecuting: false,
          lastActionNotice: result.message,
        }));
      } else {
        set((state) => ({
          redoStack: state.redoStack.slice(0, -1),
          isExecuting: false,
          lastActionNotice: result.message,
        }));
      }
      return result;
    } catch (error) {
      set({isExecuting: false});
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Unable to redo action.',
      };
    }
  },

  clearHistory: () => set({undoStack: [], redoStack: [], lastActionNotice: null}),

  setLastActionNotice: (lastActionNotice) => set({lastActionNotice}),
}));
