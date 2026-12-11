import {useState} from 'react';
import {Lock, ShieldAlert} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

interface EncryptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'encrypt' | 'decrypt';
  fileName?: string;
  onConfirm: (password: string) => void;
}

export function EncryptionDialog({
  open,
  onOpenChange,
  mode,
  fileName,
  onConfirm,
}: EncryptionDialogProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter a password.');
      return;
    }
    if (mode === 'encrypt') {
      if (password.length < 6) {
        setError('Use at least 6 characters for backup encryption.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }
    setError(null);
    onConfirm(password);
    setPassword('');
    setConfirmPassword('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-accent-primary" />
            {mode === 'encrypt' ? 'Encrypt Backup Archive' : 'Unlock Encrypted Backup'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'encrypt'
              ? 'Protect this .taskora-backup archive with authenticated AES-256-GCM encryption.'
              : `Enter the password to decrypt ${fileName ?? 'this backup archive'}.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'encrypt' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-status-warning/30 bg-status-warning-subtle p-3 text-xs text-content-main">
              <ShieldAlert className="h-4 w-4 shrink-0 text-status-warning mt-0.5" />
              <p>
                Taskora never stores or recovers backup passwords. If you forget this password, the
                encrypted backup cannot be restored.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-medium text-content-secondary" htmlFor="enc-password">
              Password
            </label>
            <Input
              id="enc-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter backup password"
              autoFocus
            />
          </div>

          {mode === 'encrypt' && (
            <div className="space-y-2">
              <label
                className="text-xs font-medium text-content-secondary"
                htmlFor="enc-password-confirm"
              >
                Confirm Password
              </label>
              <Input
                id="enc-password-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter backup password"
              />
            </div>
          )}

          {error && <p className="text-xs text-status-danger">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{mode === 'encrypt' ? 'Apply Password' : 'Unlock'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
