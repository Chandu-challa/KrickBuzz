import { apiRequest } from "@/services/api";

export interface AuthUser {
  id: number | string;
  email: string;
  name: string;
  role: "FAN" | "ADMIN";
}

export interface AuthResponse {
  token: string;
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
 * Auth API client wired to the mandatory assessment contract:
 *   POST /api/auth/login
 *   POST /api/auth/signup
 *
 * Backend implementation arrives in Stage 5.
 * Never bypasses errors or fabricates a logged-in session.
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
