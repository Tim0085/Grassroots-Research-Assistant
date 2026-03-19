import { Prisma, User, UserRole, WorkspaceMemberRole } from "@prisma/client";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const DEFAULT_WORKSPACE_ID = "default-workspace";
export const DEFAULT_WORKSPACE_NAME = "默认工作空间";
export const ACTIVE_WORKSPACE_COOKIE = "active_workspace";
export const ALL_WORKSPACES_VALUE = "__ALL__";

export type WorkspaceOption = {
  id: string;
  name: string;
  archivedAt: string | null;
  memberRole: WorkspaceMemberRole | null;
};

export type WorkspaceContext = {
  accessibleWorkspaces: WorkspaceOption[];
  activeWorkspace: WorkspaceOption | null;
  activeWorkspaceId: string | null;
  activeWorkspaceValue: string | null;
  mode: "ALL" | "WORKSPACE" | "NONE";
  currentRoleLabel: "管理员" | "组长" | "成员";
  canManageMembers: boolean;
  canManageWorkspaces: boolean;
};

let bootstrapPromise: Promise<void> | null = null;

function isGlobalAdmin(user: Pick<User, "role"> | null | undefined) {
  return user?.role === UserRole.ADMIN;
}

function formatWorkspaceOption(input: {
  id: string;
  name: string;
  archivedAt: Date | null;
  memberRole?: WorkspaceMemberRole | null;
}): WorkspaceOption {
  return {
    id: input.id,
    name: input.name,
    archivedAt: input.archivedAt?.toISOString() ?? null,
    memberRole: input.memberRole ?? null,
  };
}

export async function ensureWorkspaceBootstrap() {
  if (bootstrapPromise) {
    return bootstrapPromise;
  }

  bootstrapPromise = (async () => {
    const workspaceCount = await prisma.workspace.count();
    if (workspaceCount > 0) {
      return;
    }

    const [users, projectCount] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
        },
      }),
      prisma.project.count(),
    ]);

    if (users.length === 0 && projectCount === 0) {
      return;
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.workspace.findUnique({
        where: { id: DEFAULT_WORKSPACE_ID },
      });

      if (!existing) {
        await tx.workspace.create({
          data: {
            id: DEFAULT_WORKSPACE_ID,
            name: DEFAULT_WORKSPACE_NAME,
          },
        });
      }

      if (users.length) {
        await tx.workspaceMembership.createMany({
          data: users.map((user) => ({
            workspaceId: DEFAULT_WORKSPACE_ID,
            userId: user.id,
            role: WorkspaceMemberRole.MEMBER,
          })),
        });
      }

      await tx.project.updateMany({
        where: {
          workspaceId: DEFAULT_WORKSPACE_ID,
        },
        data: {
          workspaceId: DEFAULT_WORKSPACE_ID,
        },
      });
    });
  })().finally(() => {
    bootstrapPromise = null;
  });

  return bootstrapPromise;
}

export function getProjectAccessWhere(user: Pick<User, "id" | "role">): Prisma.ProjectWhereInput {
  if (isGlobalAdmin(user)) {
    return {};
  }

  return {
    workspace: {
      archivedAt: null,
      memberships: {
        some: {
          userId: user.id,
        },
      },
    },
  };
}

export function getShareLinkAccessWhere(user: Pick<User, "id" | "role">): Prisma.ShareLinkWhereInput {
  if (isGlobalAdmin(user)) {
    return {};
  }

  return {
    project: {
      workspace: {
        archivedAt: null,
        memberships: {
          some: {
            userId: user.id,
          },
        },
      },
    },
  };
}

export function getSessionAccessWhere(user: Pick<User, "id" | "role">): Prisma.InterviewSessionWhereInput {
  if (isGlobalAdmin(user)) {
    return {};
  }

  return {
    project: {
      workspace: {
        archivedAt: null,
        memberships: {
          some: {
            userId: user.id,
          },
        },
      },
    },
  };
}

export async function listAccessibleWorkspaces(user: Pick<User, "id" | "role">): Promise<WorkspaceOption[]> {
  await ensureWorkspaceBootstrap();

  if (isGlobalAdmin(user)) {
    const workspaces = await prisma.workspace.findMany({
      orderBy: [{ archivedAt: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        archivedAt: true,
      },
    });

    return workspaces.map((workspace) => formatWorkspaceOption(workspace));
  }

  const memberships = await prisma.workspaceMembership.findMany({
    where: {
      userId: user.id,
      workspace: {
        archivedAt: null,
      },
    },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          archivedAt: true,
        },
      },
    },
    orderBy: [{ workspace: { name: "asc" } }],
  });

  return memberships.map((membership) =>
    formatWorkspaceOption({
      ...membership.workspace,
      memberRole: membership.role,
    }),
  );
}

