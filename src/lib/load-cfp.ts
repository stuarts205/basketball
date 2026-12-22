import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { cfpGames, cfpPicks, cfpTeams } from "@/db/schema";
import { CfpBracketState, allCfpMatches, pickCfpWinner } from "./cfp-bracket";
import { Match, Team } from "./types";

// Seeds 1 to 4 skip the First Round and wait in a Quarterfinal.
const BYE_SEEDS = 4;

type Database = Pick<typeof db, "select">;

// One of a member's brackets in a playoff group.
export type CfpBracketOwner = {
  userId: string;
  groupId: string;
  bracketNumber: number;
};

// Builds the playoff bracket from the database, or null before it's loaded.
// With an owner, their saved picks fill it in; a game they didn't pick that
// already has a result shows its real winner, so later games can be picked.
// Without one, every game with a result shows its real winner, as on the
// live bracket.
export async function loadCfpBracket(
  owner?: CfpBracketOwner,
  database: Database = db,
): Promise<CfpBracketState | null> {
  // One query at a time: inside a transaction they share one connection.
  const games = await database.select().from(cfpGames);
  if (!games.length) return null;
  const teams = await database.select().from(cfpTeams);
  const picks = owner
    ? await database
        .select({
          gameId: cfpGames.gameId,
          teamName: cfpTeams.name,
          finalScoreWinner: cfpPicks.finalScoreWinner,
          finalScoreLoser: cfpPicks.finalScoreLoser,
        })
        .from(cfpPicks)
        .innerJoin(cfpGames, eq(cfpPicks.gameId, cfpGames.id))
        .innerJoin(cfpTeams, eq(cfpPicks.winnerTeamId, cfpTeams.id))
        .where(
          and(
            eq(cfpPicks.userId, owner.userId),
            eq(cfpPicks.groupId, owner.groupId),
            eq(cfpPicks.bracketNumber, owner.bracketNumber),
          ),
        )
    : [];
  return buildCfpBracket(games, teams, owner ? picks : undefined);
}

// Builds the playoff bracket from rows already read: the games, the teams
// and, for one user's bracket, their picks (game id and team name, and on
// the Championship pick the tiebreaker score). Without picks it's the live
// bracket.
export function buildCfpBracket(
  games: (typeof cfpGames.$inferSelect)[],
  teams: (typeof cfpTeams.$inferSelect)[],
  picks?: {
    gameId: string;
    teamName: string;
    finalScoreWinner?: number | null;
    finalScoreLoser?: number | null;
  }[],
): CfpBracketState {
  const teamById = new Map(
    teams.map((team) => [
      team.id,
      {
        seed: team.seed,
        name: team.name,
        logo: team.logo || undefined,
        color: team.color ? `#${team.color}` : undefined,
      } satisfies Team,
    ]),
  );
  const team = (id: string | null) => (id && teamById.get(id)) || null;
  const matchById = new Map(
    games.map((game) => {
      let teams: Match["teams"] = [team(game.team1Id), team(game.team2Id)];
      let score: Match["score"] = [game.actualScore1, game.actualScore2];
      // In a Quarterfinal the First Round winner is drawn above the bye team.
      if (
        game.round === "Quarterfinal" &&
        teams[0] &&
        teams[0].seed <= BYE_SEEDS
      ) {
        teams = [teams[1], teams[0]];
        score = [score[1], score[0]];
      }
      const actualWinner = team(game.actualWinnerTeamId);
      const match: Match = {
        id: game.gameId,
        teams,
        winner: null,
        actualWinner,
        score,
        status: actualWinner
          ? "final"
          : game.status === "live"
            ? "live"
            : "upcoming",
        detail: game.statusDetail ?? undefined,
        spread: game.spread ?? undefined,
        possession:
          game.status === "live"
            ? team(game.possessionTeamId)?.name
            : undefined,
        downDistance:
          game.status === "live" ? (game.downDistance ?? undefined) : undefined,
        kickoff: game.kickoff ?? undefined,
      };
      return [game.gameId, match];
    }),
  );
  const match = (id: string) => {
    const found = matchById.get(id);
    if (!found) throw new Error(`The playoff is missing game ${id}`);
    return found;
  };
  const quarter = (index: number) => ({
    firstRound: match(`cfp-r1-${index}`),
    quarterfinal: match(`cfp-qf-${index}`),
  });
  let state: CfpBracketState = {
    year: games[0].year,
    quarters: [quarter(1), quarter(2), quarter(3), quarter(4)],
    semifinals: [match("cfp-sf-1"), match("cfp-sf-2")],
    championship: match("cfp-championship"),
  };

  // Games in bracket order, so each pick lands after the picks feeding it. A
  // saved pick whose team didn't reach the game is left out.
  const pickedTeam = new Map(
    (picks ?? []).map((pick) => [pick.gameId, pick.teamName]),
  );
  const applied: Record<string, string> = {};
  for (const { id } of allCfpMatches(state)) {
    const current = allCfpMatches(state).find((entry) => entry.id === id)!;
    const picked = pickedTeam.get(id);
    const pickedInGame =
      picked && current.teams.find((entry) => entry?.name === picked);
    if (pickedInGame) applied[id] = pickedInGame.name;
    const winner = pickedInGame || current.actualWinner;
    if (winner) state = pickCfpWinner(state, id, winner);
  }
  if (!picks) return state;
  const championship = picks.find((pick) => pick.gameId === "cfp-championship");
  return {
    ...state,
    picks: applied,
    tiebreaker:
      applied["cfp-championship"] &&
      championship?.finalScoreWinner != null &&
      championship.finalScoreLoser != null
        ? {
            winnerScore: championship.finalScoreWinner,
            loserScore: championship.finalScoreLoser,
          }
        : undefined,
  };
}
