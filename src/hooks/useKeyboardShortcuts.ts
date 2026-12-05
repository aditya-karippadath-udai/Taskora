import {useEffect} from 'react';
import {useNavigate} from 'react-router-dom';
import {useSearchStore} from '@/stores/searchStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }
  return target.isContentEditable;
}

export function useKeyboardShortcuts(): void {
  const navigate = useNavigate();
  const isSearchOpen = useSearchStore((state) => state.isOpen);
  const toggleSearch = useSearchStore((state) => state.toggleSearch);
  const closeSearch = useSearchStore((state) => state.closeSearch);

  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const closeAllOverlays = useUIStore((state) => state.closeAllOverlays);
  const isQuickAddOpen = useUIStore((state) => state.isQuickAddOpen);
  const isTaskEditorOpen = useUIStore((state) => state.isTaskEditorOpen);
  const isAddProjectOpen = useUIStore((state) => state.isAddProjectOpen);
  const isHelpOpen = useUIStore((state) => state.isHelpOpen);
  const isShortcutsOpen = useUIStore((state) => state.isShortcutsOpen);

  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const closeDetails = useDetailsPanelStore((state) => state.closePanel);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (event.key === 'Escape') {
        if (isSearchOpen) {
          event.preventDefault();
          closeSearch();
          return;
        }
        if (
          isQuickAddOpen ||
          isTaskEditorOpen ||
          isAddProjectOpen ||
          isHelpOpen ||
          isShortcutsOpen
        ) {
          event.preventDefault();
          closeAllOverlays();
          return;
        }
        if (isDetailsOpen && !isEditableElement(event.target)) {
          event.preventDefault();
          closeDetails();
        }
        return;
      }

      if (!hasPrimaryModifier || event.altKey || event.shiftKey) {
        return;
      }

      // Allow Ctrl+K even if cursor is inside search or another non-modal input,
      // but guard navigation/action shortcuts while typing in text fields.
      if (key === 'k') {
        event.preventDefault();
        closeAllOverlays();
        toggleSearch();
        return;
      }

      if (isEditableElement(event.target)) {
        return;
      }

      switch (key) {
        case 'n':
          event.preventDefault();
          closeSearch();
          openQuickAdd(null);
          break;
        case '1':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/inbox');
          break;
        case '2':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/today');
          break;
        case '3':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/upcoming');
          break;
        case ',':
          event.preventDefault();
          closeSearch();
          closeAllOverlays();
          navigate('/settings');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    navigate,
    isSearchOpen,
    toggleSearch,
    closeSearch,
    openQuickAdd,
    closeAllOverlays,
    isQuickAddOpen,
    isTaskEditorOpen,
    isAddProjectOpen,
    isHelpOpen,
    isShortcutsOpen,
    isDetailsOpen,
    closeDetails,
  ]);
}
