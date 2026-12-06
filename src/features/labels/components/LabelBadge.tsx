import {X} from 'lucide-react';
import type {Label} from '@/features/labels/types/label';
import {cn} from '@/utils/cn';

export function LabelBadge({
  label,
  onRemove,
  onClick,
  size = 'sm',
}: {
  label: Label;
  onRemove?: () => void;
  onClick?: () => void;
  size?: 'xs' | 'sm';
}) {
  return (
    <span
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
      style={{
        borderColor: `${label.color}4D`,
        backgroundColor: `${label.color}18`,
        color: label.color,
      }}
      className={cn(
        'inline-flex items-center gap-1 rounded border font-medium whitespace-nowrap shrink-0',
        size === 'xs' ? 'px-1.5 py-0 text-[11px] leading-4' : 'px-2 py-0.5 text-xs',
        onClick && 'cursor-pointer hover:opacity-85 transition-opacity',
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{backgroundColor: label.color}}
        aria-hidden="true"
      />
      <span className="max-w-28 truncate">{label.name}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove label ${label.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-0.5 rounded-xs hover:opacity-70 cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
