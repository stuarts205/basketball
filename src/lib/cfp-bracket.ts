import { Match, Team } from "./types";

// The College Football Playoff in the CBS layout: four quarters, each a First
// Round game whose winner meets a bye team in a Quarterfinal. The first two
// quarters are the left side and meet in the first Semifinal; the last two
// are the right side. The Semifinal winners meet in the middle.
export type CfpQuarter = { firstRound: Match; quarterfinal: Match };
export type CfpBracketState = {
  // The year the playoff ends, in January; see cfpSeason.
  year: number;
  quarters: [CfpQuarter, CfpQuarter, CfpQuarter, CfpQuarter];
  semifinals: [Match, Match];
  championship: Match;
  // A user's saved picks, game id to team name. A played game they didn't
  // pick still shows its real winner so later games can be picked; this says
  // which winners they actually chose, for scoring.
  picks?: Record<string, string>;
  // The user's tiebreaker: their predicted Championship final score, for the
  // team they picked to win and for the other team. Missing until they enter
  // it, and only kept while they have a Championship pick.
  tiebreaker?: { winnerScore: number; loserScore: number };
};

// The playoff's rounds in order, with the games in each.
export const CFP_ROUNDS: {
  name: string;
  matches: (state: CfpBracketState) => Match[];
}[] = [
  {
    name: "First Round",
    matches: (state) => state.quarters.map((quarter) => quarter.firstRound),
  },
  {
    name: "Quarterfinals",
    matches: (state) => state.quarters.map((quarter) => quarter.quarterfinal),
  },
  { name: "Semifinals", matches: (state) => state.semifinals },
  { name: "Championship", matches: (state) => [state.championship] },
];

// Where each game's winner goes: the next game and which of its slots. A
// First Round winner takes a Quarterfinal's top slot, above the bye team.
const ADVANCES_TO: Record<string, { id: string; slot: 0 | 1 }> = {
  "cfp-r1-1": { id: "cfp-qf-1", slot: 0 },
  "cfp-r1-2": { id: "cfp-qf-2", slot: 0 },
  "cfp-r1-3": { id: "cfp-qf-3", slot: 0 },
  "cfp-r1-4": { id: "cfp-qf-4", slot: 0 },
  "cfp-qf-1": { id: "cfp-sf-1", slot: 0 },
  "cfp-qf-2": { id: "cfp-sf-1", slot: 1 },
  "cfp-qf-3": { id: "cfp-sf-2", slot: 0 },
  "cfp-qf-4": { id: "cfp-sf-2", slot: 1 },
  "cfp-sf-1": { id: "cfp-championship", slot: 0 },
  "cfp-sf-2": { id: "cfp-championship", slot: 1 },
};

// Every game, each after the games that feed it.
export function allCfpMatches(state: CfpBracketState): Match[] {
  return [
    ...state.quarters.flatMap((quarter) => [
      quarter.firstRound,
      quarter.quarterfinal,
    ]),
    ...state.semifinals,
    state.championship,
  ];
}

// Where the playoff stands, for how often pages refresh its scores: a game
// is being played, games are still to come, or every game is final (or
// there are none).
// The season the playoff is named for, the year before it ends: the playoff
// stored as 2027 is the 2026 College Football Playoff.
export function cfpSeason(year: number) {
  return year - 1;
}

export type CfpPhase = "live" | "waiting" | "over";

export function cfpPhase(games: { status: string }[]): CfpPhase {
  if (games.some((game) => game.status === "live")) return "live";
  return games.some((game) => game.status !== "final") ? "waiting" : "over";
}

// Whether the first game has kicked off, after which picks can't be reset.
export function cfpPlayoffStarted(games: { status: string }[]) {
  return games.some((game) => game.status !== "upcoming");
}

function mapCfpMatches(
  state: CfpBracketState,
  change: (match: Match) => Match,
): CfpBracketState {
  return {
    ...state,
    quarters: state.quarters.map((quarter) => ({
      firstRound: change(quarter.firstRound),
      quarterfinal: change(quarter.quarterfinal),
    })) as CfpBracketState["quarters"],
    semifinals: state.semifinals.map(change) as [Match, Match],
    championship: change(state.championship),
  };
}

// Picks `team` to win a game and moves it into the next game. A team it
// replaces is taken out of every later game it had been picked to win.
export function pickCfpWinner(
  state: CfpBracketState,
  matchId: string,
  team: Team,
): CfpBracketState {
  const games = new Map(
    allCfpMatches(state).map((match) => [
      match.id,
      { ...match, teams: [...match.teams] as Match["teams"] },
    ]),
  );
  const game = games.get(matchId);
  if (!game) return state;
  const previous = game.winner;
  game.winner = team;
  const first = ADVANCES_TO[matchId];
  if (first) games.get(first.id)!.teams[first.slot] = team;
  if (previous && previous.name !== team.name) {
    for (let at = first; at; at = ADVANCES_TO[at.id]) {
      const later = games.get(at.id)!;
      if (later.winner?.name !== previous.name) break;
      later.winner = null;
      const next = ADVANCES_TO[at.id];
      if (next) games.get(next.id)!.teams[next.slot] = null;
    }
  }
  return mapCfpMatches(state, (match) => games.get(match.id)!);
}
