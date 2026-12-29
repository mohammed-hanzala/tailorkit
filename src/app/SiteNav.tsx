"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon.tsx";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Applications", icon: "dashboard" },
  { href: "/profile", label: "Master Profile", icon: "profile" },
  { href: "/profile/import", label: "Import", icon: "import" },
  { href: "/account", label: "Account", icon: "account" },
];

/** Applications are opened from the first page, so they count as part of it. */
const isActive = (href: string, pathname: string) =>
  pathname === href || (href === "/" && pathname.startsWith("/applications"));

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav className="site-nav" aria-label="Main">
      {LINKS.map(({ href, label, icon }) => (
        <Link key={href} href={href} aria-current={isActive(href, pathname) ? "page" : undefined}>
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
