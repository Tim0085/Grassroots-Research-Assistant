import { InterviewExperience } from "@/components/interview-experience";
import { getShareLinkByCode, isShareLinkAvailable } from "@/lib/project-data";
import { safeJsonParse } from "@/lib/utils";

type InterviewPageProps = {
  params: Promise<{ shareCode: string }>;
};

export default async function InterviewPage({ params }: InterviewPageProps) {
  const { shareCode } = await params;
  const shareLink = await getShareLinkByCode(shareCode);

  const fallbackProject = {
    name: "\u8bbf\u8c08\u9879\u76ee",
    introText: "\u60a8\u597d\uff0c\u6b22\u8fce\u53c2\u4e0e\u672c\u6b21\u8bbf\u8c08\u3002",
    consentText: "\u672c\u6b21\u8bbf\u8c08\u4ec5\u7528\u4e8e\u7814\u7a76\u5206\u6790\uff0c\u786e\u8ba4\u540e\u5373\u53ef\u5f00\u59cb\u3002",
    closingText: "\u611f\u8c22\u60a8\u7684\u53c2\u4e0e\u3002",
    saveInterviewAudio: false,
    respondentFields: [],
    questions: [],
  };

  if (!shareLink) {
    return (
      <InterviewExperience
        available={false}
        project={fallbackProject}
        shareCode={shareCode}
        unavailableMessage="\u8fd9\u4e2a\u5206\u4eab\u94fe\u63a5\u4e0d\u5b58\u5728\uff0c\u53ef\u80fd\u5df2\u88ab\u5220\u9664\u6216\u586b\u5199\u9519\u8bef\u3002"
      />
    );
  }

  const available = isShareLinkAvailable(shareLink);

  return (
    <InterviewExperience
      available={available}
      project={{
        name: shareLink.project.name,
        introText: shareLink.project.introText,
        consentText: shareLink.project.consentText,
        closingText: shareLink.project.closingText,
        saveInterviewAudio: shareLink.project.saveInterviewAudio,
        respondentFields: shareLink.project.respondentFields.map((field) => ({
          key: field.key,
          label: field.label,
          type: field.type,
          required: field.required,
          placeholder: field.placeholder,
          options: safeJsonParse<string[]>(field.optionsJson, []),
        })),
        questions: shareLink.project.questions.map((question) => ({
          order: question.order,
          text: question.text,
          questionType: question.questionType,
          imageUrl: question.imageUrl,
          options: safeJsonParse<string[]>(question.optionsJson, []),
        })),
      }}
      shareCode={shareCode}
      unavailableMessage="\u8fd9\u4e2a\u5206\u4eab\u94fe\u63a5\u5f53\u524d\u4e0d\u53ef\u7528\uff0c\u53ef\u80fd\u5df2\u505c\u7528\u3001\u8fc7\u671f\u6216\u8fbe\u5230\u8bbf\u8c08\u6b21\u6570\u4e0a\u9650\u3002"
    />
  );
}
