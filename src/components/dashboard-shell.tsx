import Link from "next/link";
import { type User } from "@prisma/client";
import { isAdmin } from "@/lib/auth";
import { type WorkspaceContext } from "@/lib/workspaces";
import { LogoutButton } from "@/components/logout-button";
import { ThemeTogglePill } from "@/components/theme-toggle-pill";

type DashboardShellProps = {
  user: User;
  workspaceContext: WorkspaceContext;
  children: React.ReactNode;
};

const text = {
  brandMark: "AI",
  brandTitle: "慧达",
  brandSubtitle: "智慧调研，随时可达",
  projects: "项目工作台",
  create: "创建访谈",
  members: "成员管理",
  users: "用户管理",
  workspaces: "工作空间",
  integrations: "API 配置",
  system: "系统信息",
};

export function DashboardShell({ user, workspaceContext, children }: DashboardShellProps) {
  const admin = isAdmin(user);
  const showMembersLink = admin || workspaceContext.canManageMembers;

  return (
    <div className="dashboard-shell app-shell">
      <div className="ambient-grid" />
      <header className="dashboard-nav">
        <div className="nav-left">
          <Link className="brand-block" href="/projects" title={text.brandSubtitle}>
            <span className="brand-mark">{text.brandMark}</span>
            <span className="brand-copy">
              <strong className="brand-title">{text.brandTitle}</strong>
              <small className="brand-subtitle">{text.brandSubtitle}</small>
            </span>
          </Link>
        </div>

        <nav aria-label="主导航" className="nav-links">
          <Link className="nav-link" href="/projects">
            {text.projects}
          </Link>
          <Link className="nav-link" href="/projects/new">
            {text.create}
          </Link>
          {showMembersLink ? (
            <Link className="nav-link" href="/workspace/members">
              {text.members}
            </Link>
          ) : null}
          {admin ? (
            <>
              <Link className="nav-link" href="/admin/workspaces">
                {text.workspaces}
              </Link>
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
          <ThemeTogglePill name={user.name} roleLabel={workspaceContext.currentRoleLabel} />
          <LogoutButton />
        </div>
      </header>

      <main className="dashboard-main">{children}</main>
    </div>
  );
}
