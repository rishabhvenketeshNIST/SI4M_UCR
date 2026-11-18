"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const SDO_PAGES = [
  { href: "/sdo/overview", label: "Overview", blurb: "Landscape, standards usage, gaps and adoption at a glance" },
  { href: "/sdo/standards", label: "Standards", blurb: "Which standards are used where, and where they fall short" },
  { href: "/sdo/gaps", label: "Gap register", blurb: "Consolidated, reviewable standards gaps with evidence" },
  { href: "/sdo/prioritization", label: "Prioritization", blurb: "Transparent weighted scoring with sensitivity" },
  { href: "/sdo/roadmap", label: "Roadmap", blurb: "Near / mid / long-term standards development needs" },
  { href: "/sdo/vvuq", label: "VVUQ", blurb: "Verification, validation, monitoring and benchmarking practice" },
  { href: "/sdo/contributions", label: "Contributions", blurb: "Technical evidence packages for committees" },
];

export default function SdoNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="SDO intelligence sections" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-slate-200 dark:border-slate-800">
        {SDO_PAGES.map((p) => {
          const active = pathname.startsWith(p.href);
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                title={p.blurb}
                className={`inline-block border-b-2 px-3 py-2 text-sm font-medium ${
                  active ? "border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300" : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
