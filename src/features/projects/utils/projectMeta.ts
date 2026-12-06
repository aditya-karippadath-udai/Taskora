export interface ColorSwatch {
  hex: string;
  name: string;
}

export const WORKSPACE_COLOR_PALETTE: ColorSwatch[] = [
  {hex: '#3B82F6', name: 'Cobalt'},
  {hex: '#22C55E', name: 'Emerald'},
  {hex: '#8B5CF6', name: 'Violet'},
  {hex: '#F59E0B', name: 'Amber'},
  {hex: '#EF4444', name: 'Crimson'},
  {hex: '#06B6D4', name: 'Cyan'},
  {hex: '#EC4899', name: 'Rose'},
  {hex: '#64748B', name: 'Slate'},
];

export interface ProjectIconOption {
  id: string;
  label: string;
}

export const PROJECT_ICON_OPTIONS: ProjectIconOption[] = [
  {id: 'folder', label: 'Folder'},
  {id: 'code', label: 'Code'},
  {id: 'book-open', label: 'Study'},
  {id: 'target', label: 'Goals'},
  {id: 'briefcase', label: 'Work'},
  {id: 'microscope', label: 'Research'},
  {id: 'rocket', label: 'Launch'},
  {id: 'layers', label: 'Stack'},
  {id: 'compass', label: 'Roadmap'},
  {id: 'wrench', label: 'Engineering'},
  {id: 'graduation-cap', label: 'Academic'},
  {id: 'calendar', label: 'Schedule'},
  {id: 'check-square', label: 'Checklist'},
  {id: 'cpu', label: 'Systems'},
  {id: 'lightbulb', label: 'Ideas'},
  {id: 'award', label: 'Milestones'},
];

export function validateProjectName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Project name cannot be empty.');
  }
  if (trimmed.length > 200) {
    throw new Error('Project name cannot exceed 200 characters.');
  }
  return trimmed;
}

export function validateSectionName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Section name cannot be empty.');
  }
  if (trimmed.length > 200) {
    throw new Error('Section name cannot exceed 200 characters.');
  }
  return trimmed;
}

export function validateLabelName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Label name cannot be empty.');
  }
  if (trimmed.length > 100) {
    throw new Error('Label name cannot exceed 100 characters.');
  }
  return trimmed;
}

export function validateHexColor(raw?: string | null): string {
  const candidate = raw?.trim() || '#3B82F6';
  if (!/^#[0-9A-Fa-f]{6}$/.test(candidate)) {
    throw new Error('Color must be a valid 6-digit hex code (e.g. #3B82F6).');
  }
  return candidate.toUpperCase();
}
