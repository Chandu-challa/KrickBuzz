export type PredictionBucket = "0-5" | "6-10" | "11+";

export interface PredictionRecord {
  id: number;
  match_id: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number;
  is_scored: boolean;
  submitted_at: string;
}

export interface MyPredictionsResponse {
  next_open: {
    innings: number;
    over: number;
  };
  predictions: PredictionRecord[];
}

export interface LeaderboardEntry {
  rank: number;
  user_id: number;
  name: string;
  points: number;
  predictions_count: number;
  scored_count: number;
  exact_hits: number;
}

export interface ChatMessageItem {
  type?: "chat";
  id: number;
  match_id: string;
  user_id: number;
  user_name: string;
  user_role: "FAN" | "ADMIN";
  text: string;
  created_at: string;
}

export interface AskMatchResponse {
  answer: string;
  source: string;
}

export interface CommentaryUpdateEvent {
  type: "commentary";
  seq: number;
  commentary: string;
  commentary_status: "AI" | "FALLBACK";
}
