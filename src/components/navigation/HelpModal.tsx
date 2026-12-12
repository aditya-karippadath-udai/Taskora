import {useNavigate} from 'react-router-dom';
import {Keyboard} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Kbd} from '@/components/common/kbd';
import {useShortcutStore} from '@/stores/shortcutStore';
import {useUIStore} from '@/stores/uiStore';
import {APP_NAME, APP_PHASE, APP_VERSION} from '@/utils/constants';
import type {ShortcutCategory} from '@/config/shortcuts';

const CATEGORY_LABELS: Record<ShortcutCategory, string> = {
  global: 'Global & Undo',
  navigation: 'Navigation',
  tasks: 'Focused Task Actions',
};

const CATEGORY_ORDER: ShortcutCategory[] = ['global', 'navigation', 'tasks'];

export function HelpModal() {
  const navigate = useNavigate();
  const isHelpOpen = useUIStore((state) => state.isHelpOpen);
  const isShortcutsOpen = useUIStore((state) => state.isShortcutsOpen);
  const closeHelp = useUIStore((state) => state.closeHelp);
  const closeShortcuts = useUIStore((state) => state.closeShortcuts);
  const getAllShortcuts = useShortcutStore((state) => state.getAllShortcuts);

  const open = isHelpOpen || isShortcutsOpen;
  const shortcuts = getAllShortcuts();

  const handleClose = () => {
    closeHelp();
    closeShortcuts();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleClose();
        }
      }}
    >
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <Keyboard className="h-5 w-5" />
            <DialogTitle>{APP_NAME} Help &amp; Keyboard Shortcuts</DialogTitle>
          </div>
          <DialogDescription>
            {APP_PHASE} · Version {APP_VERSION}. Task action shortcuts are automatically disabled
            while typing inside text inputs.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {CATEGORY_ORDER.map((category) => {
            const entries = shortcuts.filter((item) => item.category === category);
            return (
              <div key={category} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                  {CATEGORY_LABELS[category]}
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/40">
                  {entries.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 px-3.5 py-2 text-sm"
                    >
                      <span className="text-content-main">{item.action}</span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {item.keys.map((key, idx) => (
                          <span
                            key={`${item.id}-${key}-${idx}`}
                            className="inline-flex items-center gap-1"
                          >
                            {idx > 0 && <span className="text-content-muted text-xs">+</span>}
                            <Kbd>{key}</Kbd>
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              handleClose();
              navigate('/settings?tab=shortcuts');
            }}
          >
            Customize Shortcuts
          </Button>
          <Button variant="primary" onClick={handleClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
