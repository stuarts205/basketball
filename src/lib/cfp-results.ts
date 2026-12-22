import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cfpGames, cfpTeams } from "@/db/schema";
import { CFP_ROUNDS } from "./cfp-bracket";

// Simulated College Football Playoff results, saved on cfp_games as each
// game's actual winner and final score: what everyone's picks are scored
// against. Picks themselves are never changed.

// Game ids by round, in bracket order (see CFP_ROUNDS).
export const ROUND_GAME_IDS = [
  ["cfp-r1-1", "cfp-r1-2", "cfp-r1-3", "cfp-r1-4"],
  ["cfp-qf-1", "cfp-qf-2", "cfp-qf-3", "cfp-qf-4"],
  ["cfp-sf-1", "cfp-sf-2"],
  ["cfp-championship"],
];

// Where each game's winner goes in the stored games. A First Round winner
// joins the bye team (team1) as a Quarterfinal's team2.
export const WINNER_GOES_TO: Record<string, { gameId: string; slot: "team1Id" | "team2Id" }> = {
  "cfp-r1-1": { gameId: "cfp-qf-1", slot: "team2Id" },
  "cfp-r1-2": { gameId: "cfp-qf-2", slot: "team2Id" },
  "cfp-r1-3": { gameId: "cfp-qf-3", slot: "team2Id" },
  "cfp-r1-4": { gameId: "cfp-qf-4", slot: "team2Id" },
  "cfp-qf-1": { gameId: "cfp-sf-1", slot: "team1Id" },
  "cfp-qf-2": { gameId: "cfp-sf-1", slot: "team2Id" },
  "cfp-qf-3": { gameId: "cfp-sf-2", slot: "team1Id" },
  "cfp-qf-4": { gameId: "cfp-sf-2", slot: "team2Id" },
  "cfp-sf-1": { gameId: "cfp-championship", slot: "team1Id" },
  "cfp-sf-2": { gameId: "cfp-championship", slot: "team2Id" },
};

export const CFP_ROUND_COUNT = CFP_ROUNDS.length;

type Game = typeof cfpGames.$inferSelect;

// The better seed usually wins: an even game between equal seeds, up to 85%
// for the biggest gaps.
function pickWinner(seed1: number, seed2: number, random: () => number) {
  const favoredFirst = seed1 <= seed2;
  const chance = Math.min(0.85, 0.5 + Math.abs(seed1 - seed2) * 0.04);
  const favoriteWins = random() < chance;
  return favoredFirst === favoriteWins ? 0 : 1;
}

// A football final: the winner scores 17-48, the loser 3-31 and always less.
function finalScore(random: () => number): [winner: number, loser: number] {
  const winner = 17 + Math.floor(random() * 32);
  const loser = Math.min(winner - 1, 3 + Math.floor(random() * 29));
  return [winner, loser];
}

// Plays the playoff through round `through` (1 = First Round ... 4 =
// Championship). Results already saved in those rounds are kept; their
// remaining games are played. Every later round is cleared, along with the
// teams that had advanced into it. Returns how many games have a result.
export async function simulateCfpThrough(
  through: number,
  random: () => number = Math.random,
  database: Pick<typeof db, "transaction"> = db,
): Promise<number> {
  return database.transaction(async (tx) => {
    const rows = await tx.select().from(cfpGames);
    const teams = await tx
      .select({ id: cfpTeams.id, seed: cfpTeams.seed })
      .from(cfpTeams);
    const seedOf = new Map(teams.map((team) => [team.id, team.seed]));
    const byId = new Map(rows.map((row) => [row.gameId, { ...row }]));
    const game = (gameId: string) => {
      const found = byId.get(gameId);
      if (!found) throw new Error(`The playoff is missing game ${gameId}`);
      return found;
    };

    // Start from the seeded field: First Round matchups and the bye teams.
    for (const gameId of ROUND_GAME_IDS.slice(1).flat()) {
      const entry = game(gameId);
      if (gameId.startsWith("cfp-qf-")) entry.team2Id = null;
      else entry.team1Id = entry.team2Id = null;
    }

    let decided = 0;
    ROUND_GAME_IDS.forEach((gameIds, roundIndex) => {
      for (const gameId of gameIds) {
        const entry: Game = game(gameId);
        const { team1Id, team2Id } = entry;
        const played = roundIndex < through && team1Id && team2Id;
        if (!played) {
          entry.actualWinnerTeamId = null;
          entry.actualScore1 = entry.actualScore2 = null;
          entry.status = "upcoming";
          entry.statusDetail = null;
          entry.possessionTeamId = null;
          entry.downDistance = null;
          continue;
        }
        // Keep a saved result whose winner is still in this game.
        const kept =
          entry.actualWinnerTeamId === team1Id ||
          entry.actualWinnerTeamId === team2Id;
        if (!kept || entry.actualScore1 == null || entry.actualScore2 == null) {
          const winnerSlot = pickWinner(
            seedOf.get(team1Id) ?? 12,
            seedOf.get(team2Id) ?? 12,
            random,
          );
          const [winnerScore, loserScore] = finalScore(random);
          entry.actualWinnerTeamId = winnerSlot === 0 ? team1Id : team2Id;
          entry.actualScore1 = winnerSlot === 0 ? winnerScore : loserScore;
          entry.actualScore2 = winnerSlot === 0 ? loserScore : winnerScore;
        }
        entry.status = "final";
        entry.statusDetail = "Final";
        entry.possessionTeamId = null;
        entry.downDistance = null;
        decided++;
        const next = WINNER_GOES_TO[gameId];
        if (next) game(next.gameId)[next.slot] = entry.actualWinnerTeamId;
      }
    });

    for (const entry of byId.values()) {
      await tx
        .update(cfpGames)
        .set({
          team1Id: entry.team1Id,
          team2Id: entry.team2Id,
          actualWinnerTeamId: entry.actualWinnerTeamId,
          actualScore1: entry.actualScore1,
          actualScore2: entry.actualScore2,
          status: entry.status,
          statusDetail: entry.statusDetail,
          possessionTeamId: entry.possessionTeamId,
          downDistance: entry.downDistance,
        })
        .where(eq(cfpGames.id, entry.id));
    }
    return decided;
  });
}

// Clears every result and the teams that advanced because of them, back to
// the seeded field. Picks are kept.
export function resetCfpResults(
  database: Pick<typeof db, "transaction"> = db,
) {
  return simulateCfpThrough(0, Math.random, database);
}
