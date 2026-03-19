import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { workspaceAdminUpdateSchema } from "@/lib/validators";

type WorkspaceRouteProps = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, { params }: WorkspaceRouteProps) {
  await requireAdmin();
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const parsed = workspaceAdminUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
  }

  const existing = await prisma.workspace.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    return jsonError("工作空间不存在", 404);
  }

  const data =
    parsed.data.action === "rename"
      ? { name: parsed.data.name!.trim() }
      : parsed.data.action === "archive"
        ? { archivedAt: new Date() }
        : { archivedAt: null };

  const workspace = await prisma.workspace.update({
    where: { id },
    data,
    select: {
      id: true,
      name: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          projects: true,
          memberships: true,
        },
      },
    },
  });

  return jsonOk({
    workspace: {
      id: workspace.id,
      name: workspace.name,
      archivedAt: workspace.archivedAt?.toISOString() ?? null,
      createdAt: workspace.createdAt.toISOString(),
      updatedAt: workspace.updatedAt.toISOString(),
      projectCount: workspace._count.projects,
      memberCount: workspace._count.memberships,
    },
  });
}
