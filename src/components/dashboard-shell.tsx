import Link from "next/link";
import { type User } from "@prisma/client";
import { isAdmin } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

type DashboardShellProps = {
  user: User;
  children: React.ReactNode;
};

const text = {
  brandTitle: "\u0041\u0049 \u8bbf\u8c08\u8c03\u7814\u5e73\u53f0",
  brandSubtitle: "\u771f\u4eba\u53d7\u8bbf\u8005\u8bbf\u8c08 \u00b7 \u9879\u76ee\u5de5\u4f5c\u53f0 \u00b7 \u672c\u5730\u6f14\u793a\u7248",
  projects: "\u9879\u76ee\u5de5\u4f5c\u53f0",
  create: "\u521b\u5efa\u8bbf\u8c08",
  users: "\u7528\u6237\u7ba1\u7406",
  integrations: "API \u914d\u7f6e",
  system: "\u7cfb\u7edf\u4fe1\u606f",
  admin: "\u7ba1\u7406\u5458",
  member: "\u6210\u5458",
};

export function DashboardShell({ user, children }: DashboardShellProps) {
  const admin = isAdmin(user);

  return (
    <div className="dashboard-shell app-shell">
      <div className="ambient-grid" />
      <header className="dashboard-nav">
        <div className="nav-left">
          <Link className="brand-block" href="/projects">
            <span className="brand-mark">AI</span>
            <span className="brand-copy">
              <strong className="brand-title">{text.brandTitle}</strong>
              <small className="brand-subtitle">{text.brandSubtitle}</small>
            </span>
          </Link>
        </div>

        <nav className="nav-links">
          <Link className="nav-link" href="/projects">
            {text.projects}
          </Link>
          <Link className="nav-link" href="/projects/new">
            {text.create}
          </Link>
          {admin ? (
            <>
              <Link className="nav-link" href="/admin/users">
                {text.users}
              </Link>
              <Link className="nav-link" href="/admin/settings/integrations">
                {text.integrations}
              </Link>
              <Link className="nav-link" href="/admin/system">
                {text.system}
              </Link>
            </>
          ) : null}
        </nav>

        <div className="nav-right">
          <div className="user-pill">
            <span className="badge-dot" />
            <div className="user-pill-copy">
              <strong>{user.name}</strong>
              <small>{admin ? text.admin : text.member}</small>
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="dashboard-main">{children}</main>
    </div>
  );
}
