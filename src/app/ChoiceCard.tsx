import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

interface Props {
  icon: IconName;
  title: string;
  children: ReactNode;
  /** Where it leads: an address, or an action to run first. */
  to: string | (() => Promise<void>);
}

/** One of a few ways to go on. The whole card can be clicked. */
export function ChoiceCard({ icon, title, children, to }: Props) {
  return (
    <li className="card choice-card">
      <span className="empty-icon"><Icon name={icon} /></span>
      <h2>
        {typeof to === "string" ? <Link href={to}>{title}</Link> : <form action={to}><button>{title}</button></form>}
      </h2>
      <p>{children}</p>
      <Icon name="arrow" />
    </li>
  );
}
