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
  badge: "分享管理",
  currentStatus: "当前状态：",
  published: "已发布",
  draft: "草稿",
  back: "返回项目",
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
      <section className="hero-panel hero-left">
        <div className="row-between wrap-row">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h1>{project.name}</h1>
            <p>
              {text.currentStatus}
              {project.status === "PUBLISHED" ? text.published : text.draft}
            </p>
          </div>
          <Link className="ghost-button" href={`/projects/${project.id}`}>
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
