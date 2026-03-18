import { ProjectsDashboard } from "@/components/projects-dashboard";
import { isAdmin, requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/project-data";

export default async function ProjectsPage() {
  const user = await requireUser();
  const projects = await listProjects();

  return (
    <ProjectsDashboard
      isAdmin={isAdmin(user)}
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
      }))}
    />
  );
}
