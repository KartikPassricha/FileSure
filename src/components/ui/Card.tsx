import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  padded?: boolean;
  className?: string;
}

export function Card({
  children,
  title,
  subtitle,
  action,
  padded = false,
  className = '',
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || action);
  const classes = ['card', padded && !hasHeader ? 'card--padded' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={classes}>
      {hasHeader && (
        <div className="card__header">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {hasHeader ? <div className="card__body">{children}</div> : children}
    </section>
  );
}
