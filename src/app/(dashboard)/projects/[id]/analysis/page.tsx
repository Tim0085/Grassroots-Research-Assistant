import Link from "next/link";
import { notFound } from "next/navigation";
import { RecomputeAnalysisButton } from "@/components/recompute-analysis-button";
import { requireUser } from "@/lib/auth";
import { getAnalysisData, promptTypeLabel } from "@/lib/project-data";
import { formatDateTime } from "@/lib/utils";

type AnalysisPageProps = {
  params: Promise<{ id: string }>;
};

const text = {
  badge: "分析看板",
  subtitle: "查看项目统计、会话摘要、代表性引述与导出操作。",
  exportCsv: "导出 CSV",
  exportExcel: "导出 Excel",
  started: "开始数",
  completed: "完成数",
  rate: "完成率",
  avgMinutes: "平均时长",
  avgTurns: "平均轮次",
  latest: "最近快照",
  none: "暂无",
  recordsBadge: "访谈记录",
  recordsTitle: "会话记录",
  recordsDesc: "包含基础信息、摘要、标签和逐轮转写记录。",
  manageShare: "管理分享链接",
  sessionCompleted: "已完成",
  sessionActive: "进行中",
  sessionAbandoned: "已放弃",
  startedAt: "开始于",
  turns: "轮次",
  anonymous: "匿名受访者",
  respondentMetaTitle: "基础信息",
  respondentMetaEmpty: "未填写基础信息",
  respondentMetaValueEmpty: "未填写",
  noSummary: "暂无自动摘要。",
  empty: "当前还没有访谈记录，请先生成分享链接并邀请受访者进入。",
};

export default async function ProjectAnalysisPage({ params }: AnalysisPageProps) {
  const user = await requireUser();
  const { id } = await params;
  const analysis = await getAnalysisData(user, id);

  if (!analysis) {
    notFound();
  }

  return (
    <div className="page-section stack-gap">
      <section className="hero-panel hero-left">
        <div className="row-between wrap-row">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h1>{analysis.project.name}</h1>
            <p>{text.subtitle}</p>
          </div>
          <div className="hero-actions wrap-row">
            <a className="ghost-button action-ghost-button" href={`/api/projects/${analysis.project.id}/export?format=csv`}>
              {text.exportCsv}
            </a>
            <a className="ghost-button action-ghost-button" href={`/api/projects/${analysis.project.id}/export?format=xlsx`}>
              {text.exportExcel}
            </a>
            <RecomputeAnalysisButton projectId={analysis.project.id} />
          </div>
        </div>
      </section>

      <section className="metric-grid metrics-grid-compact">
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.started}</span>
          <strong>{analysis.metrics.startedCount}</strong>
        </article>
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.completed}</span>
          <strong>{analysis.metrics.completedCount}</strong>
        </article>
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.rate}</span>
          <strong>{analysis.metrics.completionRate}%</strong>
        </article>
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.avgMinutes}</span>
          <strong>{analysis.metrics.averageMinutes}分钟</strong>
        </article>
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.avgTurns}</span>
          <strong>{analysis.metrics.averageTurns}</strong>
        </article>
        <article className="stat-card metrics-stat-card">
          <span className="stat-label">{text.latest}</span>
          <strong>{analysis.latestSnapshot ? formatDateTime(analysis.latestSnapshot.createdAt) : text.none}</strong>
        </article>
      </section>

      <section className="section-card stack-gap">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.recordsBadge}</span>
            <h2>{text.recordsTitle}</h2>
            <p>{text.recordsDesc}</p>
          </div>
          <Link className="ghost-button action-ghost-button" href={`/projects/${analysis.project.id}/share`}>
            {text.manageShare}
          </Link>
        </div>

        <div className="stack-gap small-gap">
          {analysis.sessions.length ? (
            analysis.sessions.map((session) => {
              const respondentEntries = Object.entries(session.respondentMeta);

              return (
                <article className="session-card analysis-session-card" key={session.id}>
                  <div className="row-between wrap-row analysis-session-head">
                    <div>
                      <div className="tag-row">
                        <span
                          className={`status-pill ${
                            session.status === "COMPLETED"
                              ? "success"
                              : session.status === "ACTIVE"
                                ? "warning"
                                : "danger"
                          }`}
                        >
                          {session.status === "COMPLETED"
                            ? text.sessionCompleted
                            : session.status === "ACTIVE"
                              ? text.sessionActive
                              : text.sessionAbandoned}
                        </span>
                        <span className="tiny-pill">
                          {text.startedAt} {formatDateTime(session.startedAt)}
                        </span>
                        <span className="tiny-pill">
                          {text.turns} {session.turns.length}
                        </span>
                      </div>
                      <h3 className="analysis-session-title">{session.respondentName || text.anonymous}</h3>
                    </div>
                  </div>

                  <section className="analysis-session-block">
                    <strong className="analysis-session-block-title">{text.respondentMetaTitle}</strong>
                    {respondentEntries.length ? (
                      <div className="analysis-session-respondent-grid">
                        {respondentEntries.map(([key, value]) => (
                          <div className="mini-card analysis-session-respondent-item" key={key}>
                            <span>{key}</span>
                            <strong>{value?.trim() || text.respondentMetaValueEmpty}</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mini-card analysis-session-respondent-empty">
                        <p className="helper-text">{text.respondentMetaEmpty}</p>
                      </div>
                    )}
                  </section>

                  {session.tags.length ? (
                    <div className="tag-row analysis-session-tags">
                      {session.tags.map((tag) => (
                        <span className="tiny-pill" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="mini-card analysis-session-summary-box">
                    <p className="helper-text analysis-session-summary-copy">{session.summaryText || text.noSummary}</p>
                  </div>

                  {session.questionSummaries.length ? (
                    <div className="summary-grid analysis-session-summary-grid">
                      {session.questionSummaries.map((summary, index) => (
                        <div className="history-card analysis-session-summary" key={`${session.id}-summary-${index}`}>
                          <strong>{summary.question}</strong>
                          <p className="helper-text analysis-session-summary-copy">{summary.summary}</p>
                          <div className="tag-row analysis-session-tags">
                            {summary.tags.map((tag) => (
                              <span className="tiny-pill" key={tag}>
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="stack-gap small-gap analysis-session-turns">
                    {session.turns.map((turn) => (
                      <div className="history-card analysis-session-turn" key={turn.id}>
                        <div className="row-between wrap-row analysis-session-turn-head">
                          <strong>{promptTypeLabel[turn.promptType]}</strong>
                          <span className="helper-text">{formatDateTime(turn.createdAt)}</span>
                        </div>
                        <p className="analysis-session-turn-prompt">{turn.askedPrompt}</p>
                        <p className="helper-text analysis-session-turn-answer">{turn.answerText}</p>
                        {turn.audioAsset?.filePath ? (
                          <audio className="analysis-session-turn-audio" controls src={turn.audioAsset.filePath} />
                        ) : null}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty-state-panel">
              <p>{text.empty}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
