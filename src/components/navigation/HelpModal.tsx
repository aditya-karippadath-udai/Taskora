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
import {useUIStore} from '@/stores/uiStore';
import {APP_NAME, APP_PHASE, APP_VERSION} from '@/utils/constants';

const SHORTCUT_ITEMS = [
  {keys: ['Ctrl', 'K'], action: 'Open global search'},
  {keys: ['Ctrl', 'N'], action: 'Open Quick Add placeholder'},
  {keys: ['Ctrl', '1'], action: 'Navigate to Inbox'},
  {keys: ['Ctrl', '2'], action: 'Navigate to Today'},
  {keys: ['Ctrl', '3'], action: 'Navigate to Upcoming'},
  {keys: ['Ctrl', ','], action: 'Open Settings'},
  {keys: ['Esc'], action: 'Close active modal or details panel'},
];

export function HelpModal() {
  const isHelpOpen = useUIStore((state) => state.isHelpOpen);
  const isShortcutsOpen = useUIStore((state) => state.isShortcutsOpen);
  const closeHelp = useUIStore((state) => state.closeHelp);
  const closeShortcuts = useUIStore((state) => state.closeShortcuts);

  const open = isHelpOpen || isShortcutsOpen;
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <Keyboard className="h-5 w-5" />
            <DialogTitle>{APP_NAME} Help & Keyboard Shortcuts</DialogTitle>
          </div>
          <DialogDescription>
            {APP_PHASE} · Version {APP_VERSION}. Keyboard shortcuts are disabled automatically while
            typing inside text inputs.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/40">
          {SHORTCUT_ITEMS.map((item) => (
            <div
              key={item.action}
              className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
            >
              <span className="text-content-main">{item.action}</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                {item.keys.map((key, idx) => (
                  <span key={key} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-content-muted text-xs">+</span>}
                    <Kbd>{key}</Kbd>
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="primary" onClick={handleClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
