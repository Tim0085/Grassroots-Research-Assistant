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
  workspaceBadge: "项目工作台",
  title: "访谈项目",
  subtitleAll: "当前展示全部工作空间内的项目；你可以在右侧切换到具体空间继续管理。",
  subtitleWorkspacePrefix: "当前工作空间：",
  subtitleNone: "你还没有加入任何工作空间；被加入后，这里才会显示对应项目。",
  searchPlaceholder: "搜索项目名称或研究目标",
  createTitle: "创建访谈",
  createDesc: "设置研究目标、主问题、分享规则和受访者基础信息字段。",
  createAction: "开始新项目",
  published: "已发布",
  draft: "草稿",
  pendingDelete: "待删除确认",
  updatedAt: "更新于",
  question: "问题",
  field: "字段",
  started: "开始",
  completed: "完成",
  latestSession: "最近会话",
  noSession: "暂无访谈记录",
  openProject: "打开项目",
  workspace: "工作空间",
  empty: "当前筛选条件下暂无项目。",
  emptyNoWorkspace: "当前没有可访问的工作空间。",
  createWorkspace: "先创建工作空间",
  waitInvite: "等待管理员或组长将你加入工作空间",
};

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
        ? `${text.subtitleWorkspacePrefix}${activeWorkspaceName}`
        : text.subtitleNone;

  const showWorkspaceSwitcher = workspaceMode !== "NONE" && workspaceOptions.length > 0 && (isAdmin || workspaceOptions.length > 1);

  return (
    <div className="workspace-shell apple-page-flow">
      <section className="hero-panel hero-left apple-page-hero">
        <div className={`projects-hero-head${showWorkspaceSwitcher ? "" : " projects-hero-head--solo"}`}>
          <div className="apple-page-hero-copy projects-hero-copy">
            <span className="badge-chip">{text.workspaceBadge}</span>
            <h1>{text.title}</h1>
            <p>{subtitle}</p>
          </div>

          {showWorkspaceSwitcher ? (
            <div className="projects-hero-side">
              <WorkspaceSwitcher
                activeValue={activeWorkspaceValue}
                isAdmin={isAdmin}
                workspaces={workspaceOptions}
              />
            </div>
          ) : null}

          <label className="search-shell apple-page-search projects-hero-search" htmlFor="project-search">
            <Search size={16} />
            <input
              id="project-search"
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={text.searchPlaceholder}
              value={keyword}
            />
          </label>
        </div>
      </section>

      {workspaceMode === "NONE" ? (
        <section className="section-card stack-gap">
          <div className="empty-state-panel">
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
          {canCreateProjects ? (
            <Link className="project-card project-create-card apple-page-grid-card" href="/projects/new">
              <span className="create-icon">
                <Plus size={22} />
              </span>
              <h3>{text.createTitle}</h3>
              <p>{text.createDesc}</p>
              <span className="inline-link">{text.createAction}</span>
            </Link>
          ) : null}

          {filtered.length ? (
            filtered.map((project) => (
              <Link className="project-card apple-page-grid-card" href={`/projects/${project.id}`} key={project.id}>
                <div className="project-topline">
                  <span
                    className={`status-pill ${
                      isAdmin && project.deleteRequestedAt
                        ? "danger"
                        : project.status === "PUBLISHED"
                          ? "success"
                          : "warning"
                    }`}
                  >
                    {isAdmin && project.deleteRequestedAt ? text.pendingDelete : projectStatusLabel(project.status)}
                  </span>
                  <span className="muted-text project-updated-at">
                    {text.updatedAt} {formatDateTime(project.updatedAt)}
                  </span>
                </div>

                <h3>{project.name}</h3>
                <p className="project-summary">{project.objective}</p>

                {isAdmin && workspaceMode === "ALL" ? (
                  <div className="tag-row">
                    <span className="tiny-pill">{`${text.workspace} · ${project.workspaceName}`}</span>
                  </div>
                ) : null}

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

                <div className="project-footer-line">
                  <span className="muted-text">
                    {project.latestSessionAt
                      ? `${text.latestSession} ${formatDateTime(project.latestSessionAt)}`
                      : text.noSession}
                  </span>
                  <span className="inline-link">{text.openProject}</span>
                </div>
              </Link>
            ))
          ) : (
            <div className="empty-state-panel project-grid-empty-state apple-page-grid-card">
              <p>{text.empty}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
