import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { cfpGames, cfpPicks, cfpTeams, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { parseBracketNumber } from "@/lib/brackets";
import { allCfpMatches } from "@/lib/cfp-bracket";
import { findCfpUserGroup, hasCfpBracket } from "@/lib/cfp-groups";
import { hasCfpPlayoffStarted } from "@/lib/cfp-live";
import { UUID_PATTERN } from "@/lib/groups";
import { CfpBracketOwner, loadCfpBracket } from "@/lib/load-cfp";

// Saves and resets a member's College Football Playoff picks in a playoff
// group, like /api/games/winner does for the basketball tournament. Both
// answer with the bracket as saved.

const notAMember = {
  status: 404,
  body: { error: "You are not a member of that playoff group" },
} as const;

const noSuchBracket = {
  status: 404,
  body: { error: "You don't have that bracket in this playoff group" },
} as const;

const notLoaded = {
  status: 404,
  body: { error: "The playoff bracket has not been loaded" },
} as const;

// Brackets lock, picks and tiebreaker alike, once the first game kicks off.
const playoffLocked = {
  status: 409,
  body: { error: "Picks are locked now that the playoff has started" },
} as const;

// The super admin runs the playoff and makes no picks.
const adminCannotPick = () =>
  Response.json(
    { error: "The super admin doesn't make picks" },
    { status: 403 },
  );

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Locks the user's row so their bracket edits run one at a time, then checks
// the playoff group and bracket are theirs. Returns an error response, or
// null to go ahead.
async function checkOwner(tx: Transaction, owner: CfpBracketOwner) {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, owner.userId))
    .for("update");
  if (!(await findCfpUserGroup(owner.userId, owner.groupId, tx)))
    return notAMember;
  if (
    !(await hasCfpBracket(owner.userId, owner.groupId, owner.bracketNumber, tx))
  )
    return noSuchBracket;
  return null;
}

const ownPicks = (owner: CfpBracketOwner) =>
  and(
    eq(cfpPicks.userId, owner.userId),
    eq(cfpPicks.groupId, owner.groupId),
    eq(cfpPicks.bracketNumber, owner.bracketNumber),
  );

