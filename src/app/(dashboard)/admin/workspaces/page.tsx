import { AdminWorkspacesManager } from "@/components/admin-workspaces-manager";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AdminWorkspacesPage() {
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
          memberships: true,
          projects: true,
        },
      },
    },
  });

  return (
    <AdminWorkspacesManager
      initialWorkspaces={workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        archivedAt: workspace.archivedAt?.toISOString() ?? null,
        createdAt: workspace.createdAt.toISOString(),
        updatedAt: workspace.updatedAt.toISOString(),
        memberCount: workspace._count.memberships,
        projectCount: workspace._count.projects,
      }))}
    />
  );
}
