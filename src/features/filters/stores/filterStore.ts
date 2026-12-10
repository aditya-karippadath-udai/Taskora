import {create} from 'zustand';
import {filterService} from '@/features/filters/services/filterService';
import type {
  CreateCustomFilterInput,
  CustomFilter,
  FilterDefinition,
  UpdateCustomFilterInput,
} from '@/features/filters/types/filter';

interface OpenBuilderOptions {
  filter?: CustomFilter | null;
  initialDefinition?: FilterDefinition | null;
  initialName?: string;
}

interface FilterState {
  filters: CustomFilter[];
  deletedFilters: CustomFilter[];
  isLoading: boolean;
  error: string | null;
  builderOpen: boolean;
  editingFilter: CustomFilter | null;
  draftDefinition: FilterDefinition | null;
  draftName: string;
  lastSavedFilterId: string | null;
  fetchFilters: () => Promise<void>;
  createFilter: (input: CreateCustomFilterInput) => Promise<CustomFilter>;
  updateFilter: (input: UpdateCustomFilterInput) => Promise<CustomFilter>;
  deleteFilter: (id: string) => Promise<void>;
  restoreFilter: (id: string) => Promise<CustomFilter>;
  duplicateFilter: (id: string) => Promise<CustomFilter>;
  reorderFilters: (orderedIds: string[]) => Promise<void>;
  toggleFavorite: (filter: CustomFilter) => Promise<CustomFilter>;
  openBuilder: (options?: OpenBuilderOptions) => void;
  closeBuilder: () => void;
  clearLastSavedFilterId: () => void;
}

export const useFilterStore = create<FilterState>((set, get) => ({
  filters: [],
  deletedFilters: [],
  isLoading: false,
  error: null,
  builderOpen: false,
  editingFilter: null,
  draftDefinition: null,
  draftName: '',
  lastSavedFilterId: null,

  fetchFilters: async () => {
    set({isLoading: true, error: null});
    try {
      const all = await filterService.listCustomFilters(true);
      set({
        filters: all.filter((f) => f.deletedAt === null),
        deletedFilters: all.filter((f) => f.deletedAt !== null),
        isLoading: false,
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load custom filters.',
      });
    }
  },

  createFilter: async (input) => {
    const created = await filterService.createCustomFilter(input);
    await get().fetchFilters();
    set({lastSavedFilterId: created.id});
    return created;
  },

  updateFilter: async (input) => {
    const updated = await filterService.updateCustomFilter(input);
    await get().fetchFilters();
    set({lastSavedFilterId: updated.id});
    return updated;
  },

  deleteFilter: async (id) => {
    await filterService.deleteCustomFilter(id);
    await get().fetchFilters();
  },

  restoreFilter: async (id) => {
    const restored = await filterService.restoreCustomFilter(id);
    await get().fetchFilters();
    return restored;
  },

  duplicateFilter: async (id) => {
    const duplicated = await filterService.duplicateCustomFilter(id);
    await get().fetchFilters();
    return duplicated;
  },

  reorderFilters: async (orderedIds) => {
    const reordered = await filterService.reorderCustomFilters({orderedIds});
    set({filters: reordered});
  },

  toggleFavorite: async (filter) => {
    const updated = await filterService.updateCustomFilter({
      id: filter.id,
      isFavorite: !filter.isFavorite,
    });
    await get().fetchFilters();
    return updated;
  },

  openBuilder: (options) =>
    set({
      builderOpen: true,
      editingFilter: options?.filter ?? null,
      draftDefinition: options?.initialDefinition ?? options?.filter?.queryDefinition ?? null,
      draftName: options?.initialName ?? options?.filter?.name ?? '',
    }),

  closeBuilder: () =>
    set({
      builderOpen: false,
      editingFilter: null,
      draftDefinition: null,
      draftName: '',
    }),

  clearLastSavedFilterId: () => set({lastSavedFilterId: null}),
}));
