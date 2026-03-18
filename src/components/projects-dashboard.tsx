"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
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
};

type ProjectsDashboardProps = {
  projects: DashboardProject[];
  isAdmin: boolean;
};

const text = {
  workspaceBadge: "项目工作台",
  title: "访谈项目",
  subtitle: "创建、管理并发布面向真实受访者的 AI 访谈项目。",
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
};

function projectStatusLabel(status: DashboardProject["status"]) {
  return status === "PUBLISHED" ? text.published : text.draft;
}

export function ProjectsDashboard({ projects, isAdmin }: ProjectsDashboardProps) {
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return projects;

    return projects.filter((project) => {
      const haystack = `${project.name} ${project.objective}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [keyword, projects]);

  return (
    <div className="workspace-shell apple-page-flow">
      <section className="hero-panel hero-left apple-page-hero">
        <div className="apple-page-hero-copy">
          <span className="badge-chip">{text.workspaceBadge}</span>
          <h1>{text.title}</h1>
          <p>{text.subtitle}</p>

          <label className="search-shell apple-page-search" htmlFor="project-search">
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

      <section className="project-grid apple-page-grid">
        <Link className="project-card project-create-card apple-page-grid-card" href="/projects/new">
          <span className="create-icon">
            <Plus size={22} />
          </span>
          <h3>{text.createTitle}</h3>
          <p>{text.createDesc}</p>
          <span className="inline-link">{text.createAction}</span>
        </Link>

        {filtered.map((project) => (
          <Link className="project-card apple-page-grid-card" href={`/projects/${project.id}`} key={project.id}>
            <div className="project-topline">
              <span
                className={`status-pill ${
                  isAdmin && project.deleteRequestedAt ? "danger" : project.status === "PUBLISHED" ? "success" : "warning"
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

            <div className="project-meta-grid">
              <span>{text.question} {project.questionCount}</span>
              <span>{text.field} {project.respondentFieldCount}</span>
              <span>{text.started} {project.startedCount}</span>
              <span>{text.completed} {project.completedCount}</span>
            </div>

            <div className="project-footer-line">
              <span className="muted-text">
                {project.latestSessionAt ? `${text.latestSession} ${formatDateTime(project.latestSessionAt)}` : text.noSession}
              </span>
              <span className="inline-link">{text.openProject}</span>
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}
