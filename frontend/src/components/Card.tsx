import type { ReactNode } from "react";

interface CardProps {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Карточка-панель: заголовок + действия + тело. */
export function Card({ title, sub, actions, children, className = "", bodyClassName = "" }: CardProps) {
  return (
    <section className={`card ${className}`.trim()}>
      {(title || actions) && (
        <div className="card__header">
          <div>
            {title && <h3 className="card__title">{title}</h3>}
            {sub && <div className="card__sub">{sub}</div>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </div>
      )}
      <div className={`card__body ${bodyClassName}`.trim() || undefined}>{children}</div>
    </section>
  );
}
