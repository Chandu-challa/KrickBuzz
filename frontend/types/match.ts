export interface MatchTeam {
  id: number;
  name: string;
  short_name: string;
  country: string;
  logo_url: string;
}

export interface InningsSummary {
  innings_number: number;
  batting_team: MatchTeam;
  bowling_team: MatchTeam;
  total_runs: number;
  wickets: number;
  legal_balls: number;
  overs: string;
  crr: number;
  is_completed: boolean;
}

export interface MatchSummary {
  id: string;
  team_a: MatchTeam;
  team_b: MatchTeam;
  status: "UPCOMING" | "LIVE" | "PAUSED" | "COMPLETED";
  match_type: "T20" | "ODI" | "TEST" | "DEMO";
  overs_limit: number;
  venue: string;
  start_time: string | null;
  current_innings_number: number;
  simulator_running: boolean;
  current_innings: InningsSummary | null;
  innings_scores?: InningsSummary[];
  result_summary?: string;
}

export interface BallEvent {
  type: "ball";
  seq: number;
  match_id: string;
  innings: number;
  over_number: number;
  ball_in_over: number;
  batter_name: string;
  bowler_name: string;
  batter_runs: number;
  extras_runs: number;
  total_runs: number;
  extra_type: string;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type: string;
  delivery_type: string;
  label: string;
  commentary: string;
  commentary_status: "PENDING" | "AI" | "FALLBACK";
  score: {
    total_runs: number;
    wickets: number;
    legal_balls: number;
    overs: string;
    crr: number;
  };
  created_at: string;
}

export interface BattingRow {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string;
  strike_rate: number;
}

export interface BowlingRow {
  name: string;
  overs: string;
  runs: number;
  wickets: number;
  wides: number;
  no_balls: number;
  economy: number;
}

export interface MatchDetailResponse {
  match: MatchSummary;
  innings: InningsSummary[];
  innings_stats?: Record<
    string,
    {
      batting: BattingRow[];
      bowling: BowlingRow[];
    }
  >;
  current_stats: {
    batting: BattingRow[];
    bowling: BowlingRow[];
  };
  recent_balls: BallEvent[];
  last_seq: number;
}
