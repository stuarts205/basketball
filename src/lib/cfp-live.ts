import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cfpGames, cfpTeams } from "@/db/schema";
import { CfpPhase, cfpPhase, cfpPlayoffStarted } from "./cfp-bracket";
import { CFP_YEAR } from "./cfp-import";
import { ROUND_GAME_IDS, WINNER_GOES_TO } from "./cfp-results";

// Real College Football Playoff scores from the live scoreboard, saved on
// cfp_games as the games are played: each game's status, point spread,
// running score and, once it's final, its winner, who moves on to their next
// game. Picks are
// scored against those winners, so standings update as each game ends.
// Syncing replaces any simulated results.

// The whole postseason, named by the season's starting year.
const scoreboardUrl = `https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&seasontype=3&limit=300&dates=${CFP_YEAR - 1}`;
// Pages sync at most this often, a little under the live refresh interval so
// every refresh gets fresh scores; the admin can sync any time.
const SYNC_INTERVAL_MS = 10_000;

export type ScoreboardEvent = {
  // The scoreboard's game id, for the game's plays (see @/lib/cfp-game).
  id?: string;
  date: string;
  competitions: {
    // The kickoff, as an ISO time; timeValid is false while it's TBD.
    date?: string;
    timeValid?: boolean;
    notes?: { headline?: string }[];
    odds?: { details?: string }[];
    status: {
      // The quarter (5 and up for overtimes) and the game clock, like "8:02".
      period?: number;
      displayClock?: string;
      type: {
        state: string;
        completed: boolean;
        shortDetail: string;
        detail?: string;
      };
    };
    competitors: {
      team: { id: string };
      score?: string;
      winner?: boolean;
      homeAway?: "home" | "away";
      // Points scored in each quarter, then any overtimes.
      linescores?: { value?: number }[];
      records?: { type?: string; summary?: string }[];
      curatedRank?: { current?: number };
    }[];
    // Shown on the game details page (see @/lib/cfp-game).
    venue?: { fullName?: string };
    attendance?: number;
    broadcasts?: { names?: string[] }[];
    // While live: the scoreboard id of the team with the ball, and the down,
    // distance and spot, like "4th & 4 at DEL 41". The rest is shown on the
    // game details page.
    situation?: {
      possession?: string;
      downDistanceText?: string;
      shortDownDistanceText?: string;
      possessionText?: string;
      isRedZone?: boolean;
      homeTimeouts?: number;
      awayTimeouts?: number;
      lastPlay?: { text?: string; drive?: { description?: string } };
    };
    headlines?: { description?: string }[];
  }[];
};

type Game = typeof cfpGames.$inferSelect;