export async function getWorkspaceContext(user: Pick<User, "id" | "role">): Promise<WorkspaceContext> {
  const accessibleWorkspaces = await listAccessibleWorkspaces(user);
  const cookieStore = await cookies();
  const requestedValue = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null;

  if (isGlobalAdmin(user)) {
    if (!requestedValue || requestedValue === ALL_WORKSPACES_VALUE) {
      return {
        accessibleWorkspaces,
        activeWorkspace: null,
        activeWorkspaceId: null,
        activeWorkspaceValue: ALL_WORKSPACES_VALUE,
        mode: "ALL",
        currentRoleLabel: "管理员",
        canManageMembers: false,
        canManageWorkspaces: true,
      };
    }

    const activeWorkspace = accessibleWorkspaces.find((workspace) => workspace.id === requestedValue) ?? null;
    if (!activeWorkspace) {
      return {
        accessibleWorkspaces,
        activeWorkspace: null,
        activeWorkspaceId: null,
        activeWorkspaceValue: ALL_WORKSPACES_VALUE,
        mode: "ALL",
        currentRoleLabel: "管理员",
        canManageMembers: false,
        canManageWorkspaces: true,
      };
    }

    return {
      accessibleWorkspaces,
      activeWorkspace,
      activeWorkspaceId: activeWorkspace.id,
      activeWorkspaceValue: activeWorkspace.id,
      mode: "WORKSPACE",
      currentRoleLabel: "管理员",
      canManageMembers: true,
      canManageWorkspaces: true,
    };
  }

  if (!accessibleWorkspaces.length) {
    return {
      accessibleWorkspaces: [],
      activeWorkspace: null,
      activeWorkspaceId: null,
      activeWorkspaceValue: null,
      mode: "NONE",
      currentRoleLabel: "成员",
      canManageMembers: false,
      canManageWorkspaces: false,
    };
  }

  const activeWorkspace =
    accessibleWorkspaces.find((workspace) => workspace.id === requestedValue) ?? accessibleWorkspaces[0];

  return {
    accessibleWorkspaces,
    activeWorkspace,
    activeWorkspaceId: activeWorkspace.id,
    activeWorkspaceValue: activeWorkspace.id,
    mode: "WORKSPACE",
    currentRoleLabel: activeWorkspace.memberRole === WorkspaceMemberRole.LEAD ? "组长" : "成员",
    canManageMembers: activeWorkspace.memberRole === WorkspaceMemberRole.LEAD,
    canManageWorkspaces: false,
  };
}

export async function normalizeWorkspaceSelection(
  user: Pick<User, "id" | "role">,
  requestedWorkspaceId: string,
) {
  const requestedValue = requestedWorkspaceId.trim();
  if (!requestedValue) {
    return null;
  }

  const accessibleWorkspaces = await listAccessibleWorkspaces(user);

  if (isGlobalAdmin(user) && requestedValue === ALL_WORKSPACES_VALUE) {
    return ALL_WORKSPACES_VALUE;
  }

  const match = accessibleWorkspaces.find((workspace) => workspace.id === requestedValue);
  return match ? match.id : null;
}

export async function setActiveWorkspaceSelection(value: string | null) {
  const cookieStore = await cookies();

  if (!value) {
    cookieStore.delete(ACTIVE_WORKSPACE_COOKIE);
    return;
  }

  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function getWorkspaceByIdForUser(user: Pick<User, "id" | "role">, workspaceId: string) {
  await ensureWorkspaceBootstrap();

  if (isGlobalAdmin(user)) {
    return prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
  }

  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      archivedAt: null,
      memberships: {
        some: {
          userId: user.id,
        },
      },
    },
  });
}

export async function canManageWorkspaceMembers(user: Pick<User, "id" | "role">, workspaceId: string) {
  if (isGlobalAdmin(user)) {
    return prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
  }

  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      archivedAt: null,
      memberships: {
        some: {
          userId: user.id,
          role: WorkspaceMemberRole.LEAD,
        },
      },
    },
  });
}

export async function resolveWorkspaceForProjectCreation(
  user: Pick<User, "id" | "role">,
  requestedWorkspaceId: string | null | undefined,
) {
  const workspaceContext = await getWorkspaceContext(user);

  if (isGlobalAdmin(user)) {
    const targetWorkspaceId =
      requestedWorkspaceId?.trim() || (workspaceContext.mode === "WORKSPACE" ? workspaceContext.activeWorkspaceId : null);

    if (!targetWorkspaceId) {
      return null;
    }

    return prisma.workspace.findFirst({
      where: {
        id: targetWorkspaceId,
        archivedAt: null,
      },
    });
  }

  if (workspaceContext.mode !== "WORKSPACE" || !workspaceContext.activeWorkspaceId) {
    return null;
  }

  return prisma.workspace.findFirst({
    where: {
      id: workspaceContext.activeWorkspaceId,
      archivedAt: null,
      memberships: {
        some: {
          userId: user.id,
        },
      },
    },
  });
}
