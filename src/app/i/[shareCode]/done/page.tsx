import Link from "next/link";
import { InterviewClosingSpeech } from "@/components/interview-closing-speech";
import { getShareLinkByCode } from "@/lib/project-data";

type DonePageProps = {
  params: Promise<{ shareCode: string }>;
  searchParams: Promise<{ state?: string }>;
};

export default async function InterviewDonePage({ params, searchParams }: DonePageProps) {
  const { shareCode } = await params;
  const { state } = await searchParams;
  const shareLink = await getShareLinkByCode(shareCode);
  const closingText = shareLink?.project.closingText?.trim() || "感谢您的参与。";
  const isAbandoned = state === "abandoned";
  const projectName = shareLink?.project.name?.trim() || "访谈项目";
  const title = isAbandoned ? "本次访谈已结束" : "感谢您的参与";
  const statusLabel = isAbandoned ? "访谈已终止" : "访谈已完成";
  const summaryText = isAbandoned ? "本次访谈已终止。" : "本次访谈已结束。";

  return (
    <div className="interview-page interview-done-page">
      <main className="interview-stage interview-center-stage interview-done-stage">
        <section className="interview-done-shell">
          <span className="badge-chip interview-done-badge">{statusLabel}</span>

          <div className="section-card interview-done-card">
            <div className="interview-done-header">
              <p className="section-kicker interview-done-project">{projectName}</p>
              <h1>{title}</h1>
              <p className="interview-done-copy">{summaryText}</p>
            </div>

            <div className="interview-done-actions">
              <InterviewClosingSpeech text={closingText} />
              <Link className="btn" href={`/i/${shareCode}`}>
                返回访谈首页
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
