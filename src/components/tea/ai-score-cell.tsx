/**
 * AI Score column on the Tenders page: a coloured 0–100 badge per tender, with the AI's
 * reason and matched interests on hover. Scores stream in via services/ai-score.ts.
 */
import { AlertTriangle, Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TenderScore } from "@/services/ai-score";
import { cn } from "@/lib/utils";

export type ScoreState = { status: "loading" } | ({ status: "done" } & TenderScore);

export function scoreTone(score: number) {
  return score >= 70
    ? "bg-status-green/15 text-status-green ring-status-green/30"
    : score >= 40
      ? "bg-status-yellow/15 text-status-yellow ring-status-yellow/30"
      : "bg-status-red/15 text-status-red ring-status-red/30";
}

export function AiScoreCell({ state }: { state: ScoreState | undefined }) {
  if (!state) return <span className="text-xs text-muted-foreground/60">—</span>;

  if (state.status === "loading") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        Scoring
      </span>
    );
  }

  if (state.score === null) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex cursor-help items-center gap-1 text-xs text-status-red">
            <AlertTriangle className="size-3.5" />
            Failed
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">{state.error ?? "Could not score"}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex min-w-10 cursor-help justify-center rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ring-1 animate-in fade-in zoom-in-75",
            scoreTone(state.score),
          )}
        >
          {state.score}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1.5">
        {state.reason && <p>{state.reason}</p>}
        {state.matched_interests.length > 0 && (
          <p className="font-semibold">Matches: {state.matched_interests.join(", ")}</p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
