import {useEffect, useMemo, useState} from 'react';
import {AlertCircle, BookmarkPlus, Filter, SlidersHorizontal, X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {SearchInput} from '@/components/ui/search-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {FilterIcon} from '@/features/filters/components/FilterIcon';
import {filterService} from '@/features/filters/services/filterService';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import type {FilterDefinition, FilterScopeOverride} from '@/features/filters/types/filter';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {projectService} from '@/features/projects/services/projectService';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {Section} from '@/features/projects/types/project';
import {
  convertSearchAstToFilterDefinition,
  parseSearchQuery,
} from '@/features/search/services/searchQueryParser';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {cn} from '@/utils/cn';

export interface InlineViewFilterBarProps {
  scopeOverride?: FilterScopeOverride;
  placeholder?: string;
  onMatchedIdsChange: (matchedIds: Set<string> | null, highlightTerms?: string[]) => void;
  className?: string;
}

const NO_FILTER_VALUE = '__none__';

async function collectAllMatchedIds(
  input:
    | {filterId: string; scopeOverride?: FilterScopeOverride}
    | {queryDefinition: FilterDefinition; scopeOverride?: FilterScopeOverride},
): Promise<Set<string>> {
  const matched = new Set<string>();
  let offset = 0;
  const pageSize = 500;
  let hasMore = true;
  let guard = 0;

  while (hasMore && guard < 25) {
    const page = await filterService.executeCustomFilter({
      ...input,
      limit: pageSize,
      offset,
    });
    for (const item of page.items) {
      matched.add(item.id);
    }
    hasMore = page.hasMore;
    offset += page.items.length;
    guard += 1;
    if (page.items.length === 0) break;
  }

  return matched;
}

export function InlineViewFilterBar({
  scopeOverride,
  placeholder = 'Filter this view (e.g. priority:p1, due:today, has:reminder)...',
  onMatchedIdsChange,
  className,
}: InlineViewFilterBarProps) {
  const [queryText, setQueryText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedFilterId, setSelectedFilterId] = useState<string>(NO_FILTER_VALUE);
  const [matchedCount, setMatchedCount] = useState<number | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [allSections, setAllSections] = useState<Section[]>([]);

  const filters = useFilterStore((s) => s.filters);
  const openBuilder = useFilterStore((s) => s.openBuilder);
  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);
  const allTasks = useTaskStore((s) => s.allTasks);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(queryText.trim());
    }, 150);
    return () => window.clearTimeout(timer);
  }, [queryText]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      projects.map((p) => projectService.getProjectSections(p.id).catch(() => [])),
    ).then((lists) => {
      if (!cancelled) {
        setAllSections(lists.flat());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [projects]);

  const parsed = useMemo(() => parseSearchQuery(debouncedQuery, true), [debouncedQuery]);

  const selectedFilter = useMemo(
    () => filters.find((f) => f.id === selectedFilterId) ?? null,
    [filters, selectedFilterId],
  );

  useEffect(() => {
    let cancelled = false;
    const hasQuery = debouncedQuery.length > 0;
    const hasSavedFilter = Boolean(selectedFilter);

    if (!hasQuery && !hasSavedFilter) {
      setMatchedCount(null);
      setIsEvaluating(false);
      onMatchedIdsChange(null, []);
      return;
    }

    if (hasQuery && !parsed.isValid) {
      setMatchedCount(0);
      setIsEvaluating(false);
      onMatchedIdsChange(new Set(), []);
      return;
    }

    setIsEvaluating(true);

    const run = async () => {
      try {
        let combinedIds: Set<string> | null = null;

        if (hasSavedFilter && selectedFilter) {
          combinedIds = await collectAllMatchedIds({
            filterId: selectedFilter.id,
            scopeOverride,
          });
        }

        if (hasQuery && parsed.ast) {
          const adHocDef = convertSearchAstToFilterDefinition(
            parsed,
            projects,
            allSections,
            labels,
          );
          const queryIds = await collectAllMatchedIds({
            queryDefinition: adHocDef,
            scopeOverride,
          });
          if (combinedIds) {
            combinedIds = new Set(Array.from(combinedIds).filter((id) => queryIds.has(id)));
          } else {
            combinedIds = queryIds;
          }
        }

        if (!cancelled) {
          const finalSet = combinedIds ?? new Set<string>();
          setMatchedCount(finalSet.size);
          setIsEvaluating(false);
          onMatchedIdsChange(finalSet, parsed.highlightTerms);
        }
      } catch {
        if (!cancelled) {
          setIsEvaluating(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [
    debouncedQuery,
    parsed,
    selectedFilter,
    scopeOverride,
    projects,
    allSections,
    labels,
    allTasks,
    onMatchedIdsChange,
  ]);

  const isActive = debouncedQuery.length > 0 || selectedFilterId !== NO_FILTER_VALUE;

  const handleClear = () => {
    setQueryText('');
    setDebouncedQuery('');
    setSelectedFilterId(NO_FILTER_VALUE);
    setMatchedCount(null);
    onMatchedIdsChange(null, []);
  };

  const handleSaveAsFilter = () => {
    if (!parsed.isValid || !parsed.ast) return;
    const definition = convertSearchAstToFilterDefinition(parsed, projects, allSections, labels);
    openBuilder({
      initialDefinition: definition,
      initialName: debouncedQuery.slice(0, 60),
    });
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-default bg-surface-card p-2">
        <div className="min-w-[220px] flex-1">
          <SearchInput
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onClear={() => setQueryText('')}
            placeholder={placeholder}
            className="h-8 text-xs"
            aria-label="Filter current view with search syntax"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedFilterId} onValueChange={setSelectedFilterId}>
            <SelectTrigger className="h-8 w-48 text-xs" aria-label="Apply saved custom filter">
              <div className="flex min-w-0 items-center gap-1.5">
                {selectedFilter ? (
                  <FilterIcon
                    icon={selectedFilter.icon}
                    color={selectedFilter.color}
                    className="h-3.5 w-3.5"
                  />
                ) : (
                  <SlidersHorizontal className="h-3.5 w-3.5 text-content-muted shrink-0" />
                )}
                <SelectValue placeholder="Saved Filter" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_FILTER_VALUE}>All View Tasks</SelectItem>
              {filters.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  <span className="inline-flex items-center gap-1.5">
                    <FilterIcon icon={f.icon} color={f.color} className="h-3.5 w-3.5" />
                    <span>{f.name}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {isActive && matchedCount !== null && (
            <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-secondary px-2 py-1 font-mono text-[11px] text-content-secondary tabular-nums">
              <Filter className="h-3 w-3 text-accent-primary" />
              {isEvaluating ? 'Filtering...' : `${matchedCount} matching`}
            </span>
          )}

          {debouncedQuery.length > 0 && parsed.isValid && parsed.ast && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={handleSaveAsFilter}
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save Filter
            </Button>
          )}

          {isActive && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs text-content-secondary hover:text-content-main"
              onClick={handleClear}
              aria-label="Clear active view filter"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {debouncedQuery.length > 0 && !parsed.isValid && parsed.error && (
        <div
          role="alert"
          className="flex items-center gap-1.5 rounded-md border border-status-danger/30 bg-status-danger-subtle px-2.5 py-1.5 text-xs text-status-danger"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{parsed.error}</span>
        </div>
      )}
    </div>
  );
}
