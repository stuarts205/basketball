import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cfpBrackets, cfpGames, cfpPicks, cfpTeams, user } from "@/db/schema";
import { listCfpGroups, listCfpUserGroups } from "@/lib/cfp-groups";
import { scoreCfpBracket } from "@/lib/cfp-scoring";
import { resolveActiveGroup } from "@/lib/groups";
import { LeaderboardEntry } from "@/lib/leaderboard";
import { buildCfpBracket } from "@/lib/load-cfp";
import { DEFAULT_BRACKET_NAME, GroupSummary } from "@/lib/types";

// The playoff leaderboard, like @/lib/leaderboard for basketball, scored one
// point per correct pick (see scoreCfpBracket).

// The playoff group whose standings a viewer sees. Players see their active
// playoff group. The super admin belongs to no group, so they choose any
// group with ?group=, starting with the first; `choices` lists them.
export async function resolveCfpLeaderboardGroup({
  userId,
  isSuperAdmin,
  activeGroupId,
  requestedGroupId,
}: {
  userId: string;
  isSuperAdmin: boolean;
  activeGroupId: string | undefined;
  requestedGroupId: string | undefined;
}): Promise<{
  group: { id: string; name: string } | null;
  choices: GroupSummary[];
}> {
  if (!isSuperAdmin) {
    const group = resolveActiveGroup(
      await listCfpUserGroups(userId),
      activeGroupId,
    );
    return { group: group ?? null, choices: [] };
  }
  const choices = await listCfpGroups();
  const group =
    choices.find((choice) => choice.id === requestedGroupId) ??
    choices.find((choice) => choice.id === activeGroupId) ??
    choices[0] ??
    null;
  return { group, choices };
}

// Every playoff bracket in the group that has a name or a pick, scored
// against the saved results, highest score first (ties by player name).
export async function loadCfpLeaderboard(
  groupId: string,
  database: Pick<typeof db, "select"> = db,
): Promise<LeaderboardEntry[]> {
  // One query at a time: inside a transaction they share one connection.
  const games = await database.select().from(cfpGames);
  if (!games.length) return [];
  const teams = await database.select().from(cfpTeams);
  const pickRows = await database
    .select({
      userId: cfpPicks.userId,
      userName: user.name,
      bracketNumber: cfpPicks.bracketNumber,
      gameId: cfpGames.gameId,
      teamName: cfpTeams.name,
    })
    .from(cfpPicks)
    .innerJoin(cfpGames, eq(cfpPicks.gameId, cfpGames.id))
    .innerJoin(cfpTeams, eq(cfpPicks.winnerTeamId, cfpTeams.id))
    .innerJoin(user, eq(cfpPicks.userId, user.id))
    .where(eq(cfpPicks.groupId, groupId));
  const bracketRows = await database
    .select({
      userId: cfpBrackets.userId,
      userName: user.name,
      number: cfpBrackets.number,
      name: cfpBrackets.name,
    })
    .from(cfpBrackets)
    .innerJoin(user, eq(cfpBrackets.userId, user.id))
    .where(eq(cfpBrackets.groupId, groupId));

  const entries = new Map<
    string,
    Omit<LeaderboardEntry, "points" | "maxPoints" | "playedPoints"> & {
      picks: { gameId: string; teamName: string }[];
    }
  >();
  const entryFor = (userId: string, userName: string, number: number) => {
    const key = `${userId}:${number}`;
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        userId,
        userName,
        bracketNumber: number,
        bracketName: DEFAULT_BRACKET_NAME,
        picks: [],
      };
      entries.set(key, entry);
    }
    return entry;
  };
  for (const row of bracketRows)
    entryFor(row.userId, row.userName, row.number).bracketName = row.name;
  for (const row of pickRows)
    entryFor(row.userId, row.userName, row.bracketNumber).picks.push(row);

  return [...entries.values()]
    .map(({ picks, ...entry }) => {
      const score = scoreCfpBracket(buildCfpBracket(games, teams, picks));
      return {
        ...entry,
        points: score.points,
        maxPoints: score.maxPoints,
        playedPoints: score.playedPoints,
      };
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        a.userName.localeCompare(b.userName) ||
        a.bracketNumber - b.bracketNumber,
    );
}
