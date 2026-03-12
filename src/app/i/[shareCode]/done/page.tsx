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
  const closingText = shareLink?.project.closingText?.trim() || "感谢你的参与。";
  const isAbandoned = state === "abandoned";

  return (
    <div className="interview-page">
      <main className="interview-stage">
        <section className="question-focus">
          <div>
            <span className="badge">{isAbandoned ? "访谈已终止" : "访谈已完成"}</span>
            <h1>{isAbandoned ? "本次访谈已结束" : "感谢你的参与"}</h1>
            <p>{closingText}</p>
            <div className="hero-actions" style={{ justifyContent: "center", marginTop: 18 }}>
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
