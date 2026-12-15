// S09 Submission: once the S08 cost sheet is approved by the CEO, Kowsalya moves the tender here
// and records the outcome - win or loss - plus any lessons for next time, e.g. "Our price was 8%
// higher than the winner."
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  getSubmission,
  setSubmissionResult,
  startSubmission,
  type SubmissionResult,
  type SubmissionState,
} from "@/services/submission";

export function MoveToSubmissionButton({
  aiTenderId,
  ceoApproved,
}: {
  aiTenderId: number;
  ceoApproved: boolean;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const KEY = ["ai-tenders", aiTenderId, "submission"];
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: () => getSubmission(aiTenderId),
    refetchOnWindowFocus: false,
  });

  const goToModule = () =>
    navigate({ to: "/submission/$aiTenderId", params: { aiTenderId: String(aiTenderId) } });

  const start = useMutation({
    mutationFn: () => startSubmission(aiTenderId),
    onSuccess: (s) => {
      qc.setQueryData(KEY, s);
      goToModule();
    },
    onError: (e: Error) => toast.error("Could not open Submission", { description: e.message }),
  });

  if (!data) return null;

  if (!data.started) {
    return (
      <div className="space-y-1">
        <Button
          variant="outline"
          className="gap-1.5"
          disabled={!ceoApproved || start.isPending}
          onClick={() => start.mutate()}
        >
          {start.isPending ? <Loader2 className="size-4 animate-spin" /> : <ClipboardCheck className="size-4" />}
          Move to submission
        </Button>
        {!ceoApproved && (
          <p className="text-xs text-muted-foreground">The CEO must approve the cost sheet first.</p>
        )}
      </div>
    );
  }

  return (
    <Button variant="outline" asChild className="gap-1.5">
      <Link to="/submission/$aiTenderId" params={{ aiTenderId: String(aiTenderId) }}>
        <ClipboardCheck className="size-4" /> Open Submission
      </Link>
    </Button>
  );
}

export function SubmissionModule({ aiTenderId }: { aiTenderId: number }) {
  const qc = useQueryClient();
  const queryKey = ["ai-tenders", aiTenderId, "submission"];
  const { data } = useQuery({
    queryKey,
    queryFn: () => getSubmission(aiTenderId),
    refetchOnWindowFocus: false,
  });
  const set = (s: SubmissionState) => qc.setQueryData(queryKey, s);

  if (!data) return null;

  return <SubmissionForm aiTenderId={aiTenderId} data={data} onUpdated={set} />;
}

function SubmissionForm({
  aiTenderId,
  data,
  onUpdated,
}: {
  aiTenderId: number;
  data: SubmissionState;
  onUpdated: (s: SubmissionState) => void;
}) {
  const [result, setResult] = useState<SubmissionResult | null>(data.result);
  const [lessons, setLessons] = useState(data.lessons_learned);

  const save = useMutation({
    mutationFn: () => setSubmissionResult(aiTenderId, result as SubmissionResult, lessons.trim()),
    onSuccess: (s) => {
      onUpdated(s);
      toast.success("Result saved");
    },
    onError: (e: Error) => toast.error("Could not save the result", { description: e.message }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardCheck className="size-4" /> Submission
        </CardTitle>
        <CardDescription>
          Record whether this tender was won or lost, and any lessons for next time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex gap-2">
          <Button
            variant={result === "win" ? "default" : "outline"}
            className="gap-1.5"
            onClick={() => setResult("win")}
          >
            <TrendingUp className="size-4" /> Win
          </Button>
          <Button
            variant={result === "loss" ? "default" : "outline"}
            className="gap-1.5"
            onClick={() => setResult("loss")}
          >
            <TrendingDown className="size-4" /> Loss
          </Button>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Lessons for next time
          </label>
          <Textarea
            placeholder='e.g. "Our price was 8% higher than the winner."'
            value={lessons}
            onChange={(e) => setLessons(e.target.value)}
            className="min-h-24 text-sm"
          />
        </div>
        <Button className="gap-1.5" disabled={!result || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
          Save result
        </Button>
        {data.result && data.result_recorded_at && (
          <p className="text-xs text-muted-foreground">
            Recorded {data.result === "win" ? "a win" : "a loss"} by {data.result_recorded_by} ·{" "}
            {new Date(data.result_recorded_at.replace(" ", "T") + "Z").toLocaleString()}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
