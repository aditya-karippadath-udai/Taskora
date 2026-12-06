import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  Copy,
  FolderKanban,
  LayoutTemplate,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {IconButton} from '@/components/ui/icon-button';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {DeleteProjectDialog} from '@/features/projects/components/DeleteProjectDialog';
import type {DeleteProjectMode, Project} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

const VIEW_LABELS: Record<Project['viewType'], string> = {
  list: 'List',
  board: 'Board',
  table: 'Table',
};

export function ProjectsPage() {
  const navigate = useNavigate();

  const projects = useProjectStore((state) => state.projects);
  const archivedProjects = useProjectStore((state) => state.archivedProjects);
  const updateProject = useProjectStore((state) => state.updateProject);
  const archiveProject = useProjectStore((state) => state.archiveProject);
  const restoreProject = useProjectStore((state) => state.restoreProject);
  const deleteProject = useProjectStore((state) => state.deleteProject);
  const permanentlyDeleteProject = useProjectStore((state) => state.permanentlyDeleteProject);
  const duplicateProject = useProjectStore((state) => state.duplicateProject);

  const openAddProject = useUIStore((state) => state.openAddProject);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);

  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<Project | null>(null);

  const displayedProjects = useMemo(() => {
    const source = tab === 'active' ? projects : archivedProjects;
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return source;
    }
    return source.filter(
      (p) =>
        p.name.toLowerCase().includes(trimmed) ||
        (p.description?.toLowerCase().includes(trimmed) ?? false),
    );
  }, [tab, projects, archivedProjects, query]);

  const handleToggleFavorite = async (project: Project) => {
    try {
      await updateProject({id: project.id, isFavorite: !project.isFavorite});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update favorite status.');
    }
  };

  const handleDuplicate = async (project: Project) => {
    try {
      const copy = await duplicateProject(project.id);
      toast.success(`Duplicated "${project.name}"`);
      navigate(`/projects/${copy.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate project.');
    }
  };

  const handleArchive = async (project: Project) => {
    try {
      await archiveProject(project.id);
      toast.success(`Archived "${project.name}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to archive project.');
    }
  };

  const handleRestore = async (project: Project) => {
    try {
      await restoreProject(project.id);
      toast.success(`Restored "${project.name}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to restore project.');
    }
  };

  const handleDeleteConfirm = async (project: Project, mode: DeleteProjectMode) => {
    await deleteProject(project.id, mode);
    toast.success(
      mode === 'move_to_inbox'
        ? `Deleted "${project.name}" and moved tasks to Inbox`
        : `Deleted "${project.name}" and moved tasks to Trash`,
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
            Projects
          </h1>
          <p className="text-sm text-content-secondary">
            Organize multi-step initiatives with sections, List/Board/Table views, and reusable
            templates.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => openAddProject({initialTab: 'template'})}
          >
            <LayoutTemplate className="h-4 w-4" />
            From Template
          </Button>
          <Button type="button" variant="primary" size="md" onClick={() => openAddProject()}>
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </div>
      </header>

      {/* Filter & Tabs Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'active' | 'archived')}>
          <TabsList>
            <TabsTrigger value="active">Active ({projects.length})</TabsTrigger>
            <TabsTrigger value="archived">Archived ({archivedProjects.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="w-full sm:w-72">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery('')}
            placeholder="Search projects..."
          />
        </div>
      </div>

      {/* Empty State */}
      {displayedProjects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <FolderKanban className="mx-auto h-9 w-9 text-content-muted" />
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-content-main">
                {query.trim()
                  ? 'No matching projects'
                  : tab === 'active'
                    ? 'No active projects yet'
                    : 'No archived projects'}
              </h2>
              <p className="mx-auto max-w-md text-xs text-content-secondary">
                {query.trim()
                  ? `No ${tab} projects matched "${query.trim()}".`
                  : tab === 'active'
                    ? 'Create a blank project or start from a structured template to organize tasks by workflow.'
                    : 'Archived projects are kept safely out of your sidebar and can be restored anytime.'}
              </p>
            </div>
            {tab === 'active' && !query.trim() && (
              <div className="flex justify-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => openAddProject({initialTab: 'template'})}
                >
                  Browse Templates
                </Button>
                <Button type="button" size="sm" variant="primary" onClick={() => openAddProject()}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Project
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedProjects.map((project) => {
            const pct =
              project.taskCount > 0
                ? Math.round((project.completedTaskCount / project.taskCount) * 100)
                : 0;
            const remaining = Math.max(0, project.taskCount - project.completedTaskCount);

            return (
              <Card
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                className="group flex flex-col justify-between transition-colors hover:border-accent-primary/50 cursor-pointer"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-default"
                        style={{
                          backgroundColor: `${project.color}18`,
                          borderColor: `${project.color}40`,
                        }}
                      >
                        <ProjectIcon icon={project.icon} color={project.color} />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">{project.name}</CardTitle>
                        <p className="text-xs text-content-muted">
                          {VIEW_LABELS[project.viewType]} view
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!project.isArchived && (
                        <IconButton
                          label={project.isFavorite ? 'Remove favorite' : 'Pin to favorites'}
                          size="sm"
                          onClick={() => void handleToggleFavorite(project)}
                          className={cn(
                            project.isFavorite
                              ? 'text-status-warning'
                              : 'text-content-muted opacity-0 group-hover:opacity-100',
                          )}
                        >
                          <Star
                            className="h-4 w-4"
                            fill={project.isFavorite ? 'currentColor' : 'none'}
                          />
                        </IconButton>
                      )}

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton label={`Actions for ${project.name}`} size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => navigate(`/projects/${project.id}`)}>
                            <FolderKanban className="h-4 w-4 text-content-secondary" />
                            Open Project
                          </DropdownMenuItem>
                          {!project.isArchived && (
                            <DropdownMenuItem onSelect={() => openQuickAdd(null, project.id)}>
                              <Plus className="h-4 w-4 text-content-secondary" />
                              Add Task
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onSelect={() => openAddProject({editingProject: project})}
                          >
                            <Pencil className="h-4 w-4 text-content-secondary" />
                            Edit Project
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => void handleDuplicate(project)}>
                            <Copy className="h-4 w-4 text-content-secondary" />
                            Duplicate Project
                          </DropdownMenuItem>
                          {project.isArchived ? (
                            <DropdownMenuItem onSelect={() => void handleRestore(project)}>
                              <ArchiveRestore className="h-4 w-4 text-content-secondary" />
                              Restore Project
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => void handleArchive(project)}>
                              <Archive className="h-4 w-4 text-content-secondary" />
                              Archive Project
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-status-danger focus:text-status-danger"
                            onSelect={() =>
                              project.isArchived
                                ? setPermanentDeleteTarget(project)
                                : setDeleteTarget(project)
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                            {project.isArchived ? 'Delete Permanently' : 'Delete Project'}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {project.description && (
                    <CardDescription className="mt-2 line-clamp-2">
                      {project.description}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="pt-0 space-y-2">
                  <div className="flex items-center justify-between text-xs text-content-secondary font-mono tabular-nums">
                    <span>
                      {remaining} open · {project.completedTaskCount}/{project.taskCount} done
                    </span>
                    <span className="font-semibold text-content-main">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{width: `${pct}%`, backgroundColor: project.color}}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <DeleteProjectDialog
        project={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={handleDeleteConfirm}
      />

      <ConfirmDialog
        open={Boolean(permanentDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPermanentDeleteTarget(null);
          }
        }}
        title="Permanently delete archived project?"
        description={
          permanentDeleteTarget
            ? `"${permanentDeleteTarget.name}" and its sections will be permanently removed. Any remaining tasks will be moved to Inbox.`
            : ''
        }
        confirmLabel="Delete Permanently"
        variant="danger"
        onConfirm={() => {
          if (permanentDeleteTarget) {
            const target = permanentDeleteTarget;
            setPermanentDeleteTarget(null);
            void permanentlyDeleteProject(target.id).then(() =>
              toast.success(`Permanently deleted "${target.name}"`),
            );
          }
        }}
      />
    </div>
  );
}
