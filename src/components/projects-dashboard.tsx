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
  latestSessionAt: string | null;
  questionCount: number;
  respondentFieldCount: number;
  startedCount: number;
  completedCount: number;
};

type ProjectsDashboardProps = {
  projects: DashboardProject[];
};

const text = {
  title: "AI \u8bbf\u8c08\u9879\u76ee",
  subtitle: "\u521b\u5efa\u3001\u7ba1\u7406\u5e76\u53d1\u5e03\u9762\u5411\u771f\u4eba\u53d7\u8bbf\u8005\u7684 AI \u8bbf\u8c08\u9879\u76ee\u3002",
  searchPlaceholder: "\u641c\u7d22\u9879\u76ee\u540d\u79f0\u6216\u7814\u7a76\u76ee\u6807",
  createTitle: "\u521b\u5efa\u8bbf\u8c08",
  createDesc: "\u8bbe\u7f6e\u7814\u7a76\u76ee\u6807\u3001\u95ee\u9898\u3001\u5206\u4eab\u89c4\u5219\u548c\u53d7\u8bbf\u8005\u57fa\u7840\u4fe1\u606f\u5b57\u6bb5\u3002",
  createAction: "\u5f00\u59cb\u65b0\u9879\u76ee",
  published: "\u5df2\u53d1\u5e03",
  draft: "\u8349\u7a3f",
  updatedAt: "\u66f4\u65b0\u4e8e",
  question: "\u95ee\u9898",
  field: "\u5b57\u6bb5",
  started: "\u5f00\u59cb",
  completed: "\u5b8c\u6210",
  latestSession: "\u6700\u8fd1\u4f1a\u8bdd",
  noSession: "\u6682\u65e0\u8bbf\u8c08\u8bb0\u5f55",
  openProject: "\u6253\u5f00\u9879\u76ee",
};

export function ProjectsDashboard({ projects }: ProjectsDashboardProps) {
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
    <div className="workspace-shell">
      <section className="hero-panel hero-centered">
        <span className="badge-chip">项目工作台</span>
        <h1>{text.title}</h1>
        <p>{text.subtitle}</p>

        <label className="search-shell" htmlFor="project-search">
          <Search size={16} />
          <input
            id="project-search"
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={text.searchPlaceholder}
            value={keyword}
          />
        </label>
      </section>

      <section className="project-grid">
        <Link className="project-card project-create-card" href="/projects/new">
          <span className="create-icon">
            <Plus size={22} />
          </span>
          <h3>{text.createTitle}</h3>
          <p>{text.createDesc}</p>
          <span className="inline-link">{text.createAction}</span>
        </Link>

        {filtered.map((project) => (
          <Link className="project-card" href={`/projects/${project.id}`} key={project.id}>
            <div className="project-topline">
              <span className={`status-pill ${project.status === "PUBLISHED" ? "success" : "warning"}`}>
                {project.status === "PUBLISHED" ? text.published : text.draft}
              </span>
              <span className="muted-text">{text.updatedAt} {formatDateTime(project.updatedAt)}</span>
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
