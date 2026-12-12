import {toast} from 'sonner';
import {useUndoStore} from '@/features/undo/stores/undoStore';

export function toastWithUndo(message: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  toast.success(message, {
    action: {
      label: 'Undo',
      onClick: () => {
        void useUndoStore
          .getState()
          .undoLast()
          .then((res) => {
            if (res.ok) {
              toast.success(res.message);
            } else {
              toast.warning(res.message);
            }
          });
      },
    },
  });
}

export async function performUndoWithFeedback(): Promise<void> {
  const result = await useUndoStore.getState().undoLast();
  if (typeof window === 'undefined') return;
  if (result.ok) {
    toast.success(result.message);
  } else {
    toast.warning(result.message);
  }
}

export async function performRedoWithFeedback(): Promise<void> {
  const result = await useUndoStore.getState().redoLast();
  if (typeof window === 'undefined') return;
  if (result.ok) {
    toast.success(result.message);
  } else {
    toast.warning(result.message);
  }
}
