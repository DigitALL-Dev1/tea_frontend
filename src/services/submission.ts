/**
 * S09 Submission API client: once the S08 cost sheet is approved by the CEO, Kowsalya moves the
 * tender to Submission and records the outcome - win or loss - plus any lessons for next time.
 * See tea_backend/api/submission.py.
 */
import { getStoredAuth } from "./auth";
import { API_BASE_URL } from "./api-config";

const API_BASE = `${API_BASE_URL}/api/v1/ai-tenders`;

async function request<T>(init?: RequestInit, path = ""): Promise<T> {
  const auth = getStoredAuth();
  if (!auth) throw new Error("Not authenticated");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${auth.token}`,
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(error.detail || "Request failed");
  }
  return (await response.json()) as T;
}

export type SubmissionResult = "win" | "loss";

export interface SubmissionState {
  started: boolean;
  started_at: string | null;
  started_by: string | null;
  result: SubmissionResult | null;
  result_recorded_at: string | null;
  result_recorded_by: string | null;
  lessons_learned: string;
}

/** "Move to submission": opens this stage for the tender (safe to call again). */
export function startSubmission(id: number): Promise<SubmissionState> {
  return request<SubmissionState>({ method: "POST" }, `/${id}/submission/start`);
}

export function getSubmission(id: number): Promise<SubmissionState> {
  return request<SubmissionState>(undefined, `/${id}/submission`);
}

export function setSubmissionResult(
  id: number,
  result: SubmissionResult,
  lessonsLearned: string,
): Promise<SubmissionState> {
  return request<SubmissionState>(
    { method: "PUT", body: JSON.stringify({ result, lessons_learned: lessonsLearned }) },
    `/${id}/submission/result`,
  );
}

export interface SubmissionListItem {
  ai_tender_id: number;
  title: string | null;
  agency: string | null;
  reference: string | null;
  deadline: string | null;
  started_at: string;
  result: SubmissionResult | null;
}

/** Every tender this user has moved into Submission - for the "Submission" nav item. */
export function listSubmissions(): Promise<SubmissionListItem[]> {
  return request<SubmissionListItem[]>(undefined, "/submission");
}
