import { db } from "@/db";
import { cfpTeams } from "@/db/schema";
import { CFP_ROUNDS, allCfpMatches } from "./cfp-bracket";
import { ScoreboardEvent, fetchCfpScoreboard } from "./cfp-live";
import { loadCfpBracket } from "./load-cfp";
import { Match } from "./types";

// One team's side of a game from the live scoreboard, for the details page.
export type CfpGameSide = {
  // Points in each quarter, then any overtimes.
  linescores: number[];
  // The season record, like "10-3".
  record?: string;
  // The poll ranking, when ranked.
  rank?: number;
  // Timeouts left, while the game is live.
  timeouts?: number;
};

// Where a live game stands, from the scoreboard.
export type CfpGameSituation = {
  // Like "3rd Quarter", "Halftime" or "2nd Overtime".
  period?: string;
  // The game clock, like "8:02".
  clock?: string;
  // Which of the match's teams has the ball.
  offense: 0 | 1 | null;
  // Like "3rd & 7".
  downDistance?: string;
  // The ball's spot, like "UGA 35".
  ballOn?: string;
  redZone: boolean;
  // Like "8 plays, 52 yards, 3:41".
  drive?: string;
  lastPlay?: string;
};

export type CfpGameDetails = {
  match: Match;
  round: string;
  // Missing until the game's two teams are known and it's on the scoreboard,
  // or when the scoreboard couldn't be read.
  scoreboard: {
    headline?: string;
    kickoff: string;
    statusDetail?: string;
    venue?: string;
    attendance?: number;
    tv: string[];
    // In the order of the match's teams.
    sides: [CfpGameSide, CfpGameSide];
    // Only while the game is live.
    situation?: CfpGameSituation;
    recap?: string;
  } | null;
};

// A playoff game, by its game id, with the real teams and results and what
// the live scoreboard says about it; null when there's no such game.
export async function loadCfpGameDetails(
  gameId: string,
): Promise<CfpGameDetails | null> {
  const bracket = await loadCfpBracket();
  if (!bracket) return null;
  const match = allCfpMatches(bracket).find((entry) => entry.id === gameId);
  if (!match) return null;
  const round =
    CFP_ROUNDS.find((entry) =>
      entry.matches(bracket).some((candidate) => candidate.id === gameId),
    )?.name ?? "";

  let scoreboard: CfpGameDetails["scoreboard"] = null;
  // The teams that really played, which differ from the picks shown on a
  // user's bracket but not on the live one loaded here.
  const teams = match.actualTeams ?? match.teams;
  if (teams[0] && teams[1]) {
    try {
      const [events, rows] = await Promise.all([
        fetchCfpScoreboard(),
        db
          .select({ name: cfpTeams.name, teamId: cfpTeams.teamId })
          .from(cfpTeams),
      ]);
      const scoreboardId = new Map(rows.map((row) => [row.name, row.teamId]));
      const ids = [teams[0].name, teams[1].name].map((name) =>
        scoreboardId.get(name),
      );
      const event = events.find(({ competitions: [competition] }) =>
        ids.every((id) =>
          competition?.competitors.some((side) => side.team.id === id),
        ),
      );
      if (event) scoreboard = readEvent(event, ids as [string, string]);
    } catch (error) {
      console.error(`Could not read the scoreboard for ${gameId}`, error);
    }
  }
  return { match, round, scoreboard };
}

function readEvent(
  event: ScoreboardEvent,
  ids: [string, string],
): NonNullable<CfpGameDetails["scoreboard"]> {
  const competition = event.competitions[0];
  const live = competition.status.type.state === "in";
  const situation = live ? competition.situation : undefined;
  const side = (id: string): CfpGameSide => {
    const competitor = competition.competitors.find(
      (entry) => entry.team.id === id,
    );
    const timeouts =
      competitor?.homeAway === "home"
        ? situation?.homeTimeouts
        : competitor?.homeAway === "away"
          ? situation?.awayTimeouts
          : undefined;
    return {
      timeouts: timeouts != null && timeouts >= 0 ? timeouts : undefined,
      linescores: (competitor?.linescores ?? []).map((entry) => entry.value ?? 0),
      record: competitor?.records?.find((entry) => entry.type === "total")
        ?.summary,
      // The scoreboard ranks unranked teams 99.
      rank:
        competitor?.curatedRank?.current &&
        competitor.curatedRank.current <= 25
          ? competitor.curatedRank.current
          : undefined,
    };
  };
  return {
    headline: competition.notes?.[0]?.headline,
    kickoff: event.date,
    statusDetail: competition.status.type.detail,
    venue: competition.venue?.fullName,
    attendance: competition.attendance || undefined,
    tv: [
      ...new Set(
        (competition.broadcasts ?? []).flatMap((entry) => entry.names ?? []),
      ),
    ],
    sides: [side(ids[0]), side(ids[1])],
    situation: live
      ? {
          period: periodName(
            competition.status.period,
            competition.status.type.detail,
          ),
          clock: competition.status.displayClock,
          offense:
            situation?.possession === ids[0]
              ? 0
              : situation?.possession === ids[1]
                ? 1
                : null,
          downDistance: situation?.shortDownDistanceText,
          ballOn: situation?.possessionText,
          redZone: situation?.isRedZone ?? false,
          drive: situation?.lastPlay?.drive?.description,
          lastPlay: situation?.lastPlay?.text,
        }
      : undefined,
    recap: competition.headlines?.[0]?.description,
  };
}

// "1st Quarter" to "4th Quarter", then "Overtime", "2nd Overtime" and on;
// "Halftime" at the break.
function periodName(period: number | undefined, detail = "") {
  if (/halftime/i.test(detail)) return "Halftime";
  if (!period) return undefined;
  const ordinal = (n: number) =>
    `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
  if (period <= 4) return `${ordinal(period)} Quarter`;
  return period === 5 ? "Overtime" : `${ordinal(period - 4)} Overtime`;
}
