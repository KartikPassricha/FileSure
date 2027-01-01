import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'teal' | 'navy' | 'amber';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  title?: string;
}

export function Badge({
  children,
  variant = 'neutral',
  dot = false,
  title,
}: BadgeProps) {
  return (
    <span className={`badge badge--${variant}`} title={title}>
      {dot && <span className="badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