export async function DELETE(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json({ error: "Sign in to reset picks" }, { status: 401 });
    if (session.user.isSuperAdmin) return adminCannotPick();

    const params = new URL(request.url).searchParams;
    const groupId = params.get("groupId") ?? "";
    if (!UUID_PATTERN.test(groupId))
      return Response.json({ error: "groupId is required" }, { status: 400 });
    const bracketNumber = parseBracketNumber(params.get("bracket"));
    if (!bracketNumber)
      return Response.json({ error: "Invalid bracket" }, { status: 400 });
    const owner = { userId: session.user.id, groupId, bracketNumber };

    const result = await db.transaction(async (tx) => {
      const refused = await checkOwner(tx, owner);
      if (refused) return refused;
      if (await hasCfpPlayoffStarted(tx))
        return {
          status: 409,
          body: { error: "Picks can't be reset once the playoff has started" },
        };
      await tx.delete(cfpPicks).where(ownPicks(owner));
      const state = await loadCfpBracket(owner, tx);
      return state ? { status: 200, body: { state } } : notLoaded;
    });
    return Response.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Could not reset playoff picks", error);
    return Response.json({ error: "Could not reset picks" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json({ error: "Sign in to save picks" }, { status: 401 });
    if (session.user.isSuperAdmin) return adminCannotPick();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    if (
      !body ||
      typeof body !== "object" ||
      !("groupId" in body) ||
      typeof body.groupId !== "string" ||
      !UUID_PATTERN.test(body.groupId) ||
      !("gameId" in body) ||
      typeof body.gameId !== "string" ||
      !("teamName" in body) ||
      typeof body.teamName !== "string"
    ) {
      return Response.json(
        { error: "groupId, gameId and teamName are required" },
        { status: 400 },
      );
    }
    const { groupId, gameId, teamName } = body;
    const bracketNumber = parseBracketNumber(
      "bracket" in body ? body.bracket : undefined,
    );
    if (!bracketNumber)
      return Response.json({ error: "Invalid bracket" }, { status: 400 });
    const owner = { userId: session.user.id, groupId, bracketNumber };

    const result = await db.transaction(async (tx) => {
      const refused = await checkOwner(tx, owner);
      if (refused) return refused;
      if (await hasCfpPlayoffStarted(tx)) return playoffLocked;
      const bracket = await loadCfpBracket(owner, tx);
      if (!bracket) return notLoaded;
      const match = allCfpMatches(bracket).find((entry) => entry.id === gameId);
      if (!match) return { status: 404, body: { error: "Game not found" } };
      if (match.actualWinner)
        return { status: 409, body: { error: "This game is already over" } };
      if (match.status !== "upcoming")
        return { status: 409, body: { error: "This game has already started" } };
      if (match.teams.some((team) => team === null))
        return {
          status: 409,
          body: { error: "Both feeder games need winners before this pick" },
        };
      if (!match.teams.some((team) => team?.name === teamName))
        return { status: 400, body: { error: "Team is not part of this game" } };

      const [game] = await tx
        .select({ id: cfpGames.id })
        .from(cfpGames)
        .where(eq(cfpGames.gameId, gameId));
      const [team] = await tx
        .select({ id: cfpTeams.id })
        .from(cfpTeams)
        .where(eq(cfpTeams.name, teamName));
      if (!game || !team)
        return { status: 400, body: { error: "Team not found" } };

      await tx
        .insert(cfpPicks)
        .values({ ...owner, gameId: game.id, winnerTeamId: team.id })
        .onConflictDoUpdate({
          target: [
            cfpPicks.userId,
            cfpPicks.groupId,
            cfpPicks.bracketNumber,
            cfpPicks.gameId,
          ],
          set: { winnerTeamId: team.id },
        });

      // A changed pick can knock its old team out of later games; drop the
      // picks that no longer fit, keeping those for games already played.
      const updated = (await loadCfpBracket(owner, tx))!;
      const winners = new Map(
        allCfpMatches(updated).map((entry) => [entry.id, entry.winner?.name]),
      );
      const saved = await tx
        .select({
          id: cfpPicks.gameId,
          gameId: cfpGames.gameId,
          teamName: cfpTeams.name,
        })
        .from(cfpPicks)
        .innerJoin(cfpGames, eq(cfpPicks.gameId, cfpGames.id))
        .innerJoin(cfpTeams, eq(cfpPicks.winnerTeamId, cfpTeams.id))
        .where(ownPicks(owner));
      const invalidIds = saved
        .filter((pick) => winners.get(pick.gameId) !== pick.teamName)
        .map((pick) => pick.id);
      if (invalidIds.length)
        await tx
          .delete(cfpPicks)
          .where(and(ownPicks(owner), inArray(cfpPicks.gameId, invalidIds)));
      return { status: 200, body: { saved: true, state: updated } };
    });
    return Response.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Could not save playoff pick", error);
    return Response.json({ error: "Could not save pick" }, { status: 500 });
  }
}

// The highest score accepted for a tiebreaker guess.
const MAX_TIEBREAKER_SCORE = 150;

// Saves the bracket's tiebreaker: the predicted Championship final score,
// for the team picked to win and for the other team. Body: { groupId,
// bracket?, winnerScore, loserScore }. Needs a Championship pick, and the
// winner's score must be higher; football games don't end tied.
export async function PATCH(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json(
        { error: "Sign in to save the tiebreaker" },
        { status: 401 },
      );
    if (session.user.isSuperAdmin) return adminCannotPick();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    const isScore = (value: unknown): value is number =>
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= MAX_TIEBREAKER_SCORE;
    if (
      !body ||
      typeof body !== "object" ||
      !("groupId" in body) ||
      typeof body.groupId !== "string" ||
      !UUID_PATTERN.test(body.groupId) ||
      !("winnerScore" in body) ||
      !isScore(body.winnerScore) ||
      !("loserScore" in body) ||
      !isScore(body.loserScore)
    ) {
      return Response.json(
        {
          error: `groupId and both scores (whole numbers from 0 to ${MAX_TIEBREAKER_SCORE}) are required`,
        },
        { status: 400 },
      );
    }
    const { groupId, winnerScore, loserScore } = body;
    if (winnerScore <= loserScore)
      return Response.json(
        { error: "Your champion's score must be higher than the other team's" },
        { status: 400 },
      );
    const bracketNumber = parseBracketNumber(
      "bracket" in body ? body.bracket : undefined,
    );
    if (!bracketNumber)
      return Response.json({ error: "Invalid bracket" }, { status: 400 });
    const owner = { userId: session.user.id, groupId, bracketNumber };

    const result = await db.transaction(async (tx) => {
      const refused = await checkOwner(tx, owner);
      if (refused) return refused;
      if (await hasCfpPlayoffStarted(tx)) return playoffLocked;
      const [championship] = await tx
        .select({ id: cfpGames.id, status: cfpGames.status })
        .from(cfpGames)
        .where(eq(cfpGames.gameId, "cfp-championship"));
      if (!championship) return notLoaded;
      // No guessing the score once it's on the scoreboard.
      if (championship.status !== "upcoming")
        return {
          status: 409,
          body: { error: "The Championship has already started" },
        };
      const updated = await tx
        .update(cfpPicks)
        .set({ finalScoreWinner: winnerScore, finalScoreLoser: loserScore })
        .where(and(ownPicks(owner), eq(cfpPicks.gameId, championship.id)))
        .returning({ gameId: cfpPicks.gameId });
      if (!updated.length)
        return {
          status: 409,
          body: { error: "Pick a champion before guessing the final score" },
        };
      const state = await loadCfpBracket(owner, tx);
      return { status: 200, body: { saved: true, state } };
    });
    return Response.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Could not save the playoff tiebreaker", error);
    return Response.json(
      { error: "Could not save the tiebreaker" },
      { status: 500 },
    );
  }
}
