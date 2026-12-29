import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

interface Props {
  icon: IconName;
  title: string;
  children: ReactNode;
  /** Links or buttons for what to do next. */
  actions?: ReactNode;
}

export function EmptyState({ icon, title, children, actions }: Props) {
  return (
    <section className="empty-state">
      <span className="empty-icon"><Icon name={icon} /></span>
      <h2>{title}</h2>
      <p>{children}</p>
      {actions && <div className="button-row">{actions}</div>}
    </section>
  );
}
