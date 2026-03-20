import { notFound } from "next/navigation";
import { ProjectWorkbench } from "@/components/project-workbench";
import { isAdmin, requireUser } from "@/lib/auth";
import { DEFAULT_INTERVIEWER_PROMPT, DEFAULT_INTERVIEW_BACKGROUND_PROMPT } from "@/lib/interviewer-prompt";
import { getProjectDetail } from "@/lib/project-data";
import { safeJsonParse } from "@/lib/utils";

type ProjectDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ flash?: string | string[] }>;
};

export default async function ProjectDetailPage({ params, searchParams }: ProjectDetailPageProps) {
  const user = await requireUser();
  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const flashValue = Array.isArray(resolvedSearchParams?.flash)
    ? resolvedSearchParams?.flash[0]
    : resolvedSearchParams?.flash;
  const project = await getProjectDetail(user, id);

  if (!project) {
    notFound();
  }

  return (
    <ProjectWorkbench
      createdByName={project.createdBy.name}
      deleteRequestedAt={project.deleteRequestedAt?.toISOString() ?? null}
      deleteRequestedByName={project.deleteRequestedBy?.name ?? null}
      initialEditorState={{
        id: project.id,
        workspaceId: project.workspaceId,
        name: project.name,
        objective: project.objective,
        background: project.background || DEFAULT_INTERVIEW_BACKGROUND_PROMPT,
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
      isAdmin={isAdmin(user)}
      latestSnapshot={
        project.analysisSnapshots[0]
          ? {
              id: project.analysisSnapshots[0].id,
              createdAt: project.analysisSnapshots[0].createdAt.toISOString(),
              metricsJson: project.analysisSnapshots[0].metricsJson,
            }
          : null
      }
      projectId={project.id}
      projectName={project.name}
      initialSuccessFlash={
        flashValue === "draft-saved"
          ? "draft-saved"
          : flashValue === "project-published"
            ? "project-published"
            : null
      }
      sessions={project.sessions.map((session) => ({
        id: session.id,
        publicToken: session.publicToken,
        respondentName: session.respondentName,
        respondentIp: session.respondentIp,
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
      workspaceName={project.workspace.name}
    />
  );
}