export async function fetchCfpScoreboard(): Promise<ScoreboardEvent[]> {
  const response = await fetch(scoreboardUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(`The scoreboard returned HTTP ${response.status}`);
  const body: { events?: ScoreboardEvent[] } = await response.json();
  return body.events ?? [];
}

// The playoff's games updated from the scoreboard's events, given each
// cfp_teams id's scoreboard team id. Games go in bracket order, so a final
// game's winner is in their next game before that game is looked up. Each
// game is found by its two teams; one whose teams aren't known yet, or that
// isn't on the scoreboard, is upcoming with no score or spread. Only a final
// game has a winner, and only a winner moves on. A game keeps its spread once
// the scoreboard stops listing the line.
export function applyCfpScoreboard(
  games: Game[],
  scoreboardIdOf: Map<string, string>,
  events: ScoreboardEvent[],
): Game[] {
  const byId = new Map(games.map((game) => [game.gameId, { ...game }]));
  const game = (gameId: string) => {
    const found = byId.get(gameId);
    if (!found) throw new Error(`The playoff is missing game ${gameId}`);
    return found;
  };
  const playoff = events.flatMap(({ competitions: [competition] }) =>
    competition &&
    /College Football Playoff/i.test(competition.notes?.[0]?.headline ?? "")
      ? [competition]
      : [],
  );

  for (const gameId of ROUND_GAME_IDS.flat()) {
    const entry = game(gameId);
    const ids = [entry.team1Id, entry.team2Id].map(
      (id) => (id && scoreboardIdOf.get(id)) ?? null,
    );
    const event = ids.every(Boolean)
      ? playoff.find(
          ({ competitors }) =>
            competitors.length === 2 &&
            ids.every((id) =>
              competitors.some((competitor) => competitor.team.id === id),
            ),
        )
      : undefined;
    const side = (index: number) =>
      event?.competitors.find((competitor) => competitor.team.id === ids[index]);
    const scoreOf = (index: number) => {
      const score = side(index)?.score;
      return score == null || score === "" || !Number.isFinite(Number(score))
        ? null
        : Number(score);
    };

    const { state, completed, shortDetail } = event?.status.type ?? {};
    entry.status = completed ? "final" : state === "in" ? "live" : "upcoming";
    entry.statusDetail = shortDetail ?? null;
    entry.spread = event ? (event.odds?.[0]?.details ?? entry.spread) : null;
    const possession =
      entry.status === "live" ? event?.situation?.possession : undefined;
    entry.possessionTeamId =
      possession && possession === ids[0]
        ? entry.team1Id
        : possession && possession === ids[1]
          ? entry.team2Id
          : null;
    entry.downDistance =
      (entry.status === "live" && event?.situation?.downDistanceText) || null;
    entry.kickoff = (event?.timeValid !== false && event?.date) || null;
    entry.actualScore1 = entry.status === "upcoming" ? null : scoreOf(0);
    entry.actualScore2 = entry.status === "upcoming" ? null : scoreOf(1);
    entry.actualWinnerTeamId = null;
    if (entry.status === "final") {
      const [score1, score2] = [entry.actualScore1, entry.actualScore2];
      const winnerIndex = side(0)?.winner
        ? 0
        : side(1)?.winner
          ? 1
          : score1 != null && score2 != null && score1 !== score2
            ? score1 > score2
              ? 0
              : 1
            : null;
      entry.actualWinnerTeamId =
        winnerIndex === null
          ? null
          : winnerIndex === 0
            ? entry.team1Id
            : entry.team2Id;
    }
    const next = WINNER_GOES_TO[gameId];
    if (next) game(next.gameId)[next.slot] = entry.actualWinnerTeamId;
  }
  return [...byId.values()];
}

const SYNCED_FIELDS = [
  "team1Id",
  "team2Id",
  "actualWinnerTeamId",
  "actualScore1",
  "actualScore2",
  "status",
  "statusDetail",
  "spread",
  "possessionTeamId",
  "downDistance",
  "kickoff",
] as const;

// Saves the scoreboard to the playoff's games, writing only games that
// changed. Returns how many games are live and final.
export async function syncCfpScores(
  events?: ScoreboardEvent[],
  database: Pick<typeof db, "transaction"> = db,
): Promise<{ live: number; final: number }> {
  const scoreboard = events ?? (await fetchCfpScoreboard());
  return database.transaction(async (tx) => {
    const games = await tx.select().from(cfpGames);
    if (!games.length) return { live: 0, final: 0 };
    const teams = await tx
      .select({ id: cfpTeams.id, teamId: cfpTeams.teamId })
      .from(cfpTeams);
    const updated = applyCfpScoreboard(
      games,
      new Map(teams.map((team) => [team.id, team.teamId])),
      scoreboard,
    );
    const before = new Map(games.map((game) => [game.id, game]));
    for (const entry of updated) {
      const saved = before.get(entry.id)!;
      if (SYNCED_FIELDS.every((field) => saved[field] === entry[field]))
        continue;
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
          spread: entry.spread,
          possessionTeamId: entry.possessionTeamId,
          downDistance: entry.downDistance,
          kickoff: entry.kickoff,
        })
        .where(eq(cfpGames.id, entry.id));
    }
    return {
      live: updated.filter((game) => game.status === "live").length,
      final: updated.filter((game) => game.status === "final").length,
    };
  });
}

// Where the playoff stands, for pages without the bracket at hand.
export async function loadCfpPhase(): Promise<CfpPhase> {
  return cfpPhase(await db.select({ status: cfpGames.status }).from(cfpGames));
}

export async function hasCfpPlayoffStarted(
  database: Pick<typeof db, "select"> = db,
): Promise<boolean> {
  return cfpPlayoffStarted(
    await database.select({ status: cfpGames.status }).from(cfpGames),
  );
}

let lastSync = 0;
let pending: Promise<void> | null = null;

// Brings the playoff up to date from the scoreboard, at most once every 10
// seconds, for the CFP pages to call before reading it. A page arriving
// while a sync runs waits for it. A failed sync is logged and the pages show
// what was saved; once every game is final there's nothing left to sync.
export function refreshCfpScores(): Promise<void> {
  if (pending) return pending;
  if (Date.now() - lastSync < SYNC_INTERVAL_MS) return Promise.resolve();
  lastSync = Date.now();
  pending = (async () => {
    try {
      const games = await db
        .select({ status: cfpGames.status })
        .from(cfpGames);
      if (games.some((game) => game.status !== "final")) await syncCfpScores();
    } catch (error) {
      console.error("Could not sync the playoff's live scores", error);
    } finally {
      pending = null;
    }
  })();
  return pending;
}
