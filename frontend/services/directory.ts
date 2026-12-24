import { apiRequest } from "@/services/api";
import type {
  PaginatedResponse,
  PlayerDetail,
  PlayerSummary,
  TeamDetail,
  TeamSummary,
} from "@/types/directory";

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim() !== "") {
      qs.set(key, String(value).trim());
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export function fetchTeams(params: {
  q?: string;
  country?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<TeamSummary>> {
  return apiRequest<PaginatedResponse<TeamSummary>>(
    `/api/teams${buildQuery(params)}`,
    { cache: "no-store" }
  );
}

export function fetchTeamDetail(id: string | number): Promise<TeamDetail> {
  return apiRequest<TeamDetail>(`/api/teams/${id}`, { cache: "no-store" });
}

export function fetchPlayers(params: {
  q?: string;
  country?: string;
  role?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<PlayerSummary>> {
  return apiRequest<PaginatedResponse<PlayerSummary>>(
    `/api/players${buildQuery(params)}`,
    { cache: "no-store" }
  );
}

export function fetchPlayerDetail(id: string | number): Promise<PlayerDetail> {
  return apiRequest<PlayerDetail>(`/api/players/${id}`, { cache: "no-store" });
}

export interface DirectorySyncResult {
  status: string;
  teams_created?: number;
  teams_updated?: number;
  players_created?: number;
  players_updated?: number;
  detail?: string;
}

export function syncDirectory(
  payload: { teams_offset?: number; players_offset?: number; sync_players?: boolean },
  token: string
): Promise<DirectorySyncResult> {
  return apiRequest<DirectorySyncResult>("/api/teams/sync", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}
