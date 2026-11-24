/**
 * Backend base URL used by every API client in src/services.
 * Set VITE_API_BASE_URL in .env to switch backends (restart the dev server after changing it):
 *   local:    http://127.0.0.1:8001
 *   deployed: http://10.1.1.17:8003
 */
export const DEFAULT_API_BASE_URL = "http://127.0.0.1:8001";

export const API_BASE_URL = (
  ((import.meta.env?.["VITE_API_BASE_URL"] as string | undefined) ?? "").trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");
