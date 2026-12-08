import {create} from 'zustand';
import {recurrenceService} from '@/features/recurrence/services/recurrenceService';
import type {
  GenerationResult,
  RecurrenceRule,
  SeriesOccurrencesResponse,
  UpdateRecurrenceRuleInput,
} from '@/features/recurrence/types/recurrence';

interface RecurrenceStoreState {
  rules: RecurrenceRule[];
  rulesById: Record<string, RecurrenceRule>;
  seriesByRuleId: Record<string, SeriesOccurrencesResponse>;
  isGenerating: boolean;
  lastGeneratedAt: number | null;
  error: string | null;

  refreshRules: (includeInactive?: boolean) => Promise<RecurrenceRule[]>;
  loadSeriesOccurrences: (
    ruleId: string,
    options?: {limit?: number; offset?: number},
  ) => Promise<SeriesOccurrencesResponse>;
  generateDueOccurrences: (force?: boolean) => Promise<GenerationResult | null>;
  updateRule: (input: UpdateRecurrenceRuleInput) => Promise<RecurrenceRule>;
  pauseSeries: (ruleId: string) => Promise<RecurrenceRule>;
  resumeSeries: (ruleId: string) => Promise<RecurrenceRule>;
  stopSeries: (ruleId: string, deleteFutureUncompleted?: boolean) => Promise<RecurrenceRule>;
  clearError: () => void;
}

let inFlightGeneration: Promise<GenerationResult | null> | null = null;

export const useRecurrenceStore = create<RecurrenceStoreState>((set, get) => ({
  rules: [],
  rulesById: {},
  seriesByRuleId: {},
  isGenerating: false,
  lastGeneratedAt: null,
  error: null,

  refreshRules: async (includeInactive = true) => {
    const rules = await recurrenceService.listRecurrenceRules(includeInactive);
    const rulesById: Record<string, RecurrenceRule> = {};
    for (const r of rules) {
      rulesById[r.id] = r;
    }
    set({rules, rulesById});
    return rules;
  },

  loadSeriesOccurrences: async (ruleId, options = {}) => {
    const res = await recurrenceService.getSeriesOccurrences(ruleId, options);
    set((state) => ({
      rulesById: {
        ...state.rulesById,
        [res.rule.id]: res.rule,
      },
      seriesByRuleId: {
        ...state.seriesByRuleId,
        [ruleId]: res,
      },
    }));
    return res;
  },

  generateDueOccurrences: async (force = false) => {
    const now = Date.now();
    const {lastGeneratedAt} = get();
    if (!force && lastGeneratedAt !== null && now - lastGeneratedAt < 3000) {
      return null;
    }
    if (inFlightGeneration) {
      return inFlightGeneration;
    }

    inFlightGeneration = (async () => {
      set({isGenerating: true, error: null});
      try {
        const result = await recurrenceService.generateOccurrences();
        await get().refreshRules(true);
        set({isGenerating: false, lastGeneratedAt: Date.now()});
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({isGenerating: false, error: msg});
        return null;
      } finally {
        inFlightGeneration = null;
      }
    })();

    return inFlightGeneration;
  },

  updateRule: async (input) => {
    const updated = await recurrenceService.updateRecurrenceRule(input);
    await get().refreshRules(true);
    if (get().seriesByRuleId[updated.id]) {
      await get().loadSeriesOccurrences(updated.id);
    }
    return updated;
  },

  pauseSeries: async (ruleId) => {
    const updated = await recurrenceService.pauseSeries(ruleId);
    await get().refreshRules(true);
    if (get().seriesByRuleId[ruleId]) {
      await get().loadSeriesOccurrences(ruleId);
    }
    return updated;
  },

  resumeSeries: async (ruleId) => {
    const updated = await recurrenceService.resumeSeries(ruleId);
    await get().refreshRules(true);
    if (get().seriesByRuleId[ruleId]) {
      await get().loadSeriesOccurrences(ruleId);
    }
    return updated;
  },

  stopSeries: async (ruleId, deleteFutureUncompleted = false) => {
    const updated = await recurrenceService.stopSeries(ruleId, deleteFutureUncompleted);
    await get().refreshRules(true);
    if (get().seriesByRuleId[ruleId]) {
      await get().loadSeriesOccurrences(ruleId);
    }
    return updated;
  },

  clearError: () => set({error: null}),
}));
