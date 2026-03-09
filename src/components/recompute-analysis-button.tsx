"use client";

import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

type RecomputeAnalysisButtonProps = {
  projectId: string;
};

export function RecomputeAnalysisButton({ projectId }: RecomputeAnalysisButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/projects/${projectId}/analysis/recompute`, { method: "POST" });
      if (!response.ok) {
        setError("重算分析失败，请稍后重试。");
        return;
      }

      router.refresh();
    } catch {
      setError("网络异常，暂时无法重算分析。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack-gap small-gap">
      <button className="btn-secondary" disabled={pending} onClick={handleClick} type="button">
        <RefreshCw size={16} />
        {pending ? "重算中..." : "重算分析快照"}
      </button>
      {error ? <p className="helper-text danger-text wrap-anywhere" role="alert">{error}</p> : null}
    </div>
  );
}
