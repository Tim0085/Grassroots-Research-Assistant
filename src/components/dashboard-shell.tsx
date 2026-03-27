import { type User } from "@prisma/client";
import { isAdmin } from "@/lib/auth";
import { DashboardTopbar } from "@/components/dashboard-topbar";
import { type WorkspaceContext } from "@/lib/workspaces";

type DashboardShellProps = {
  user: User;
  workspaceContext: WorkspaceContext;
  children: React.ReactNode;
};

export function DashboardShell({ user, workspaceContext, children }: DashboardShellProps) {
  const admin = isAdmin(user);
  const showMembersLink = admin || workspaceContext.canManageMembers;

  return (
    <div className="dashboard-shell app-shell">
      <div className="ambient-grid" />
      <DashboardTopbar
        admin={admin}
        showMembersLink={showMembersLink}
        userName={user.name}
        workspaceContext={workspaceContext}
      />

      <main className="dashboard-main">{children}</main>
    </div>
  );
}
