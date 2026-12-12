import {useState} from 'react';
import {AlertCircle, Keyboard, RotateCcw} from 'lucide-react';
import {toast} from 'sonner';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Kbd} from '@/components/common/kbd';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  formatShortcutCombo,
  keyboardEventToKeys,
  type ShortcutActionId,
  type ShortcutCategory,
} from '@/config/shortcuts';
import {useShortcutStore} from '@/stores/shortcutStore';
import {cn} from '@/utils/cn';

const CATEGORY_META: Record<ShortcutCategory, {title: string; description: string}> = {
  global: {
    title: 'Global & Undo Shortcuts',
    description:
      'Always available across views to launch Command Palette, Search, Quick Add, or undo.',
  },
  navigation: {
    title: 'Workspace Navigation',
    description: 'Jump directly between core task views and Settings.',
  },
  tasks: {
    title: 'Focused Task Actions',
    description: 'Single-key actions applied to the currently focused or selected task.',
  },
};

const CATEGORY_ORDER: ShortcutCategory[] = ['global', 'navigation', 'tasks'];

export function ShortcutSettingsSection() {
  const customBindings = useShortcutStore((s) => s.customBindings);
  const getAllShortcuts = useShortcutStore((s) => s.getAllShortcuts);
  const setBinding = useShortcutStore((s) => s.setBinding);
  const resetBinding = useShortcutStore((s) => s.resetBinding);
  const resetAllBindings = useShortcutStore((s) => s.resetAllBindings);

  const [capturingId, setCapturingId] = useState<ShortcutActionId | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const allShortcuts = getAllShortcuts();
  const hasCustomizations = Object.keys(customBindings).length > 0;

  const handleCaptureKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    actionId: ShortcutActionId,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (event.key === 'Escape') {
      setCapturingId(null);
      setErrorMsg(null);
      return;
    }

    const keys = keyboardEventToKeys({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
    });

    if (keys.length === 0) {
      return;
    }

    const result = setBinding(actionId, keys);
    if (!result.ok) {
      setErrorMsg(result.error ?? 'Unable to assign shortcut.');
      return;
    }

    setErrorMsg(null);
    setCapturingId(null);
    toast.success(`Shortcut updated to ${formatShortcutCombo(keys)}`);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-accent-primary" />
              Keyboard Shortcuts
            </CardTitle>
            <CardDescription>
              Customize keyboard bindings. OS-reserved combinations (such as Ctrl+Q or Alt+F4) and
              duplicate bindings are blocked automatically.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!hasCustomizations}
            onClick={() => {
              resetAllBindings();
              setCapturingId(null);
              setErrorMsg(null);
              toast.success('All keyboard shortcuts restored to defaults');
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All Defaults
          </Button>
        </CardHeader>
        {errorMsg && (
          <CardContent className="pt-0">
            <div className="flex items-center gap-2 rounded-lg border border-status-danger/35 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          </CardContent>
        )}
      </Card>

      {CATEGORY_ORDER.map((category) => {
        const meta = CATEGORY_META[category];
        const items = allShortcuts.filter((entry) => entry.category === category);

        return (
          <Card key={category}>
            <CardHeader>
              <CardTitle className="text-base">{meta.title}</CardTitle>
              <CardDescription>{meta.description}</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border-subtle pt-0">
              {items.map((entry) => {
                const defaultEntry = DEFAULT_KEYBOARD_SHORTCUTS.find((d) => d.id === entry.id);
                const isCustomized = Boolean(customBindings[entry.id]);
                const isCapturing = capturingId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-content-main">{entry.action}</span>
                      {isCustomized && <Badge variant="primary">Custom</Badge>}
                      {entry.customizable === false && (
                        <span className="text-[11px] text-content-muted">Fixed</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isCapturing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            readOnly
                            autoFocus
                            data-shortcut-recorder="true"
                            aria-label={`Press new shortcut for ${entry.action}`}
                            value="Press new key..."
                            onKeyDown={(e) => handleCaptureKeyDown(e, entry.id)}
                            onBlur={() => setCapturingId(null)}
                            className="h-8 w-40 rounded-md border border-accent-primary bg-accent-primary-subtle/30 px-2.5 text-center font-mono text-xs text-accent-primary focus:outline-none"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCapturingId(null);
                              setErrorMsg(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1">
                            {entry.keys.map((key, idx) => (
                              <span
                                key={`${entry.id}-${key}-${idx}`}
                                className="inline-flex items-center gap-1"
                              >
                                {idx > 0 && <span className="text-xs text-content-muted">+</span>}
                                <Kbd>{key}</Kbd>
                              </span>
                            ))}
                          </span>

                          {entry.customizable !== false && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setErrorMsg(null);
                                setCapturingId(entry.id);
                              }}
                              className={cn('h-7 px-2.5 text-xs')}
                            >
                              Rebind
                            </Button>
                          )}

                          {isCustomized && defaultEntry && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title={`Reset to ${formatShortcutCombo(defaultEntry.keys)}`}
                              onClick={() => {
                                resetBinding(entry.id);
                                setErrorMsg(null);
                                toast.success(`Reset "${entry.action}" to default`);
                              }}
                              className="h-7 px-2 text-xs text-content-muted hover:text-content-main"
                            >
                              Reset
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
