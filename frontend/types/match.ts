export interface MatchTeam {
  id: number;
  name: string;
  short_name: string;
  country: string;
  logo_url: string;
}

export interface InningsSummary {
  innings_number: number;
  display_innings?: number;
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
  toss_summary?: string;
  series_match_number?: number;
  phase_label?: string;
  rrr?: number | null;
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

export interface StandingRow {
  rank: number;
  team_id: number;
  name: string;
  short_name: string;
  country: string;
  logo_url: string;
  player_count: number;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
  highest_score: number;
  highest_score_display: string;
  recent_form: Array<"W" | "L" | "T">;
  qualified_top4?: boolean;
}

export interface PlayoffFixture {
  stage: string;
  title: string;
  team_a: string;
  team_a_short: string;
  team_b: string;
  team_b_short: string;
  stakes: string;
}

export interface TournamentMeta {
  teams_count: number;
  players_total: number;
  league_matches: number;
  matches_per_team: number;
  playoff_matches: number;
  total_tournament_matches: number;
}

export interface TournamentRecordScore {
  team: string;
  short_name: string;
  runs: number;
  wickets: number;
  overs: string;
  venue: string;
  match_id: string;
  target?: number;
  innings?: number;
}

export interface TournamentRecords {
  completed_matches: number;
  upcoming_matches: number;
  live_matches: number;
  highest_team_score: TournamentRecordScore | null;
  highest_chase_score: TournamentRecordScore | null;
  venue_completed_counts: Record<string, number>;
}

export interface TournamentStandingsResponse {
  standings: StandingRow[];
  playoffs?: PlayoffFixture[];
  tournament_meta?: TournamentMeta;
  records: TournamentRecords;
  note: string;
}
