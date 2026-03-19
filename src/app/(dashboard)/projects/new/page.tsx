import Link from "next/link";
import { ProjectForm } from "@/components/project-form";
import { isAdmin, requireUser } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/workspaces";

const text = {
  title: "暂时无法创建项目",
  adminHint: "请先创建至少一个工作空间，然后再创建项目。",
  memberHint: "你还没有加入任何工作空间，请联系管理员或组长将你加入对应工作空间。",
  goWorkspaces: "前往工作空间管理",
  goProjects: "返回项目工作台",
};

export default async function NewProjectPage() {
  const user = await requireUser();
  const workspaceContext = await getWorkspaceContext(user);
  const admin = isAdmin(user);
  const creatableWorkspaces = workspaceContext.accessibleWorkspaces.filter((workspace) => !workspace.archivedAt);
  const defaultWorkspaceId =
    workspaceContext.mode === "WORKSPACE" && !workspaceContext.activeWorkspace?.archivedAt
      ? workspaceContext.activeWorkspaceId
      : null;

  if (workspaceContext.mode === "NONE" || (admin && creatableWorkspaces.length === 0)) {
    return (
      <div className="page-section stack-gap">
        <section className="section-card stack-gap">
          <div className="section-heading compact-heading">
            <div>
              <span className="badge-chip">创建访谈</span>
              <h1>{text.title}</h1>
              <p>{admin ? text.adminHint : text.memberHint}</p>
            </div>
          </div>

          <div className="editor-footer">
            <span className="helper-text">{admin ? text.adminHint : text.memberHint}</span>
            <div className="action-row wrap-row">
              {admin ? (
                <Link className="primary-button" href="/admin/workspaces">
                  {text.goWorkspaces}
                </Link>
              ) : null}
              <Link className="ghost-button" href="/projects">
                {text.goProjects}
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <ProjectForm
      defaultWorkspaceId={defaultWorkspaceId}
      isAdmin={admin}
      mode="create"
      requireWorkspaceSelection={admin && !defaultWorkspaceId}
      workspaceLocked={!admin}
      workspaceOptions={creatableWorkspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        archivedAt: workspace.archivedAt,
      }))}
    />
  );
}
