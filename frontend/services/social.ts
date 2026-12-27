import { apiRequest } from "@/services/api";
import type {
  AskMatchResponse,
  ChatMessageItem,
  LeaderboardEntry,
  MilestonePredictionRecord,
  MyPredictionsResponse,
  PredictionBucket,
  PredictionRecord,
  ProfilePredictionHistoryResponse,
} from "@/types/social";

export function submitPrediction(
  matchId: string,
  payload: { innings: number; over: number; bucket: PredictionBucket },
  token: string
): Promise<{ prediction: PredictionRecord }> {
  return apiRequest<{ prediction: PredictionRecord }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export function submitMilestonePrediction(
  matchId: string,
  payload: { innings: number; milestone_overs: 6 | 10 | 15 | 20; bucket: string },
  token: string
): Promise<{ milestone_prediction: MilestonePredictionRecord }> {
  return apiRequest<{ milestone_prediction: MilestonePredictionRecord }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/milestones`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }
  );
}

export function fetchMyPredictions(
  matchId: string,
  token: string
): Promise<MyPredictionsResponse> {
  return apiRequest<MyPredictionsResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
    { token, cache: "no-store" }
  );
}

export function fetchMyPredictionHistory(
  token: string
): Promise<ProfilePredictionHistoryResponse> {
  return apiRequest<ProfilePredictionHistoryResponse>("/api/predictions/me", {
    token,
    cache: "no-store",
  });
}

export function fetchLeaderboard(
  matchId: string
): Promise<{ match_id: string; leaderboard: LeaderboardEntry[] }> {
  return apiRequest(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    { cache: "no-store" }
  );
}

export function fetchChatMessages(
  matchId: string
): Promise<{ messages: ChatMessageItem[] }> {
  return apiRequest<{ messages: ChatMessageItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { cache: "no-store" }
  );
}

export function postChatMessage(
  matchId: string,
  text: string,
  token: string
): Promise<{ message: ChatMessageItem }> {
  return apiRequest<{ message: ChatMessageItem }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    {
      method: "POST",
      token,
      body: JSON.stringify({ text }),
    }
  );
}

export function askMatch(
  matchId: string,
  question: string
): Promise<AskMatchResponse> {
  return apiRequest<AskMatchResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    {
      method: "POST",
      body: JSON.stringify({ question }),
    }
  );
}
