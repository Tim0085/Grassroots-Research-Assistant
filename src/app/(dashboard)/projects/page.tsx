import { ProjectsDashboard } from "@/components/projects-dashboard";
import { isAdmin, requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/project-data";
import { getWorkspaceContext } from "@/lib/workspaces";

export default async function ProjectsPage() {
  const user = await requireUser();
  const workspaceContext = await getWorkspaceContext(user);
  const projects = await listProjects(user, workspaceContext);

  const admin = isAdmin(user);
  const creatableWorkspaces = workspaceContext.accessibleWorkspaces.filter((workspace) => !workspace.archivedAt);
  const canCreateProjects =
    workspaceContext.mode === "WORKSPACE" ||
    (admin && creatableWorkspaces.length > 0);

  return (
    <ProjectsDashboard
      activeWorkspaceName={workspaceContext.activeWorkspace?.name ?? null}
      activeWorkspaceValue={workspaceContext.activeWorkspaceValue}
      canCreateProjects={canCreateProjects}
      isAdmin={admin}
      projects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        objective: project.objective,
        status: project.status,
        updatedAt: project.updatedAt.toISOString(),
        deleteRequestedAt: project.deleteRequestedAt?.toISOString() ?? null,
        deleteRequestedByName: project.deleteRequestedBy?.name ?? null,
        activeSessionCount: project.activeSessionCount,
        latestSessionAt: project.latestSessionAt?.toISOString() ?? null,
        questionCount: project.questions.length,
        respondentFieldCount: project.respondentFields.length,
        startedCount: project.startedCount,
        completedCount: project.completedCount,
        workspaceName: project.workspace.name,
      }))}
      workspaceOptions={workspaceContext.accessibleWorkspaces}
      workspaceMode={workspaceContext.mode}
    />
  );
}
