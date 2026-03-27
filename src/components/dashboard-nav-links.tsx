"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type DashboardNavLinksProps = {
  admin: boolean;
  showMembersLink: boolean;
};

type NavItem = {
  href: string;
  label: string;
  match: (pathname: string) => boolean;
  priority: "primary" | "secondary";
};

const text = {
  projects: "\u9879\u76ee\u5de5\u4f5c\u53f0",
  create: "\u521b\u5efa\u8bbf\u8c08",
  members: "\u6210\u5458\u7ba1\u7406",
  users: "\u7528\u6237\u7ba1\u7406",
  workspaces: "\u5de5\u4f5c\u7a7a\u95f4",
  integrations: "API \u914d\u7f6e",
  system: "\u7cfb\u7edf\u4fe1\u606f",
};

function isProjectWorkbench(pathname: string) {
  return pathname.startsWith("/projects/") && !pathname.startsWith("/projects/new");
}

export function DashboardNavLinks({ admin, showMembersLink }: DashboardNavLinksProps) {
  const pathname = usePathname();
  const isProjectsHome = pathname === "/projects";
  const items: NavItem[] = [
    {
      href: "/projects",
      label: text.projects,
      match: (current) => current === "/projects" || isProjectWorkbench(current),
      priority: "primary",
    },
    {
      href: "/projects/new",
      label: text.create,
      match: (current) => current === "/projects/new",
      priority: "primary",
    },
  ];

  if (showMembersLink) {
    items.push({
      href: "/workspace/members",
      label: text.members,
      match: (current) => current.startsWith("/workspace/members"),
      priority: "primary",
    });
  }

  if (admin) {
    items.push(
      {
        href: "/admin/workspaces",
        label: text.workspaces,
        match: (current) => current.startsWith("/admin/workspaces"),
        priority: "secondary",
      },
      {
        href: "/admin/users",
        label: text.users,
        match: (current) => current.startsWith("/admin/users"),
        priority: "secondary",
      },
      {
        href: "/admin/settings/integrations",
        label: text.integrations,
        match: (current) => current.startsWith("/admin/settings/integrations"),
        priority: "secondary",
      },
      {
        href: "/admin/system",
        label: text.system,
        match: (current) => current.startsWith("/admin/system"),
        priority: "secondary",
      },
    );
  }

  const visibleItems = isProjectsHome ? items.filter((item) => item.priority === "primary") : items;

  return (
    <nav aria-label="\u4e3b\u5bfc\u822a" className="nav-links dashboard-command-links">
      {visibleItems.map((item) => {
        const active = item.match(pathname);

        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`nav-link command-link command-link-${item.priority}${active ? " active" : ""}`}
            href={item.href}
            key={item.href}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
