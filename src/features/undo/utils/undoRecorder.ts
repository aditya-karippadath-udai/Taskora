import {taskService} from '@/features/tasks/services/taskService';
import {projectService} from '@/features/projects/services/projectService';
import {labelService} from '@/features/labels/services/labelService';
import type {Task} from '@/features/tasks/types/task';
import type {DeleteProjectMode, Project} from '@/features/projects/types/project';
import {useUndoStore} from '@/features/undo/stores/undoStore';

export interface UndoRefreshHooks {
  refreshTasks: () => Promise<void>;
  refreshProjectsAndLabels: (projectIds?: Array<string | null | undefined>) => Promise<void>;
  loadSubtasks: (parentTaskId: string) => Promise<unknown>;
}

let hooks: UndoRefreshHooks | null = null;

export function registerUndoRefreshHooks(nextHooks: UndoRefreshHooks): void {
  hooks = nextHooks;
}

async function syncAfterMutation(
  projectIds: Array<string | null | undefined> = [],
  parentTaskId?: string | null,
): Promise<void> {
  if (!hooks) return;
  await hooks.refreshTasks();
  if (parentTaskId) {
    await hooks.loadSubtasks(parentTaskId);
  }
  await hooks.refreshProjectsAndLabels(projectIds);
}

export function recordTaskCreatedUndo(created: Task): void {
  let latestUpdatedAt = created.updatedAt;
  useUndoStore.getState().pushEntry({
    type: 'create_task',
    label: `Create "${created.title}"`,
    undo: async () => {
      const current = await taskService.getTask(created.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${created.title}" was already deleted.`};
      }
      if (current.updatedAt !== latestUpdatedAt) {
        return {
          ok: false,
          message: `Task "${created.title}" was modified after creation; undo skipped to protect changes.`,
        };
      }
      await taskService.deleteTask(created.id);
      await syncAfterMutation([created.projectId], created.parentTaskId);
      return {ok: true, message: `Undid creating "${created.title}"`};
    },
    redo: async () => {
      const current = await taskService.getTask(created.id).catch(() => null);
      if (!current) {
        return {
          ok: false,
          message: `Task "${created.title}" was permanently removed and cannot be restored.`,
        };
      }
      if (!current.deletedAt) {
        return {ok: false, message: `Task "${created.title}" is already active.`};
      }
      const restored = await taskService.restoreTask(created.id);
      latestUpdatedAt = restored.updatedAt;
      await syncAfterMutation([restored.projectId], restored.parentTaskId);
      return {ok: true, message: `Redid creating "${created.title}"`};
    },
  });
}

export function recordTaskUpdatedUndo(before: Task, after: Task, label?: string): void {
  let expectedAfterUpdatedAt = after.updatedAt;
  let expectedBeforeUpdatedAt = before.updatedAt;

  useUndoStore.getState().pushEntry({
    type: 'update_task',
    label: label ?? `Update "${after.title}"`,
    undo: async () => {
      const current = await taskService.getTask(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${after.title}" no longer exists or is in Trash.`};
      }
      if (current.updatedAt !== expectedAfterUpdatedAt) {
        return {
          ok: false,
          message: `Task "${after.title}" changed since this edit; undo skipped to avoid overwriting newer edits.`,
        };
      }
      const reverted = await taskService.updateTask({
        id: before.id,
        title: before.title,
        description: before.description,
        priority: before.priority,
        dueDate: before.dueDate,
        dueTime: before.dueTime,
        deadline: before.deadline,
        estimatedDuration: before.estimatedDuration,
        isFavorite: before.isFavorite,
        projectId: before.projectId,
        sectionId: before.sectionId,
        labelIds: (before.labels ?? []).map((l) => l.id),
      });
      expectedBeforeUpdatedAt = reverted.updatedAt;
      await syncAfterMutation([before.projectId, after.projectId], before.parentTaskId);
      return {ok: true, message: `Undid ${label?.toLowerCase() ?? `editing "${before.title}"`}`};
    },
    redo: async () => {
      const current = await taskService.getTask(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${after.title}" no longer exists or is in Trash.`};
      }
      if (current.updatedAt !== expectedBeforeUpdatedAt) {
        return {
          ok: false,
          message: `Task "${after.title}" changed externally; redo skipped to avoid overwriting changes.`,
        };
      }
      const reapplied = await taskService.updateTask({
        id: after.id,
        title: after.title,
        description: after.description,
        priority: after.priority,
        dueDate: after.dueDate,
        dueTime: after.dueTime,
        deadline: after.deadline,
        estimatedDuration: after.estimatedDuration,
        isFavorite: after.isFavorite,
        projectId: after.projectId,
        sectionId: after.sectionId,
        labelIds: (after.labels ?? []).map((l) => l.id),
      });
      expectedAfterUpdatedAt = reapplied.updatedAt;
      await syncAfterMutation([before.projectId, after.projectId], after.parentTaskId);
      return {ok: true, message: `Redid ${label?.toLowerCase() ?? `editing "${after.title}"`}`};
    },
  });
}

