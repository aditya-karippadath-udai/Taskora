import {cn} from '@/utils/cn';

export interface TaskoraLogoProps {
  className?: string;
  size?: number;
}

export function TaskoraLogo({className, size = 26}: TaskoraLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        className="fill-surface-secondary stroke-border-default"
        strokeWidth="1.5"
      />
      <path
        d="M8.5 10.5H23.5"
        className="stroke-accent-primary"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M16 10.5V22.5"
        className="stroke-content-main"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M19.5 18.75L21.5 20.75L25 16.25"
        className="stroke-accent-secondary"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
