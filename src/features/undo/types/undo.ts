export type UndoOperationType =
  | 'create_task'
  | 'update_task'
  | 'complete_task'
  | 'reopen_task'
  | 'delete_task'
  | 'restore_task'
  | 'move_task'
  | 'reorder_tasks'
  | 'assign_label'
  | 'remove_label'
  | 'create_project'
  | 'update_project'
  | 'delete_project';

export interface UndoHistoryEntry {
  id: string;
  type: UndoOperationType;
  label: string;
  timestamp: number;
  undo: () => Promise<{ok: boolean; message: string}>;
  redo: () => Promise<{ok: boolean; message: string}>;
}
