import { apiRequest } from "@/services/api";

export interface AuthUser {
  id: number | string;
  email: string;
  name: string;
  role: "FAN" | "ADMIN";
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  refresh?: string;
  user: AuthUser;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

/**
 * Auth API client wired to the Django SimpleJWT backend:
 *   POST /api/auth/login
 *   POST /api/auth/signup
 *   GET  /api/auth/me
 */
export function loginRequest(payload: LoginPayload): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function signupRequest(payload: SignupPayload): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getMeRequest(token: string): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>("/api/auth/me", {
    method: "GET",
    token,
    cache: "no-store",
  });
}

/** Extract a readable message from DRF serializer error objects (e.g. { password: [...] }). */
export function formatAuthError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const record = data as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  for (const val of Object.values(record)) {
    if (Array.isArray(val) && typeof val[0] === "string") return val[0];
    if (typeof val === "string") return val;
  }
  return fallback;
}