export function recordTaskCompletedUndo(task: Task): void {
  useUndoStore.getState().pushEntry({
    type: 'complete_task',
    label: `Complete "${task.title}"`,
    undo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (current.status !== 'completed') {
        return {ok: false, message: `Task "${task.title}" was already reopened.`};
      }
      await taskService.reopenTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Reopened "${task.title}"`};
    },
    redo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (current.status === 'completed') {
        return {ok: false, message: `Task "${task.title}" is already completed.`};
      }
      await taskService.completeTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Completed "${task.title}"`};
    },
  });
}

export function recordTaskReopenedUndo(task: Task): void {
  useUndoStore.getState().pushEntry({
    type: 'reopen_task',
    label: `Reopen "${task.title}"`,
    undo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (current.status === 'completed') {
        return {ok: false, message: `Task "${task.title}" is already completed.`};
      }
      await taskService.completeTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Completed "${task.title}"`};
    },
    redo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (current.status !== 'completed') {
        return {ok: false, message: `Task "${task.title}" is already active.`};
      }
      await taskService.reopenTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Reopened "${task.title}"`};
    },
  });
}

export function recordTaskDeletedUndo(task: Task): void {
  useUndoStore.getState().pushEntry({
    type: 'delete_task',
    label: `Delete "${task.title}"`,
    undo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current) {
        return {
          ok: false,
          message: `"${task.title}" was permanently deleted and cannot be restored.`,
        };
      }
      if (!current.deletedAt) {
        return {ok: false, message: `"${task.title}" was already restored.`};
      }
      const restored = await taskService.restoreTask(task.id);
      await syncAfterMutation([restored.projectId], restored.parentTaskId);
      return {ok: true, message: `Restored "${task.title}"`};
    },
    redo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `"${task.title}" is already in Trash.`};
      }
      await taskService.deleteTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Moved "${task.title}" back to Trash`};
    },
  });
}

export function recordTaskRestoredUndo(task: Task): void {
  useUndoStore.getState().pushEntry({
    type: 'restore_task',
    label: `Restore "${task.title}"`,
    undo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `"${task.title}" is already in Trash or removed.`};
      }
      await taskService.deleteTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Moved "${task.title}" back to Trash`};
    },
    redo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current) {
        return {ok: false, message: `"${task.title}" was permanently deleted.`};
      }
      if (!current.deletedAt) {
        return {ok: false, message: `"${task.title}" is already restored.`};
      }
      await taskService.restoreTask(task.id);
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {ok: true, message: `Restored "${task.title}"`};
    },
  });
}

export function recordTaskMovedUndo(before: Task, after: Task): void {
  let expectedAfterUpdatedAt = after.updatedAt;
  let expectedBeforeUpdatedAt = before.updatedAt;

  useUndoStore.getState().pushEntry({
    type: 'move_task',
    label: `Move "${after.title}"`,
    undo: async () => {
      const current = await taskService.getTask(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${after.title}" is no longer available.`};
      }
      if (current.updatedAt !== expectedAfterUpdatedAt) {
        return {
          ok: false,
          message: `Task "${after.title}" changed after moving; undo skipped.`,
        };
      }
      const reverted = await taskService.moveTaskToProject(
        before.id,
        before.projectId,
        before.sectionId,
      );
      expectedBeforeUpdatedAt = reverted.updatedAt;
      await syncAfterMutation([before.projectId, after.projectId], before.parentTaskId);
      return {ok: true, message: `Moved "${after.title}" back`};
    },
    redo: async () => {
      const current = await taskService.getTask(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${after.title}" is no longer available.`};
      }
      if (current.updatedAt !== expectedBeforeUpdatedAt) {
        return {
          ok: false,
          message: `Task "${after.title}" changed externally; redo skipped.`,
        };
      }
      const reapplied = await taskService.moveTaskToProject(
        after.id,
        after.projectId,
        after.sectionId,
      );
      expectedAfterUpdatedAt = reapplied.updatedAt;
      await syncAfterMutation([before.projectId, after.projectId], after.parentTaskId);
      return {ok: true, message: `Redid moving "${after.title}"`};
    },
  });
}

export function recordTasksReorderedUndo(
  beforeIds: string[],
  afterIds: string[],
  parentTaskId: string | null = null,
): void {
  useUndoStore.getState().pushEntry({
    type: 'reorder_tasks',
    label: 'Reorder tasks',
    undo: async () => {
      await taskService.reorderTasks({taskIds: beforeIds, parentTaskId});
      await syncAfterMutation([], parentTaskId);
      return {ok: true, message: 'Restored previous task order'};
    },
    redo: async () => {
      await taskService.reorderTasks({taskIds: afterIds, parentTaskId});
      await syncAfterMutation([], parentTaskId);
      return {ok: true, message: 'Reapplied task order'};
    },
  });
}

