"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DashboardNavLinks } from "@/components/dashboard-nav-links";
import { LogoutButton } from "@/components/logout-button";
import { ThemeTogglePill } from "@/components/theme-toggle-pill";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { type WorkspaceContext } from "@/lib/workspaces";

type DashboardTopbarProps = {
  admin: boolean;
  showMembersLink: boolean;
  userName: string;
  workspaceContext: WorkspaceContext;
};

const text = {
  brandMark: "AI",
  brandTitle: "\u6167\u8fbe",
  brandSubtitle: "\u667a\u80fd\u8c03\u7814\uff0c\u968f\u65f6\u53ef\u8bbf",
  workspaceLabel: "\u5de5\u4f5c\u7a7a\u95f4",
  permissionLabel: "\u6743\u9650",
};

export function DashboardTopbar({
  admin,
  showMembersLink,
  userName,
  workspaceContext,
}: DashboardTopbarProps) {
  const pathname = usePathname();
  const isProjectsHome = pathname === "/projects";

  return (
    <header
      className={`dashboard-nav dashboard-command-strip ${
        isProjectsHome ? "dashboard-command-strip-home" : "dashboard-command-strip-inner"
      }`}
    >
      <div className="nav-left dashboard-topbar-leading">
        {isProjectsHome ? (
          <Link className="brand-block dashboard-topbar-brand" href="/projects" title={text.brandSubtitle}>
            <span className="brand-mark">{text.brandMark}</span>
            <span className="brand-copy">
              <strong className="brand-title">{text.brandTitle}</strong>
              <small className="brand-subtitle">{text.brandSubtitle}</small>
            </span>
          </Link>
        ) : (
          <div aria-label={text.workspaceLabel} className="dashboard-topbar-context">
            <span className="dashboard-topbar-context-label">{text.workspaceLabel}</span>
            <WorkspaceSwitcher
              activeValue={workspaceContext.activeWorkspaceValue}
              isAdmin={admin}
              variant="toolbar"
              workspaces={workspaceContext.accessibleWorkspaces}
            />
            <div className="dashboard-topbar-user">
              <strong className="dashboard-topbar-user-name">{userName}</strong>
              <span className="dashboard-topbar-user-meta">
                {text.permissionLabel}：{workspaceContext.currentRoleLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      <DashboardNavLinks admin={admin} showMembersLink={showMembersLink} />

      <div className="nav-right dashboard-command-actions dashboard-topbar-tools">
        <ThemeTogglePill compact />
        <LogoutButton compact />
      </div>
    </header>
  );
}

