export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PlayerSummary {
  id: number;
  external_id: string | null;
  name: string;
  image_url: string;
  country: string;
  role: string;
  batting_style: string;
  bowling_style: string;
}

export interface PlayerTeamMembership {
  team_id: number;
  team_name: string;
  team_short_name: string;
  team_logo_url: string;
  season: string;
  squad_label: string;
}

export interface PlayerDetail extends PlayerSummary {
  last_synced_at: string | null;
  teams: PlayerTeamMembership[];
}

export interface TeamSummary {
  id: number;
  external_id: string | null;
  name: string;
  short_name: string;
  country: string;
  logo_url: string;
  player_count: number;
  last_synced_at: string | null;
}

export interface SquadMember {
  season: string;
  squad_label: string;
  player: PlayerSummary;
}

export interface TeamDetail extends TeamSummary {
  squad: SquadMember[];
}
