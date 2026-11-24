/**
 * AI Score for tenders: POST /api/v1/ai-score/stream with the selected notice IDs.
 * The backend fetches each UNGM notice, asks Claude how well it fits our interests
 * (Solar, Energy, Renewable Energy, Sustainable Living) and streams one NDJSON line per
 * tender as soon as it is scored.
 */
import { API_BASE_URL } from "./api-config";
import { getStoredAuth } from "./auth";

export interface TenderScore {
  notice_id: string;
  /** 0–100, null if the notice couldn't be scored */
  score: number | null;
  matched_interests: string[];
  /** One-line reason from the AI */
  reason: string | null;
  error: string | null;
}

export type ScoreEvent =
  | { type: "start"; notice_ids: string[]; interests: string[] }
  | ({ type: "score" } & TenderScore)
  | { type: "done" };

/** Most tenders scored in one request (matches the backend limit). */
export const MAX_SCORE_TENDERS = 25;

/** Streams scores; calls onEvent for each line. Resolves when the stream ends. */
export async function streamTenderScores(
  noticeIds: string[],
  onEvent: (e: ScoreEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");

  const response = await fetch(`${API_BASE_URL}/api/v1/ai-score/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${auth.token}`,
    },
    body: JSON.stringify({ notice_ids: noticeIds }),
    ...(signal ? { signal } : {}),
  });

  if (!response.ok || !response.body) {
    const error = await response.json().catch(() => ({ detail: "AI Score failed" }));
    throw new Error(typeof error.detail === "string" ? error.detail : "AI Score failed");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as ScoreEvent);
    }
    if (done) break;
  }
}
