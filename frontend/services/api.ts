import { clearAuthSession } from "@/lib/auth-storage";
import { resolveApiUrl } from "@/lib/config";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

type RequestOptions = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>;
  token?: string | null;
};

/**
 * Shared native Fetch wrapper for all Django REST API calls.
 * Centralizes base URL, JSON headers, optional JWT attachment, and error parsing.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { token, headers = {}, ...rest } = options;
  const url = `${resolveApiUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  const response = await fetch(url, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    // If a stored JWT is expired or invalidated (e.g., secret rotation),
    // clear the stale session automatically instead of leaving broken controls.
    if (response.status === 401 && token) {
      clearAuthSession();
      throw new ApiError(
        "Your session expired. Please sign in again.",
        401,
        body
      );
    }
    let message = `Request failed with status ${response.status}`;
    if (typeof body === "object" && body !== null) {
      if ("detail" in body && body.detail) {
        message = String((body as { detail: unknown }).detail);
      } else {
        const firstEntry = Object.entries(body as Record<string, unknown>)[0];
        if (firstEntry) {
          const [field, val] = firstEntry;
          const text = Array.isArray(val) ? val.join(" ") : String(val);
          message = `${field}: ${text}`;
        }
      }
    }
    throw new ApiError(message, response.status, body);
  }

  return body as T;
}

export interface HealthResponse {
  status: string;
}

export function checkBackendHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/api/health", { cache: "no-store" });
}
