import { ProjectsDashboard } from "@/components/projects-dashboard";
import { listProjects } from "@/lib/project-data";

export default async function ProjectsPage() {
  const projects = await listProjects();

  return (
    <ProjectsDashboard
      projects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        objective: project.objective,
        status: project.status,
        updatedAt: project.updatedAt.toISOString(),
        latestSessionAt: project.latestSessionAt?.toISOString() ?? null,
        questionCount: project.questions.length,
        respondentFieldCount: project.respondentFields.length,
        startedCount: project.startedCount,
        completedCount: project.completedCount,
      }))}
    />
  );
}