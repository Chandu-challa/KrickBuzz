import { apiRequest } from "@/services/api";
import type { BallEvent, MatchDetailResponse, MatchSummary } from "@/types/match";

export function fetchMatches(status?: string): Promise<{ matches: MatchSummary[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiRequest<{ matches: MatchSummary[] }>(`/api/matches${qs}`, {
    cache: "no-store",
  });
}

export function fetchMatchDetail(matchId: string): Promise<MatchDetailResponse> {
  return apiRequest<MatchDetailResponse>(
    `/api/matches/${encodeURIComponent(matchId)}`,
    { cache: "no-store" }
  );
}

export function fetchBallsSince(
  matchId: string,
  since: number
): Promise<{ balls: BallEvent[] }> {
  return apiRequest<{ balls: BallEvent[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    { cache: "no-store" }
  );
}

export function controlSimulator(
  matchId: string,
  action: "start" | "stop" | "toggle" | "step",
  token: string
): Promise<{
  status: string;
  action: string;
  simulator_running: boolean;
  match_status?: string;
  ball?: BallEvent;
}> {
  return apiRequest(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: "POST",
    token,
    body: JSON.stringify({ action }),
  });
}
