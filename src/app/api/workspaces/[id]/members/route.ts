import { WorkspaceMemberRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { canManageWorkspaceMembers, getWorkspaceByIdForUser } from "@/lib/workspaces";
import { workspaceMembershipCreateSchema } from "@/lib/validators";

type WorkspaceMembersRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(_: NextRequest, { params }: WorkspaceMembersRouteProps) {
  const user = await requireUser();
  const { id } = await params;
  const workspace = await canManageWorkspaceMembers(user, id);

  if (!workspace) {
    return jsonError("你无权管理该工作空间成员。", 403);
  }

  const members = await prisma.workspaceMembership.findMany({
    where: {
      workspaceId: id,
    },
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
  });

  return jsonOk({
    workspace: {
      id: workspace.id,
      name: workspace.name,
      archivedAt: workspace.archivedAt?.toISOString() ?? null,
    },
    members: members.map((member) => ({
      userId: member.userId,
      workspaceRole: member.role,
      joinedAt: member.createdAt.toISOString(),
      name: member.user.name,
      email: member.user.email,
      globalRole: member.user.role,
      isDisabled: member.user.isDisabled,
    })),
  });
}

export async function POST(request: NextRequest, { params }: WorkspaceMembersRouteProps) {
  const user = await requireUser();
  const { id } = await params;
  const workspace = await canManageWorkspaceMembers(user, id);

  if (!workspace) {
    return jsonError("你无权管理该工作空间成员。", 403);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = workspaceMembershipCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
  }

  const targetRole = user.role === "ADMIN" ? parsed.data.role : WorkspaceMemberRole.MEMBER;
  if (user.role !== "ADMIN" && parsed.data.role === WorkspaceMemberRole.LEAD) {
    return jsonError("组长只能添加成员，不能授予组长权限。", 403);
  }

  const workspaceForAccess = await getWorkspaceByIdForUser(user, id);
  if (!workspaceForAccess) {
    return jsonError("工作空间不存在", 404);
  }

  const targetUser = await prisma.user.findUnique({
    where: {
      email: parsed.data.email.trim().toLowerCase(),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isDisabled: true,
    },
  });

  if (!targetUser) {
    return jsonError("该邮箱尚未注册账号。", 404);
  }

  const existing = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: id,
        userId: targetUser.id,
      },
    },
  });

  if (existing) {
    return jsonError("该用户已在当前工作空间中。", 409);
  }

  const member = await prisma.workspaceMembership.create({
    data: {
      workspaceId: id,
      userId: targetUser.id,
      role: targetRole,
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

  return jsonOk(
    {
      member: {
        userId: member.userId,
        workspaceRole: member.role,
        joinedAt: member.createdAt.toISOString(),
        name: member.user.name,
        email: member.user.email,
        globalRole: member.user.role,
        isDisabled: member.user.isDisabled,
      },
    },
    201,
  );
}
