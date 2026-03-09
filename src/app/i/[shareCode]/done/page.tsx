import Link from "next/link";

type DonePageProps = {
  params: Promise<{ shareCode: string }>;
};

export default async function InterviewDonePage({ params }: DonePageProps) {
  const { shareCode } = await params;

  return (
    <div className="interview-page">
      <main className="interview-stage">
        <section className="question-focus">
          <div>
            <span className="badge">访谈已完成</span>
            <h1>感谢你的参与</h1>
            <p>你的回答已经成功保存，调研员可在分析看板中查看结果。</p>
            <div className="hero-actions" style={{ justifyContent: "center", marginTop: 18 }}>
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
