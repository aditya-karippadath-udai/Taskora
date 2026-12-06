import type {ReactNode} from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FolderInput,
  MoreHorizontal,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {IconButton} from '@/components/ui/icon-button';
import type {Task} from '@/features/tasks/types/task';

export interface TaskMenuHandlers {
  onOpenDetails: (task: Task) => void;
  onEdit: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onToggleFavorite: (task: Task) => void;
  onMoveTo?: (task: Task) => void;
  onDuplicate: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskContextMenuWrapper({
  task,
  handlers,
  children,
}: {
  task: Task;
  handlers: TaskMenuHandlers;
  children: ReactNode;
}) {
  const isCompleted = task.status === 'completed';

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem onSelect={() => handlers.onOpenDetails(task)}>
          <Eye className="h-4 w-4 text-content-secondary" />
          <span>Open Details</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onEdit(task)}>
          <Edit3 className="h-4 w-4 text-content-secondary" />
          <span>Edit Task</span>
        </ContextMenuItem>
        {handlers.onMoveTo && (
          <ContextMenuItem onSelect={() => handlers.onMoveTo?.(task)}>
            <FolderInput className="h-4 w-4 text-content-secondary" />
            <span>Move to...</span>
          </ContextMenuItem>
        )}
        <ContextMenuItem onSelect={() => handlers.onToggleComplete(task)}>
          {isCompleted ? (
            <>
              <RotateCcw className="h-4 w-4 text-content-secondary" />
              <span>Reopen Task</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 text-accent-secondary" />
              <span>Complete Task</span>
            </>
          )}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onToggleFavorite(task)}>
          <Star className="h-4 w-4 text-status-warning" />
          <span>{task.isFavorite ? 'Remove Favorite' : 'Mark as Favorite'}</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onDuplicate(task)}>
          <Copy className="h-4 w-4 text-content-secondary" />
          <span>Duplicate Task</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => handlers.onDelete(task)}
          className="text-status-danger focus:text-status-danger"
        >
          <Trash2 className="h-4 w-4" />
          <span>Move to Trash</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function TaskActionsDropdown({task, handlers}: {task: Task; handlers: TaskMenuHandlers}) {
  const isCompleted = task.status === 'completed';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton
          label={`Actions for ${task.title}`}
          size="sm"
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal className="h-4 w-4" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => handlers.onOpenDetails(task)}>
          <Eye className="h-4 w-4 text-content-secondary" />
          <span>Open Details</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onEdit(task)}>
          <Edit3 className="h-4 w-4 text-content-secondary" />
          <span>Edit Task</span>
        </DropdownMenuItem>
        {handlers.onMoveTo && (
          <DropdownMenuItem onSelect={() => handlers.onMoveTo?.(task)}>
            <FolderInput className="h-4 w-4 text-content-secondary" />
            <span>Move to...</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => handlers.onToggleComplete(task)}>
          {isCompleted ? (
            <>
              <RotateCcw className="h-4 w-4 text-content-secondary" />
              <span>Reopen Task</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 text-accent-secondary" />
              <span>Complete Task</span>
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onToggleFavorite(task)}>
          <Star className="h-4 w-4 text-status-warning" />
          <span>{task.isFavorite ? 'Remove Favorite' : 'Mark as Favorite'}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onDuplicate(task)}>
          <Copy className="h-4 w-4 text-content-secondary" />
          <span>Duplicate Task</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => handlers.onDelete(task)}
          className="text-status-danger focus:text-status-danger"
        >
          <Trash2 className="h-4 w-4" />
          <span>Move to Trash</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
