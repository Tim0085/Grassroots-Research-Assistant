import { notFound } from "next/navigation";
import { ProjectWorkbench } from "@/components/project-workbench";
import { getProjectDetail } from "@/lib/project-data";
import { safeJsonParse } from "@/lib/utils";
import { DEFAULT_INTERVIEWER_PROMPT } from "@/lib/interviewer-prompt";

type ProjectDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { id } = await params;
  const project = await getProjectDetail(id);

  if (!project) {
    notFound();
  }

  return (
    <ProjectWorkbench
      createdByName={project.createdBy.name}
      initialEditorState={{
        id: project.id,
        name: project.name,
        objective: project.objective,
        background: project.background,
        interviewerPrompt: project.interviewerPrompt || DEFAULT_INTERVIEWER_PROMPT,
        introText: project.introText,
        consentText: project.consentText,
        closingText: project.closingText,
        saveInterviewAudio: project.saveInterviewAudio,
        status: project.status,
        maxFollowUpsPerQuestion: project.maxFollowUpsPerQuestion,
        questions: project.questions.map((question) => ({
          id: question.id,
          text: question.text,
          questionType: question.questionType,
          aiHint: question.aiHint ?? "",
          imageUrl: question.imageUrl ?? "",
          options: safeJsonParse<string[]>(question.optionsJson, []),
        })),
        respondentFields: project.respondentFields.map((field) => ({
          key: field.key,
          label: field.label,
          type: field.type,
          required: field.required,
          placeholder: field.placeholder ?? "",
          optionsText: safeJsonParse<string[]>(field.optionsJson, []).join("\n"),
        })),
      }}
      latestSnapshot={project.analysisSnapshots[0] ? {
        id: project.analysisSnapshots[0].id,
        createdAt: project.analysisSnapshots[0].createdAt.toISOString(),
        metricsJson: project.analysisSnapshots[0].metricsJson,
      } : null}
      projectId={project.id}
      projectName={project.name}
      sessions={project.sessions.map((session) => ({
        id: session.id,
        publicToken: session.publicToken,
        respondentName: session.respondentName,
        respondentMeta: safeJsonParse<Record<string, string>>(session.respondentMetaJson, {}),
        status: session.status,
        startedAt: session.startedAt.toISOString(),
        endedAt: session.endedAt?.toISOString() ?? null,
        summaryText: session.summaryText,
        tags: safeJsonParse<string[]>(session.tagsJson, []),
        turns: session.turns.map((turn) => ({
          id: turn.id,
          askedPrompt: turn.askedPrompt,
          answerText: turn.answerText,
          promptType: turn.promptType,
          createdAt: turn.createdAt.toISOString(),
          audioUrl: turn.audioAsset?.filePath ?? null,
        })),
      }))}
      shareLinks={project.shareLinks.map((link) => ({
        id: link.id,
        code: link.code,
        label: link.label,
        isActive: link.isActive,
        expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
        maxSessions: link.maxSessions,
        sessionsCount: project.sessions.filter((session) => session.shareLinkId === link.id).length,
      }))}
      status={project.status}
      updatedAt={project.updatedAt.toISOString()}
    />
  );
}
