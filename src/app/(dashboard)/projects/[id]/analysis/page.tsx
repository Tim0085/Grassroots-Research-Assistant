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
  badge: "\u5206\u6790\u770b\u677f",
  overviewTitle: "\u9879\u76ee\u6982\u89c8",
  subtitle:
    "\u67e5\u770b\u9879\u76ee\u7edf\u8ba1\u3001\u4f1a\u8bdd\u6458\u8981\u3001\u4ee3\u8868\u6027\u5f15\u8ff0\u4e0e\u5bfc\u51fa\u64cd\u4f5c\uff0c\u8ba9\u6d1e\u5bdf\u4ece\u8bbf\u8c08\u8bb0\u5f55\u4e2d\u6e10\u8fdb\u6d6e\u73b0\u3002",
  exportCsv: "\u5bfc\u51fa CSV",
  exportExcel: "\u5bfc\u51fa Excel",
  started: "\u5f00\u59cb\u6570",
  completed: "\u5b8c\u6210\u6570",
  rate: "\u5b8c\u6210\u7387",
  avgMinutes: "\u5e73\u5747\u65f6\u957f",
  avgTurns: "\u5e73\u5747\u8f6e\u6b21",
  latest: "\u6700\u8fd1\u5feb\u7167",
  none: "\u6682\u65e0",
  recordsBadge: "\u8bbf\u8c08\u8bb0\u5f55",
  recordsTitle: "\u4f1a\u8bdd\u8bb0\u5f55",
  recordsDesc:
    "\u5305\u542b\u57fa\u7840\u4fe1\u606f\u3001\u6458\u8981\u3001\u6807\u7b7e\u548c\u9010\u8f6e\u8f6c\u5199\u8bb0\u5f55\uff0c\u91cd\u70b9\u7528\u4e8e\u6d1e\u5bdf\u8fd4\u67e5\u4e0e\u56de\u6eaf\u3002",
  manageShare: "\u7ba1\u7406\u5206\u4eab\u94fe\u63a5",
  sessionCompleted: "\u5df2\u5b8c\u6210",
  sessionActive: "\u8fdb\u884c\u4e2d",
  sessionAbandoned: "\u5df2\u653e\u5f03",
  startedAt: "\u5f00\u59cb\u4e8e",
  turns: "\u8f6e\u6b21",
  anonymous: "\u533f\u540d\u53d7\u8bbf\u8005",
  respondentMetaTitle: "\u57fa\u7840\u4fe1\u606f",
  respondentMetaEmpty: "\u672a\u586b\u5199\u57fa\u7840\u4fe1\u606f",
  respondentMetaValueEmpty: "\u672a\u586b\u5199",
  noSummary: "\u6682\u65e0\u81ea\u52a8\u6458\u8981\u3002",
  empty:
    "\u5f53\u524d\u8fd8\u6ca1\u6709\u8bbf\u8c08\u8bb0\u5f55\uff0c\u8bf7\u5148\u751f\u6210\u5206\u4eab\u94fe\u63a5\u5e76\u9080\u8bf7\u53d7\u8bbf\u8005\u8fdb\u5165\u3002",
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
      <section className="hero-panel hero-left apple-page-hero analysis-page-hero">
        <div className="row-between wrap-row workbench-hero-head">
          <div className="workbench-hero-copy analysis-page-copy">
            <span className="badge-chip">{text.badge}</span>
            <h1 className="wrap-anywhere">{analysis.project.name}</h1>
            <p>{text.subtitle}</p>
          </div>
          <div className="hero-actions wrap-row workbench-hero-actions">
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

      <section className="section-card stack-gap workbench-panel">
        <div className="section-heading compact-heading workbench-panel-head">
          <div className="workbench-panel-copy">
            <div className="section-kicker">{text.badge}</div>
            <h2>{text.overviewTitle}</h2>
            <p>{analysis.project.objective}</p>
          </div>
          <Link className="ghost-button action-ghost-button workbench-panel-action" href={`/projects/${analysis.project.id}/share`}>
            {text.manageShare}
          </Link>
        </div>

        <div className="workbench-metrics-strip">
          <article className="workbench-metric">
            <span>{text.started}</span>
            <strong>{analysis.metrics.startedCount}</strong>
          </article>
          <article className="workbench-metric">
            <span>{text.completed}</span>
            <strong>{analysis.metrics.completedCount}</strong>
          </article>
          <article className="workbench-metric">
            <span>{text.rate}</span>
            <strong>{analysis.metrics.completionRate}%</strong>
          </article>
          <article className="workbench-metric">
            <span>{text.avgMinutes}</span>
            <strong>{analysis.metrics.averageMinutes}\u5206\u949f</strong>
          </article>
          <article className="workbench-metric">
            <span>{text.avgTurns}</span>
            <strong>{analysis.metrics.averageTurns}</strong>
          </article>
          <article className="workbench-metric">
            <span>{text.latest}</span>
            <strong>{analysis.latestSnapshot ? formatDateTime(analysis.latestSnapshot.createdAt) : text.none}</strong>
          </article>
        </div>
      </section>

      <section className="section-card stack-gap workbench-panel">
        <div className="section-heading compact-heading workbench-panel-head">
          <div className="workbench-panel-copy">
            <div className="section-kicker">{text.recordsBadge}</div>
            <h2>{text.recordsTitle}</h2>
            <p>{text.recordsDesc}</p>
          </div>
          <Link className="ghost-button action-ghost-button workbench-panel-action" href={`/projects/${analysis.project.id}/share`}>
            {text.manageShare}
          </Link>
        </div>

        <div className="stack-gap small-gap">
          {analysis.sessions.length ? (
            analysis.sessions.map((session) => {
              const respondentEntries = Object.entries(session.respondentMeta);

              return (
                <article className="session-card analysis-session-card" key={session.id}>
                  <div className="row-between wrap-row analysis-session-head workbench-session-card-head">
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
                      <h3 className="analysis-session-title workbench-session-title">{session.respondentName || text.anonymous}</h3>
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
                    <div className="tag-row analysis-session-tags workbench-session-tags-footer">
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
