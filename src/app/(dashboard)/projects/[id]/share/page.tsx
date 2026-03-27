import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareManager } from "@/components/share-manager";
import { requireUser } from "@/lib/auth";
import { getProjectDetail } from "@/lib/project-data";
import { getBaseUrl } from "@/lib/utils";

type SharePageProps = {
  params: Promise<{ id: string }>;
};

const text = {
  badge: "\u5206\u4eab\u7ba1\u7406",
  currentStatus: "\u5f53\u524d\u72b6\u6001\uff1a",
  published: "\u5df2\u53d1\u5e03",
  draft: "\u8349\u7a3f",
  back: "\u8fd4\u56de\u9879\u76ee",
  subtitle:
    "\u5728\u8fd9\u91cc\u521b\u5efa\u3001\u7ef4\u62a4\u548c\u5173\u95ed\u5bf9\u5916\u5206\u4eab\u5165\u53e3\uff0c\u4fdd\u6301\u53d1\u653e\u89c4\u5219\u4e0e\u5f53\u524d\u9879\u76ee\u72b6\u6001\u4e00\u81f4\u3002",
};

export default async function ProjectSharePage({ params }: SharePageProps) {
  const user = await requireUser();
  const { id } = await params;
  const project = await getProjectDetail(user, id);

  if (!project) {
    notFound();
  }

  return (
    <div className="page-section stack-gap">
      <section className="hero-panel hero-left apple-page-hero share-page-hero">
        <div className="row-between wrap-row workbench-hero-head">
          <div className="workbench-hero-copy analysis-page-copy">
            <span className="badge-chip">{text.badge}</span>
            <h1 className="wrap-anywhere">{project.name}</h1>
            <p>{text.subtitle}</p>
            <div className="tag-row workbench-hero-tags">
              <span className={`status-pill ${project.status === "PUBLISHED" ? "success" : "warning"}`}>
                {`${text.currentStatus}${project.status === "PUBLISHED" ? text.published : text.draft}`}
              </span>
            </div>
          </div>
          <Link className="ghost-button action-ghost-button" href={`/projects/${project.id}`}>
            {text.back}
          </Link>
        </div>
      </section>

      <ShareManager
        appUrl={getBaseUrl()}
        initialLinks={project.shareLinks.map((link) => ({
          id: link.id,
          code: link.code,
          label: link.label,
          isActive: link.isActive,
          expiresAt: link.expiresAt ? link.expiresAt.toISOString().slice(0, 16) : null,
          maxSessions: link.maxSessions,
          sessionsCount: project.sessions.filter((session) => session.shareLinkId === link.id).length,
        }))}
        projectId={project.id}
        projectStatus={project.status}
      />
    </div>
  );
}
