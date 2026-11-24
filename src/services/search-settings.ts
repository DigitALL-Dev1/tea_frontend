/**
 * Tender search settings (Keywords, Countries, Agencies), stored in the backend.
 * GET /api/v1/tenders applies them automatically.
 */

import { getStoredAuth } from "./auth";
import { API_BASE_URL } from "./api-config";

const API_BASE = `${API_BASE_URL}/api/v1/settings/search`;

export interface SearchSettings {
  keywords: string[];
  countries: string[];
  agencies: string[];
}

export interface SearchSettingsResponse extends SearchSettings {
  updated_by_username: string | null;
  updated_at: string | null;
  /** Saved names that match nothing on UNGM (that filter would return no tenders). */
  unmatched_countries: string[];
  unmatched_agencies: string[];
}

export interface SearchOptions {
  countries: string[];
  agencies: string[];
}

async function request<T>(path = "", init?: RequestInit): Promise<T> {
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
    throw new Error(typeof error.detail === "string" ? error.detail : "Request failed");
  }
  return (await response.json()) as T;
}

export function getSearchSettings(): Promise<SearchSettingsResponse> {
  return request<SearchSettingsResponse>();
}

export function saveSearchSettings(settings: SearchSettings): Promise<SearchSettingsResponse> {
  return request<SearchSettingsResponse>("", { method: "PUT", body: JSON.stringify(settings) });
}

/** Country and agency names UNGM knows (for suggestions). */
export function getSearchOptions(): Promise<SearchOptions> {
  return request<SearchOptions>("/options");
}
