import {
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Flag,
  Flame,
  Folder,
  Layers,
  Repeat,
  Star,
  Tag,
  Zap,
} from 'lucide-react';
import {cn} from '@/utils/cn';

export const FILTER_ICON_OPTIONS = [
  {id: 'filter', label: 'Filter', Icon: Filter},
  {id: 'flame', label: 'Urgent', Icon: Flame},
  {id: 'star', label: 'Star', Icon: Star},
  {id: 'clock', label: 'Clock', Icon: Clock},
  {id: 'calendar', label: 'Calendar', Icon: Calendar},
  {id: 'flag', label: 'Flag', Icon: Flag},
  {id: 'folder', label: 'Folder', Icon: Folder},
  {id: 'tag', label: 'Tag', Icon: Tag},
  {id: 'repeat', label: 'Recurring', Icon: Repeat},
  {id: 'bell', label: 'Reminder', Icon: Bell},
  {id: 'bookmark', label: 'Bookmark', Icon: Bookmark},
  {id: 'zap', label: 'Focus', Icon: Zap},
  {id: 'check-circle', label: 'Completed', Icon: CheckCircle2},
  {id: 'layers', label: 'Layers', Icon: Layers},
] as const;

export const FILTER_COLOR_OPTIONS = [
  '#3B82F6',
  '#16A34A',
  '#EF4444',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#64748B',
];

export function FilterIcon({
  icon,
  color,
  className,
}: {
  icon?: string;
  color?: string;
  className?: string;
}) {
  const found = FILTER_ICON_OPTIONS.find((item) => item.id === icon) ?? FILTER_ICON_OPTIONS[0];
  const Icon = found.Icon;
  return (
    <Icon
      className={cn('h-3.5 w-3.5 shrink-0', className)}
      style={color ? {color} : undefined}
      aria-hidden="true"
    />
  );
}
