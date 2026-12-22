export interface TeamPreview {
  id: string;
  code: string;
  name: string;
  shortName: string;
  region: string;
  homeCity: string;
  logo: string;
}

export interface MatchPreview {
  id: string;
  format: string;
  teamA: TeamPreview;
  teamB: TeamPreview;
  venue: string;
  statusLabel: string;
}

/**
 * Original fictional squads mapped to the optimized WebP crests
 * generated from frontend/public/TeamLogos/ (22.8 MB -> 130.9 KB).
 * Real synchronized directory records replace preview lists in Stage 6.
 */
export const FEATURED_TEAMS: TeamPreview[] = [
  {
    id: "deccan-falcons",
    code: "DF",
    name: "Deccan Falcons",
    shortName: "Falcons",
    region: "South Zone",
    homeCity: "Hyderabad",
    logo: "/assets/teams/team-1.webp",
  },
  {
    id: "western-stallions",
    code: "WS",
    name: "Western Stallions",
    shortName: "Stallions",
    region: "West Zone",
    homeCity: "Mumbai",
    logo: "/assets/teams/team-2.webp",
  },
  {
    id: "himalayan-panthers",
    code: "HP",
    name: "Himalayan Panthers",
    shortName: "Panthers",
    region: "North Zone",
    homeCity: "Dharamshala",
    logo: "/assets/teams/team-3.webp",
  },
  {
    id: "kalinga-cobras",
    code: "KC",
    name: "Kalinga Cobras",
    shortName: "Cobras",
    region: "East Coast",
    homeCity: "Bhubaneswar",
    logo: "/assets/teams/team-4.webp",
  },
  {
    id: "bengal-roar",
    code: "BR",
    name: "Bengal Roar",
    shortName: "Roar",
    region: "East Zone",
    homeCity: "Kolkata",
    logo: "/assets/teams/team-5.webp",
  },
];

const byId = (id: string) =>
  FEATURED_TEAMS.find((team) => team.id === id) || FEATURED_TEAMS[0];

export const HERO_MATCH_PREVIEW = {
  matchId: "demo",
  teamA: byId("deccan-falcons"),
  teamB: byId("kalinga-cobras"),
};

export const UPCOMING_MATCH_PREVIEWS: MatchPreview[] = [
  {
    id: "preview-1",
    format: "T20 Preview",
    teamA: byId("deccan-falcons"),
    teamB: byId("kalinga-cobras"),
    venue: "Central Stadium, Hyderabad",
    statusLabel: "Demo feed · Stage 8",
  },
  {
    id: "preview-2",
    format: "ODI Preview",
    teamA: byId("western-stallions"),
    teamB: byId("himalayan-panthers"),
    venue: "Highland Ground, Mumbai",
    statusLabel: "Fixture preview",
  },
  {
    id: "preview-3",
    format: "T20 Preview",
    teamA: byId("bengal-roar"),
    teamB: byId("deccan-falcons"),
    venue: "Riverfront Arena, Kolkata",
    statusLabel: "Fixture preview",
  },
];
