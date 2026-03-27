"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { formatDateTime } from "@/lib/utils";

type DashboardProject = {
  id: string;
  name: string;
  objective: string;
  status: "DRAFT" | "PUBLISHED";
  updatedAt: string;
  deleteRequestedAt: string | null;
  deleteRequestedByName: string | null;
  activeSessionCount: number;
  latestSessionAt: string | null;
  questionCount: number;
  respondentFieldCount: number;
  startedCount: number;
  completedCount: number;
  workspaceName: string;
};

type WorkspaceOption = {
  id: string;
  name: string;
  archivedAt: string | null;
  memberRole: "LEAD" | "MEMBER" | null;
};

type ProjectsDashboardProps = {
  projects: DashboardProject[];
  isAdmin: boolean;
  workspaceMode: "ALL" | "WORKSPACE" | "NONE";
  activeWorkspaceName: string | null;
  activeWorkspaceValue: string | null;
  workspaceOptions: WorkspaceOption[];
  canCreateProjects: boolean;
};

const text = {
  workspaceBadge: "\u9879\u76ee\u5de5\u4f5c\u53f0",
  title: "\u8bbf\u8c08\u9879\u76ee",
  subtitleAll:
    "\u96c6\u4e2d\u67e5\u770b\u9879\u76ee\uff0c\u5207\u6362\u5de5\u4f5c\u7a7a\u95f4\uff0c\u7ee7\u7eed\u63a8\u8fdb\u5f53\u524d\u7814\u7a76\u3002",
  subtitleWorkspace:
    "\u67e5\u770b\u5f53\u524d\u7a7a\u95f4\u5185\u7684\u9879\u76ee\u4e0e\u8fdb\u5ea6\uff0c\u7ee7\u7eed\u63a8\u8fdb\u8bbf\u8c08\u6267\u884c\u3002",
  subtitleNone:
    "\u4f60\u8fd8\u6ca1\u6709\u52a0\u5165\u4efb\u4f55\u5de5\u4f5c\u7a7a\u95f4\uff0c\u88ab\u52a0\u5165\u540e\u8fd9\u91cc\u624d\u4f1a\u663e\u793a\u5bf9\u5e94\u9879\u76ee\u3002",
  searchPlaceholderAll: "\u641c\u7d22\u9879\u76ee\u3001\u7814\u7a76\u76ee\u6807\u6216\u5de5\u4f5c\u7a7a\u95f4",
  searchPlaceholderDefault: "\u641c\u7d22\u9879\u76ee\u6216\u7814\u7a76\u76ee\u6807",
  createTitle: "\u5feb\u901f\u521b\u5efa\u8bbf\u8c08",
  createDesc: "\u4ece\u7814\u7a76\u76ee\u6807\u5f00\u59cb\uff0c\u5feb\u901f\u914d\u7f6e\u95ee\u9898\u96c6\u4e0e\u5206\u4eab\u8bbe\u7f6e\u3002",
  createAction: "\u65b0\u5efa\u9879\u76ee",
  heroAction: "\u5f00\u59cb\u65b0\u9879\u76ee",
  adminTools: "\u540e\u53f0\u7ba1\u7406",
  published: "\u5df2\u53d1\u5e03",
  draft: "\u8349\u7a3f",
  pendingDelete: "\u5f85\u5220\u9664\u786e\u8ba4",
  updatedAt: "\u66f4\u65b0\u4e8e",
  question: "\u95ee\u9898",
  field: "\u5b57\u6bb5",
  started: "\u5df2\u5f00\u59cb",
  completed: "\u5df2\u5b8c\u6210",
  activeSessions: "\u8fdb\u884c\u4e2d",
  latestSession: "\u6700\u8fd1\u4f1a\u8bdd",
  noSession: "\u6682\u65e0\u8bbf\u8c08\u8bb0\u5f55",
  openProject: "\u8fdb\u5165\u5de5\u4f5c\u53f0",
  workspace: "\u5de5\u4f5c\u7a7a\u95f4",
  empty: "\u5f53\u524d\u7b5b\u9009\u6761\u4ef6\u4e0b\u6682\u65e0\u9879\u76ee\u3002",
  emptyNoWorkspace: "\u5f53\u524d\u6ca1\u6709\u53ef\u8bbf\u95ee\u7684\u5de5\u4f5c\u7a7a\u95f4\u3002",
  createWorkspace: "\u5148\u521b\u5efa\u5de5\u4f5c\u7a7a\u95f4",
  waitInvite: "\u7b49\u5f85\u7ba1\u7406\u5458\u6216\u7ec4\u957f\u5c06\u4f60\u52a0\u5165\u5de5\u4f5c\u7a7a\u95f4",
};

const adminShortcutLinks = [
  { href: "/admin/workspaces", label: "\u5de5\u4f5c\u7a7a\u95f4" },
  { href: "/admin/users", label: "\u7528\u6237\u7ba1\u7406" },
  { href: "/admin/settings/integrations", label: "API \u914d\u7f6e" },
  { href: "/admin/system", label: "\u7cfb\u7edf\u4fe1\u606f" },
];

function projectStatusLabel(status: DashboardProject["status"]) {
  return status === "PUBLISHED" ? text.published : text.draft;
}

