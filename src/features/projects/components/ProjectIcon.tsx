import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Compass,
  Cpu,
  Folder,
  GraduationCap,
  Layers,
  Lightbulb,
  Microscope,
  Rocket,
  Target,
  Terminal,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {cn} from '@/utils/cn';

const ICON_MAP: Record<string, LucideIcon> = {
  folder: Folder,
  code: Terminal,
  'book-open': BookOpen,
  target: Target,
  briefcase: Briefcase,
  microscope: Microscope,
  rocket: Rocket,
  layers: Layers,
  compass: Compass,
  wrench: Wrench,
  'graduation-cap': GraduationCap,
  calendar: Calendar,
  'check-square': CheckSquare,
  cpu: Cpu,
  lightbulb: Lightbulb,
  award: Award,
};

export function ProjectIcon({
  icon,
  color,
  className,
}: {
  icon: string;
  color?: string;
  className?: string;
}) {
  const Icon = ICON_MAP[icon] ?? Folder;
  return (
    <Icon
      className={cn('h-4 w-4 shrink-0', className)}
      style={color ? {color} : undefined}
      aria-hidden="true"
    />
  );
}
