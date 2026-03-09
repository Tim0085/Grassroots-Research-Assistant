import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareManager } from "@/components/share-manager";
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
};

export default async function ProjectSharePage({ params }: SharePageProps) {
  const { id } = await params;
  const project = await getProjectDetail(id);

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
            <p>{text.currentStatus}{project.status === "PUBLISHED" ? text.published : text.draft}</p>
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
