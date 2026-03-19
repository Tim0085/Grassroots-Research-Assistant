import { redirect } from "next/navigation";
import { WorkspaceMemberRole } from "@prisma/client";
import { WorkspaceMembersManager } from "@/components/workspace-members-manager";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getWorkspaceContext } from "@/lib/workspaces";

export default async function WorkspaceMembersPage() {
  const user = await requireUser();
  const workspaceContext = await getWorkspaceContext(user);
  const admin = isAdmin(user);

  if (!admin && !workspaceContext.canManageMembers) {
    redirect("/projects");
  }

  if (workspaceContext.mode !== "WORKSPACE" || !workspaceContext.activeWorkspaceId) {
    return (
      <WorkspaceMembersManager
        currentUserId={user.id}
        initialMembers={[]}
        isAdmin={admin}
        selectionRequired
        workspaceArchivedAt={null}
        workspaceId={null}
        workspaceName={null}
      />
    );
  }

  const workspace = await prisma.workspace.findFirst({
    where: admin
      ? {
          id: workspaceContext.activeWorkspaceId,
        }
      : {
          id: workspaceContext.activeWorkspaceId,
          archivedAt: null,
          memberships: {
            some: {
              userId: user.id,
              role: WorkspaceMemberRole.LEAD,
            },
          },
        },
    select: {
      id: true,
      name: true,
      archivedAt: true,
      memberships: {
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        select: {
          userId: true,
          role: true,
          createdAt: true,
          user: {
            select: {
              name: true,
              email: true,
              role: true,
              isDisabled: true,
            },
          },
        },
      },
    },
  });

  if (!workspace) {
    redirect("/projects");
  }

  return (
    <WorkspaceMembersManager
      currentUserId={user.id}
      initialMembers={workspace.memberships.map((membership) => ({
        userId: membership.userId,
        workspaceRole: membership.role,
        joinedAt: membership.createdAt.toISOString(),
        name: membership.user.name,
        email: membership.user.email,
        globalRole: membership.user.role,
        isDisabled: membership.user.isDisabled,
      }))}
      isAdmin={admin}
      workspaceArchivedAt={workspace.archivedAt?.toISOString() ?? null}
      workspaceId={workspace.id}
      workspaceName={workspace.name}
    />
  );
}
