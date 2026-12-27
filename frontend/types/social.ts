export type PredictionBucket = "0-5" | "6-10" | "11+";

export interface PredictionRecord {
  id: number;
  match_id: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actual_runs?: number | null;
  actual_bucket?: string;
  points: number;
  is_scored: boolean;
  submitted_at: string;
}

export interface MilestoneUserPick {
  id: number;
  bucket: string;
  actual_runs: number | null;
  actual_bucket: string;
  points: number;
  is_scored: boolean;
  submitted_at: string;
}

export interface MilestoneStatusItem {
  innings: number;
  milestone_overs: 6 | 10 | 15 | 20;
  label: string;
  buckets: string[];
  is_locked: boolean;
  lock_reason: string;
  current_runs: number;
  current_overs: string;
  user_prediction: MilestoneUserPick | null;
}

export interface MilestonePredictionRecord {
  id: number;
  match_id: string;
  innings: number;
  milestone_overs: 6 | 10 | 15 | 20;
  bucket: string;
  actual_runs: number | null;
  actual_bucket: string;
  points: number;
  is_scored: boolean;
  submitted_at: string;
}

export interface MyPredictionsResponse {
  next_open: {
    innings: number;
    over: number;
  };
  open_overs?: number[];
  overs_limit?: number;
  current_innings?: number;
  predictions: PredictionRecord[];
  milestones?: MilestoneStatusItem[];
  milestone_predictions?: MilestonePredictionRecord[];
}

export interface ProfilePredictionItem {
  id: string;
  kind: "over" | "milestone";
  match_id: string;
  match_label: string;
  innings: number;
  target_over: number;
  target_label: string;
  bucket: string;
  actual_runs: number | null;
  actual_bucket: string;
  points: number;
  max_points: number;
  is_scored: boolean;
  outcome: "exact" | "adjacent" | "missed" | "pending";
  submitted_at: string;
}

export interface ProfilePredictionSummary {
  total_points: number;
  over_points: number;
  milestone_points: number;
  total_predictions: number;
  scored_count: number;
  pending_count: number;
  exact_hits: number;
  adjacent_hits: number;
  missed_count: number;
  accuracy_pct: number;
}

export interface ProfilePredictionHistoryResponse {
  user: {
    id: number;
    email: string;
    name: string;
    role: "FAN" | "ADMIN";
    created_at: string;
  };
  summary: ProfilePredictionSummary;
  predictions: ProfilePredictionItem[];
}

export interface LeaderboardEntry {
  rank: number;
  user_id: number;
  name: string;
  points: number;
  over_points?: number;
  milestone_points?: number;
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
