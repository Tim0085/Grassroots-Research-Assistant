import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { workspaceCreateSchema } from "@/lib/validators";

export async function GET() {
  await requireAdmin();

  const workspaces = await prisma.workspace.findMany({
    orderBy: [{ archivedAt: "asc" }, { createdAt: "asc" }],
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
    workspaces: workspaces.map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
      archivedAt: workspace.archivedAt?.toISOString() ?? null,
      createdAt: workspace.createdAt.toISOString(),
      updatedAt: workspace.updatedAt.toISOString(),
      projectCount: workspace._count.projects,
      memberCount: workspace._count.memberships,
    })),
  });
}

export async function POST(request: NextRequest) {
  await requireAdmin();

  const body = await request.json().catch(() => ({}));
  const parsed = workspaceCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
  }

  const workspace = await prisma.workspace.create({
    data: {
      name: parsed.data.name,
    },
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

  return jsonOk(
    {
      workspace: {
        id: workspace.id,
        name: workspace.name,
        archivedAt: workspace.archivedAt?.toISOString() ?? null,
        createdAt: workspace.createdAt.toISOString(),
        updatedAt: workspace.updatedAt.toISOString(),
        projectCount: workspace._count.projects,
        memberCount: workspace._count.memberships,
      },
    },
    201,
  );
}
