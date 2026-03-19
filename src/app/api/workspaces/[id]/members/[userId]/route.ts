import { WorkspaceMemberRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { canManageWorkspaceMembers } from "@/lib/workspaces";
import { workspaceMembershipUpdateSchema } from "@/lib/validators";

type WorkspaceMemberRouteProps = {
  params: Promise<{ id: string; userId: string }>;
};

export async function PATCH(request: NextRequest, { params }: WorkspaceMemberRouteProps) {
  const user = await requireUser();
  const { id, userId } = await params;
  const workspace = await canManageWorkspaceMembers(user, id);

  if (!workspace) {
    return jsonError("你无权管理该工作空间成员。", 403);
  }

  if (user.role !== "ADMIN") {
    return jsonError("只有管理员可以调整工作空间角色。", 403);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = workspaceMembershipUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
  }

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: id,
        userId,
      },
    },
  });

  if (!membership) {
    return jsonError("成员不存在", 404);
  }

  const updated = await prisma.workspaceMembership.update({
    where: {
      workspaceId_userId: {
        workspaceId: id,
        userId,
      },
    },
    data: {
      role: parsed.data.role,
    },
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
  });

  return jsonOk({
    member: {
      userId: updated.userId,
      workspaceRole: updated.role,
      joinedAt: updated.createdAt.toISOString(),
      name: updated.user.name,
      email: updated.user.email,
      globalRole: updated.user.role,
      isDisabled: updated.user.isDisabled,
    },
  });
}

export async function DELETE(_: NextRequest, { params }: WorkspaceMemberRouteProps) {
  const user = await requireUser();
  const { id, userId } = await params;
  const workspace = await canManageWorkspaceMembers(user, id);

  if (!workspace) {
    return jsonError("你无权管理该工作空间成员。", 403);
  }

  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: id,
        userId,
      },
    },
    select: {
      role: true,
    },
  });

  if (!membership) {
    return jsonError("成员不存在", 404);
  }

  if (user.role !== "ADMIN" && membership.role !== WorkspaceMemberRole.MEMBER) {
    return jsonError("组长只能移除普通成员。", 403);
  }

  await prisma.workspaceMembership.delete({
    where: {
      workspaceId_userId: {
        workspaceId: id,
        userId,
      },
    },
  });

  return jsonOk({ ok: true });
}