export function ProjectsDashboard({
  projects,
  isAdmin,
  workspaceMode,
  activeWorkspaceName,
  activeWorkspaceValue,
  workspaceOptions,
  canCreateProjects,
}: ProjectsDashboardProps) {
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) {
      return projects;
    }

    return projects.filter((project) => {
      const haystack = `${project.name} ${project.objective} ${project.workspaceName}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [keyword, projects]);

  const subtitle =
    workspaceMode === "ALL"
      ? text.subtitleAll
      : workspaceMode === "WORKSPACE" && activeWorkspaceName
        ? text.subtitleWorkspace
        : text.subtitleNone;
  const searchPlaceholder =
    isAdmin && workspaceMode === "ALL" ? text.searchPlaceholderAll : text.searchPlaceholderDefault;

  const showWorkspaceSwitcher = workspaceMode !== "NONE" && workspaceOptions.length > 0;
  const showHeroSide = showWorkspaceSwitcher || canCreateProjects;

  return (
    <div className="workspace-shell apple-page-flow">
      <section className="hero-panel hero-left apple-page-hero projects-page-hero">
        <div className={`projects-hero-head${showHeroSide ? "" : " projects-hero-head--solo"}`}>
          <div className="apple-page-hero-copy projects-hero-copy">
            <span className="badge-chip">{text.workspaceBadge}</span>
            <h1>{text.title}</h1>
            <p>{subtitle}</p>
          </div>

          {showHeroSide ? (
            <div className="projects-hero-side">
              {showWorkspaceSwitcher ? (
                <WorkspaceSwitcher
                  activeValue={activeWorkspaceValue}
                  isAdmin={isAdmin}
                  workspaces={workspaceOptions}
                />
              ) : null}
              {canCreateProjects ? (
                <Link className="primary-button projects-hero-action" href="/projects/new">
                  <Plus size={16} />
                  {text.heroAction}
                </Link>
              ) : null}
            </div>
          ) : null}

          <label className="search-shell apple-page-search projects-hero-search" htmlFor="project-search">
            <Search size={16} />
            <input
              id="project-search"
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={searchPlaceholder}
              value={keyword}
            />
          </label>
        </div>
      </section>

      {isAdmin ? (
        <nav aria-label={text.adminTools} className="projects-admin-shortcuts">
          <span className="helper-text projects-admin-shortcuts-label">{text.adminTools}</span>
          <div className="projects-admin-shortcuts-links">
            {adminShortcutLinks.map((link) => (
              <Link className="nav-link command-link command-link-secondary projects-admin-shortcut-link" href={link.href} key={link.href}>
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}

      {workspaceMode === "NONE" ? (
        <section className="section-card stack-gap">
          <div className="empty-state-panel project-grid-empty-state">
            <p>{text.emptyNoWorkspace}</p>
            {isAdmin ? (
              <Link className="secondary-button" href="/admin/workspaces">
                {text.createWorkspace}
              </Link>
            ) : (
              <p className="helper-text">{text.waitInvite}</p>
            )}
          </div>
        </section>
      ) : (
        <section className="project-grid apple-page-grid">
          {filtered.length ? (
            filtered.map((project) => (
              <Link
                className="project-card apple-page-grid-card projects-page-card"
                data-project-handoff-card="true"
                data-project-handoff-id={project.id}
                href={`/projects/${project.id}`}
                key={project.id}
              >
                <div className="project-topline">
                  <div className="tag-row">
                    <span
                      className={`status-pill ${
                        isAdmin && project.deleteRequestedAt
                          ? "danger"
                          : project.status === "PUBLISHED"
                            ? "success"
                            : "warning"
                      }`}
                      data-project-transition-status={project.id}
                    >
                      {isAdmin && project.deleteRequestedAt ? text.pendingDelete : projectStatusLabel(project.status)}
                    </span>
                  </div>
                  <time className="muted-text project-updated-at" dateTime={project.updatedAt}>
                    <span className="project-updated-at-label">{text.updatedAt}</span>
                    <span className="project-updated-at-value">{formatDateTime(project.updatedAt)}</span>
                  </time>
                </div>

                <div className="projects-page-card-body">
                  <h3 className="wrap-anywhere" data-project-transition-title={project.id}>
                    {project.name}
                  </h3>
                  <p className="project-summary" data-project-transition-summary={project.id}>
                    {project.objective}
                  </p>
                  {isAdmin && workspaceMode === "ALL" ? (
                    <p className="helper-text project-card-workspace-meta wrap-anywhere">
                      {`${text.workspace} \u00b7 ${project.workspaceName}`}
                    </p>
                  ) : null}
                </div>

                <div className="project-meta-grid">
                  <span>
                    {text.question} {project.questionCount}
                  </span>
                  <span>
                    {text.field} {project.respondentFieldCount}
                  </span>
                  <span>
                    {text.started} {project.startedCount}
                  </span>
                  <span>
                    {text.completed} {project.completedCount}
                  </span>
                </div>

                <div className="project-footer-line projects-page-card-footer">
                  <div className="projects-page-card-footer-copy">
                    {project.latestSessionAt ? (
                      <span className="muted-text project-latest-session">
                        <span>{text.latestSession}</span>
                        <time className="project-latest-session-value" dateTime={project.latestSessionAt}>
                          {formatDateTime(project.latestSessionAt)}
                        </time>
                      </span>
                    ) : (
                      <span className="muted-text project-latest-session">{text.noSession}</span>
                    )}
                    <span className="tiny-pill">{`${text.activeSessions} ${project.activeSessionCount}`}</span>
                  </div>
                  <span className="inline-link">{text.openProject}</span>
                </div>
              </Link>
            ))
          ) : (
            <div className="empty-state-panel project-grid-empty-state apple-page-grid-card">
              <p>{text.empty}</p>
              {canCreateProjects && projects.length === 0 ? (
                <Link className="primary-button" href="/projects/new">
                  <Plus size={16} />
                  {text.heroAction}
                </Link>
              ) : null}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