export function recordLabelToggledUndo(
  task: Task,
  labelId: string,
  labelName: string,
  assigned: boolean,
): void {
  useUndoStore.getState().pushEntry({
    type: assigned ? 'assign_label' : 'remove_label',
    label: assigned ? `Add label #${labelName}` : `Remove label #${labelName}`,
    undo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (assigned) {
        await labelService.removeLabelFromTask(task.id, labelId);
      } else {
        await labelService.assignLabelToTask(task.id, labelId);
      }
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {
        ok: true,
        message: assigned ? `Removed #${labelName}` : `Restored #${labelName}`,
      };
    },
    redo: async () => {
      const current = await taskService.getTask(task.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Task "${task.title}" is no longer available.`};
      }
      if (assigned) {
        await labelService.assignLabelToTask(task.id, labelId);
      } else {
        await labelService.removeLabelFromTask(task.id, labelId);
      }
      await syncAfterMutation([task.projectId], task.parentTaskId);
      return {
        ok: true,
        message: assigned ? `Added #${labelName}` : `Removed #${labelName}`,
      };
    },
  });
}

export function recordProjectCreatedUndo(created: Project): void {
  let latestUpdatedAt = created.updatedAt;
  useUndoStore.getState().pushEntry({
    type: 'create_project',
    label: `Create project "${created.name}"`,
    undo: async () => {
      const current = await projectService.getProject(created.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Project "${created.name}" was already deleted.`};
      }
      if (current.updatedAt !== latestUpdatedAt) {
        return {
          ok: false,
          message: `Project "${created.name}" was modified after creation; undo skipped.`,
        };
      }
      await projectService.deleteProject(created.id, 'move_to_inbox');
      await syncAfterMutation([created.id]);
      return {ok: true, message: `Undid creating project "${created.name}"`};
    },
    redo: async () => {
      const restored = await projectService.restoreProject(created.id).catch(() => null);
      if (!restored) {
        return {
          ok: false,
          message: `Project "${created.name}" could not be restored.`,
        };
      }
      latestUpdatedAt = restored.updatedAt;
      await syncAfterMutation([restored.id]);
      return {ok: true, message: `Restored project "${created.name}"`};
    },
  });
}

export function recordProjectUpdatedUndo(before: Project, after: Project): void {
  let expectedAfterUpdatedAt = after.updatedAt;
  let expectedBeforeUpdatedAt = before.updatedAt;

  useUndoStore.getState().pushEntry({
    type: 'update_project',
    label: `Update project "${after.name}"`,
    undo: async () => {
      const current = await projectService.getProject(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Project "${after.name}" no longer exists.`};
      }
      if (current.updatedAt !== expectedAfterUpdatedAt) {
        return {
          ok: false,
          message: `Project "${after.name}" changed externally; undo skipped.`,
        };
      }
      const reverted = await projectService.updateProject({
        id: before.id,
        name: before.name,
        description: before.description,
        color: before.color,
        icon: before.icon,
        viewType: before.viewType,
        isFavorite: before.isFavorite,
      });
      expectedBeforeUpdatedAt = reverted.updatedAt;
      await syncAfterMutation([before.id]);
      return {ok: true, message: `Reverted project "${before.name}"`};
    },
    redo: async () => {
      const current = await projectService.getProject(after.id).catch(() => null);
      if (!current || current.deletedAt) {
        return {ok: false, message: `Project "${after.name}" no longer exists.`};
      }
      if (current.updatedAt !== expectedBeforeUpdatedAt) {
        return {
          ok: false,
          message: `Project "${after.name}" changed externally; redo skipped.`,
        };
      }
      const reapplied = await projectService.updateProject({
        id: after.id,
        name: after.name,
        description: after.description,
        color: after.color,
        icon: after.icon,
        viewType: after.viewType,
        isFavorite: after.isFavorite,
      });
      expectedAfterUpdatedAt = reapplied.updatedAt;
      await syncAfterMutation([after.id]);
      return {ok: true, message: `Reapplied updates to "${after.name}"`};
    },
  });
}

export function recordProjectDeletedUndo(
  project: Project,
  mode: DeleteProjectMode,
  affectedTasks: Array<{id: string; projectId: string | null; sectionId: string | null}>,
): void {
  useUndoStore.getState().pushEntry({
    type: 'delete_project',
    label: `Delete project "${project.name}"`,
    undo: async () => {
      const restored = await projectService.restoreProject(project.id).catch(() => null);
      if (!restored) {
        return {
          ok: false,
          message: `Project "${project.name}" could not be restored.`,
        };
      }
      for (const snap of affectedTasks) {
        if (mode === 'soft_delete_tasks') {
          await taskService.restoreTask(snap.id).catch(() => undefined);
        }
        await taskService
          .moveTaskToProject(snap.id, snap.projectId, snap.sectionId)
          .catch(() => undefined);
      }
      await syncAfterMutation([project.id]);
      return {ok: true, message: `Restored project "${project.name}"`};
    },
    redo: async () => {
      await projectService.deleteProject(project.id, mode);
      await syncAfterMutation([project.id]);
      return {ok: true, message: `Deleted project "${project.name}"`};
    },
  });
}
