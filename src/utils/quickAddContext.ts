import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

export interface ContextualQuickAddDefaults {
  defaultDueDate: string | null;
  defaultProjectId: string | null;
  defaultSectionId: string | null;
  defaultLabelIds: string[];
  contextLabel: string;
}

export function resolveQuickAddContextFromLocation(
  pathname: string,
  search: string,
  projects: Array<{id: string; name: string}> = [],
  labels: Array<{id: string; name: string}> = [],
): ContextualQuickAddDefaults {
  if (pathname === '/today') {
    return {
      defaultDueDate: getLocalTodayYmd(),
      defaultProjectId: null,
      defaultSectionId: null,
      defaultLabelIds: [],
      contextLabel: 'Today',
    };
  }

  if (pathname === '/inbox') {
    return {
      defaultDueDate: null,
      defaultProjectId: null,
      defaultSectionId: null,
      defaultLabelIds: [],
      contextLabel: 'Inbox',
    };
  }

  if (pathname.startsWith('/projects/')) {
    const projectId = pathname.slice('/projects/'.length).split('/')[0] ?? '';
    const match = projects.find((p) => p.id === projectId);
    if (match) {
      return {
        defaultDueDate: null,
        defaultProjectId: match.id,
        defaultSectionId: null,
        defaultLabelIds: [],
        contextLabel: `Project · ${match.name}`,
      };
    }
  }

  if (pathname.startsWith('/labels/')) {
    const labelId = decodeURIComponent(pathname.slice('/labels/'.length).split('/')[0] ?? '');
    const match = labels.find((l) => l.id === labelId);
    if (match) {
      return {
        defaultDueDate: null,
        defaultProjectId: null,
        defaultSectionId: null,
        defaultLabelIds: [match.id],
        contextLabel: `Label · #${match.name}`,
      };
    }
  }

  if (pathname === '/labels') {
    const selectedLabel = new URLSearchParams(search).get('selected');
    if (selectedLabel) {
      const match = labels.find((l) => l.id === selectedLabel);
      if (match) {
        return {
          defaultDueDate: null,
          defaultProjectId: null,
          defaultSectionId: null,
          defaultLabelIds: [match.id],
          contextLabel: `Label · #${match.name}`,
        };
      }
    }
  }

  return {
    defaultDueDate: null,
    defaultProjectId: null,
    defaultSectionId: null,
    defaultLabelIds: [],
    contextLabel: 'Inbox',
  };
}
