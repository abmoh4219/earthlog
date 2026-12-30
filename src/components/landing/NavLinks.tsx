"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The sections in the top bar, with the one the reader is in marked. */
export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <ul className="hidden items-center gap-3 text-sm text-dust/75 md:flex">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            aria-current={path === l.href ? "page" : undefined}
            className="block border-b-2 border-transparent px-1.5 py-2 transition-colors hover:text-moon aria-[current=page]:border-moon aria-[current=page]:text-moon"
          >
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
