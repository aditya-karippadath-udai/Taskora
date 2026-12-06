import {useEffect, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {FolderPlus, Kanban, LayoutList, Star, Table2, Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import type {ProjectTemplate, ProjectViewType} from '@/features/projects/types/project';
import {
  PROJECT_ICON_OPTIONS,
  validateProjectName,
  WORKSPACE_COLOR_PALETTE,
} from '@/features/projects/utils/projectMeta';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

const VIEW_OPTIONS: {id: ProjectViewType; label: string; icon: typeof LayoutList}[] = [
  {id: 'list', label: 'List', icon: LayoutList},
  {id: 'board', label: 'Board', icon: Kanban},
  {id: 'table', label: 'Table', icon: Table2},
];

export function ProjectModal() {
  const navigate = useNavigate();
  const isOpen = useUIStore((state) => state.isAddProjectOpen);
  const editingProject = useUIStore((state) => state.editingProject);
  const initialTab = useUIStore((state) => state.projectModalInitialTab);
  const closeAddProject = useUIStore((state) => state.closeAddProject);

  const templates = useProjectStore((state) => state.templates);
  const loadTemplates = useProjectStore((state) => state.loadTemplates);
  const createProject = useProjectStore((state) => state.createProject);
  const updateProject = useProjectStore((state) => state.updateProject);
  const createProjectFromTemplate = useProjectStore((state) => state.createProjectFromTemplate);
  const deleteProjectTemplate = useProjectStore((state) => state.deleteProjectTemplate);

  const isEditing = Boolean(editingProject);

  const [mode, setMode] = useState<'custom' | 'template'>('custom');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('tpl-software-dev');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('folder');
  const [color, setColor] = useState(WORKSPACE_COLOR_PALETTE[0].hex);
  const [viewType, setViewType] = useState<ProjectViewType>('list');
  const [isFavorite, setIsFavorite] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      void loadTemplates();
      setError(null);
      if (editingProject) {
        setMode('custom');
        setName(editingProject.name);
        setDescription(editingProject.description ?? '');
        setIcon(editingProject.icon);
        setColor(editingProject.color);
        setViewType(editingProject.viewType);
        setIsFavorite(editingProject.isFavorite);
      } else {
        setMode(initialTab);
        setName('');
        setDescription('');
        setIcon('folder');
        setColor(WORKSPACE_COLOR_PALETTE[0].hex);
        setViewType('list');
        setIsFavorite(false);
        setSelectedTemplateId('tpl-software-dev');
      }
    }
  }, [isOpen, editingProject, initialTab, loadTemplates]);

  const selectedTemplate: ProjectTemplate | undefined = useMemo(
    () => templates.find((tpl) => tpl.id === selectedTemplateId) ?? templates[0],
    [templates, selectedTemplateId],
  );

  const applyTemplateDefaults = (tpl: ProjectTemplate) => {
    setSelectedTemplateId(tpl.id);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setViewType(tpl.viewType);
    if (!name.trim()) {
      setDescription(tpl.description ?? '');
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let cleanName = '';
    try {
      const candidate =
        mode === 'template' && !name.trim() && selectedTemplate ? selectedTemplate.name : name;
      cleanName = validateProjectName(candidate);
    } catch (validationErr) {
      setError(validationErr instanceof Error ? validationErr.message : 'Invalid project name.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingProject) {
        const updated = await updateProject({
          id: editingProject.id,
          name: cleanName,
          description: description.trim() || null,
          icon,
          color,
          viewType,
          isFavorite,
        });
        toast.success(`Updated project "${updated.name}"`);
        closeAddProject();
      } else if (mode === 'template' && selectedTemplate) {
        const created = await createProjectFromTemplate({
          templateId: selectedTemplate.id,
          name: cleanName,
          description: description.trim() || null,
          icon,
          color,
          viewType,
          isFavorite,
        });
        toast.success(`Created project "${created.name}" from template`);
        closeAddProject();
        navigate(`/projects/${created.id}`);
      } else {
        const created = await createProject({
          name: cleanName,
          description: description.trim() || null,
          icon,
          color,
          viewType,
          isFavorite,
        });
        toast.success(`Created project "${created.name}"`);
        closeAddProject();
        navigate(`/projects/${created.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeAddProject();
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <FolderPlus className="h-5 w-5" />
            <DialogTitle>{isEditing ? 'Edit Project' : 'Create Project'}</DialogTitle>
          </div>
          <DialogDescription>
            {isEditing
              ? 'Update project details, appearance, favorite status, and default layout.'
              : 'Create a custom workspace or start from a structured template with ready-to-use sections.'}
          </DialogDescription>
        </DialogHeader>

        {!isEditing && (
          <div className="mt-2">
            <Tabs value={mode} onValueChange={(value) => setMode(value as 'custom' | 'template')}>
              <TabsList>
                <TabsTrigger value="custom">Blank Project</TabsTrigger>
                <TabsTrigger value="template">Start from Template</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 space-y-4">
          {/* Template Picker */}
          {!isEditing && mode === 'template' && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-content-secondary">Select a Template</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((tpl) => {
                  const isSelected = selectedTemplate?.id === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => applyTemplateDefaults(tpl)}
                      className={cn(
                        'flex flex-col justify-between gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer',
                        isSelected
                          ? 'border-accent-primary bg-surface-active'
                          : 'border-border-default bg-surface-card hover:bg-surface-hover',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ProjectIcon icon={tpl.icon} color={tpl.color} />
                          <span className="truncate text-sm font-medium text-content-main">
                            {tpl.name}
                          </span>
                        </div>
                        {!tpl.isBuiltin && (
                          <button
                            type="button"
                            aria-label={`Delete template ${tpl.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteProjectTemplate(tpl.id).then(() =>
                                toast.success(`Removed template "${tpl.name}"`),
                              );
                            }}
                            className="rounded p-1 text-content-muted hover:text-status-danger cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {tpl.description && (
                        <p className="line-clamp-2 text-xs text-content-secondary">
                          {tpl.description}
                        </p>
                      )}

                      <p className="text-[11px] text-content-muted truncate">
                        {tpl.sections.length > 0
                          ? `Sections: ${tpl.sections.join(' · ')}`
                          : 'No predefined sections'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Project Name */}
          <div className="space-y-1.5">
            <label htmlFor="project-name" className="text-xs font-medium text-content-secondary">
              Project Name
            </label>
            <Input
              id="project-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder={
                mode === 'template' && selectedTemplate
                  ? `e.g. ${selectedTemplate.name}`
                  : 'e.g. Q1 Product Release'
              }
              autoFocus
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label
              htmlFor="project-description"
              className="text-xs font-medium text-content-secondary"
            >
              Description (optional)
            </label>
            <textarea
              id="project-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Goals, scope, or key milestones..."
              className="w-full rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-sm text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            />
          </div>

          {/* Icon & Color */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-content-secondary">Project Icon</span>
              <div className="grid grid-cols-8 gap-1.5 rounded-lg border border-border-default bg-surface-secondary/40 p-2">
                {PROJECT_ICON_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    title={option.label}
                    aria-label={`Select icon ${option.label}`}
                    onClick={() => setIcon(option.id)}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer',
                      icon === option.id
                        ? 'bg-surface-active ring-1 ring-accent-primary'
                        : 'hover:bg-surface-hover',
                    )}
                  >
                    <ProjectIcon
                      icon={option.id}
                      color={icon === option.id ? color : undefined}
                      className={icon === option.id ? '' : 'text-content-secondary'}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-content-secondary">Project Color</span>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-default bg-surface-secondary/40 p-3">
                {WORKSPACE_COLOR_PALETTE.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.name}
                    aria-label={`Select color ${swatch.name}`}
                    onClick={() => setColor(swatch.hex)}
                    style={{backgroundColor: swatch.hex}}
                    className={cn(
                      'h-7 w-7 rounded-md transition-transform cursor-pointer',
                      color.toUpperCase() === swatch.hex.toUpperCase()
                        ? 'ring-2 ring-offset-2 ring-offset-surface-elevated ring-accent-primary scale-105'
                        : 'opacity-80 hover:opacity-100',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Initial View & Favorite Toggle */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-content-secondary">Default View</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-border-default bg-surface-secondary p-1">
                {VIEW_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = viewType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setViewType(opt.id)}
                      className={cn(
                        'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                        active
                          ? 'bg-surface-card text-content-main shadow-xs'
                          : 'text-content-secondary hover:text-content-main',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center justify-between rounded-lg border border-border-default bg-surface-secondary/50 px-3 py-2 text-xs font-medium text-content-main cursor-pointer">
                <span className="inline-flex items-center gap-2">
                  <Star
                    className="h-4 w-4 text-status-warning"
                    fill={isFavorite ? 'currentColor' : 'none'}
                  />
                  Pin to Favorites
                </span>
                <Switch checked={isFavorite} onCheckedChange={setIsFavorite} />
              </label>
            </div>
          </div>

          {error && (
            <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={closeAddProject}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : mode === 'template'
                    ? 'Create from Template'
                    : 'Create Project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
