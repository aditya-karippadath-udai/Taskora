import {useEffect} from 'react';
import {History, Search, SlidersHorizontal, Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {IconButton} from '@/components/ui/icon-button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import type {SearchScope} from '@/features/search/types/search';
import {useSearchStore} from '@/stores/searchStore';

function SettingRow({
  title,
  description,
  control,
}: {
  title: string;
  description: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5 pr-4">
        <p className="text-sm font-medium text-content-main">{title}</p>
        <p className="text-xs leading-relaxed text-content-secondary">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function SearchFilterSettings() {
  const settings = useSearchStore((s) => s.settings);
  const settingsLoaded = useSearchStore((s) => s.settingsLoaded);
  const loadSettings = useSearchStore((s) => s.loadSettings);
  const updateSettings = useSearchStore((s) => s.updateSettings);
  const history = useSearchStore((s) => s.history);
  const loadHistory = useSearchStore((s) => s.loadHistory);
  const deleteHistoryEntry = useSearchStore((s) => s.deleteHistoryEntry);
  const clearHistory = useSearchStore((s) => s.clearHistory);

  useEffect(() => {
    if (!settingsLoaded) {
      void loadSettings();
    }
    void loadHistory();
  }, [settingsLoaded, loadSettings, loadHistory]);

  const handleToggle = async (patch: Parameters<typeof updateSettings>[0], message: string) => {
    try {
      await updateSettings(patch);
      toast.success(message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save search settings.');
    }
  };

  const handleClearHistory = async () => {
    try {
      await clearHistory();
      toast.success('Search history cleared');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to clear search history.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-4 w-4 text-accent-primary" />
            Search Engine & Query Syntax
          </CardTitle>
          <CardDescription>
            Customize how global search (`Ctrl+K`), search suggestions, and structured operators
            behave across your local database.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border-subtle pt-0">
          <SettingRow
            title="Enable Search History"
            description="Locally remember recent searches with result counts for one-click re-running."
            control={
              <Switch
                checked={settings.enableSearchHistory}
                onCheckedChange={(checked) =>
                  void handleToggle(
                    {enableSearchHistory: checked},
                    checked ? 'Search history enabled' : 'Search history disabled',
                  )
                }
                aria-label="Enable Search History"
              />
            }
          />

          <SettingRow
            title="Default Search Scope"
            description="Choose which entity category is targeted first when opening search."
            control={
              <Select
                value={settings.defaultSearchScope}
                onValueChange={(value) =>
                  void handleToggle(
                    {defaultSearchScope: value as SearchScope},
                    `Default search scope set to ${value}`,
                  )
                }
              >
                <SelectTrigger className="w-44" aria-label="Default Search Scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="tasks">Tasks Only</SelectItem>
                  <SelectItem value="projects">Projects Only</SelectItem>
                  <SelectItem value="sections">Sections Only</SelectItem>
                  <SelectItem value="labels">Labels Only</SelectItem>
                  <SelectItem value="filters">Filters Only</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Default Result Page Size"
            description="Maximum matching tasks fetched per page in search views."
            control={
              <Select
                value={String(settings.defaultResultLimit)}
                onValueChange={(value) =>
                  void handleToggle(
                    {defaultResultLimit: Number(value)},
                    `Default result limit set to ${value}`,
                  )
                }
              >
                <SelectTrigger className="w-44" aria-label="Default Result Page Size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25 results</SelectItem>
                  <SelectItem value="50">50 results</SelectItem>
                  <SelectItem value="100">100 results</SelectItem>
                  <SelectItem value="200">200 results</SelectItem>
                </SelectContent>
              </Select>
            }
          />

          <SettingRow
            title="Search Inside Task Descriptions"
            description="Include task descriptions alongside titles, projects, sections, and labels."
            control={
              <Switch
                checked={settings.searchInDescriptions}
                onCheckedChange={(checked) =>
                  void handleToggle(
                    {searchInDescriptions: checked},
                    checked ? 'Description search enabled' : 'Title & metadata search only',
                  )
                }
                aria-label="Search Inside Task Descriptions"
              />
            }
          />

          <SettingRow
            title="Include Completed Tasks in Search"
            description="Show completed tasks in global search unless explicitly excluded with status:active."
            control={
              <Switch
                checked={settings.includeCompletedInSearch}
                onCheckedChange={(checked) =>
                  void handleToggle(
                    {includeCompletedInSearch: checked},
                    checked
                      ? 'Completed tasks included in search'
                      : 'Completed tasks hidden unless requested',
                  )
                }
                aria-label="Include Completed Tasks in Search"
              />
            }
          />

          <SettingRow
            title="Show Autocomplete Suggestions"
            description="Suggest operators, live projects, sections, labels, and recent queries while typing."
            control={
              <Switch
                checked={settings.showSearchSuggestions}
                onCheckedChange={(checked) =>
                  void handleToggle(
                    {showSearchSuggestions: checked},
                    checked ? 'Search suggestions enabled' : 'Search suggestions hidden',
                  )
                }
                aria-label="Show Autocomplete Suggestions"
              />
            }
          />

          <SettingRow
            title="Enable Advanced Query Syntax"
            description="Parse structured operators (priority:p1, due:overdue>3d, has:reminder) and boolean AND/OR/NOT logic."
            control={
              <Switch
                checked={settings.enableAdvancedQuerySyntax}
                onCheckedChange={(checked) =>
                  void handleToggle(
                    {enableAdvancedQuerySyntax: checked},
                    checked ? 'Advanced query syntax enabled' : 'Plain text search mode enabled',
                  )
                }
                aria-label="Enable Advanced Query Syntax"
              />
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-accent-primary" />
              Recent Search History
            </CardTitle>
            <CardDescription>
              Stored locally in SQLite. Remove individual entries or clear all recorded queries.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={history.length === 0}
            onClick={() => void handleClearHistory()}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </Button>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 px-4 py-6 text-center text-xs text-content-muted">
              No recent searches recorded.
            </div>
          ) : (
            <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/30">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-content-muted" />
                    <span className="truncate font-mono text-xs text-content-main">
                      {entry.query}
                    </span>
                    <span className="font-mono text-[11px] text-content-muted tabular-nums shrink-0">
                      {entry.resultCount} {entry.resultCount === 1 ? 'hit' : 'hits'}
                    </span>
                    {entry.isSavedAsFilter && <Badge variant="primary">Saved filter</Badge>}
                  </div>
                  <IconButton
                    label={`Delete history entry ${entry.query}`}
                    size="sm"
                    onClick={() => void deleteHistoryEntry(entry.id)}
                    className="text-content-muted hover:text-status-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
