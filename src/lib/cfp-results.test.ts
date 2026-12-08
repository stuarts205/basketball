import "dotenv/config";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { cfpGames, cfpGroupMembers, cfpGroups, cfpPicks, cfpTeams, user } from "@/db/schema";
import { CFP_ROUNDS, allCfpMatches } from "./cfp-bracket";
import { CFP_GAME_COUNT } from "./cfp-import";
import { loadCfpLeaderboard } from "./cfp-leaderboard";
import { resetCfpResults, simulateCfpThrough } from "./cfp-results";
import { CFP_ROUND_POINTS, scoreCfpBracket } from "./cfp-scoring";
import { loadCfpBracket } from "./load-cfp";

// Runs against the loaded playoff in a transaction that is always rolled
// back, so the real results and picks are untouched.
test("simulating the playoff round by round scores picks 1, 2, 4 and 8 points by round", async () => {
  const rollback = new Error("Roll back playoff simulation test");
  assert.equal(
    (await db.select().from(cfpGames)).length,
    CFP_GAME_COUNT,
    "Load the playoff before testing",
  );

  await assert.rejects(
    db.transaction(async (tx) => {
      const inTx = {
        transaction: (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      } as unknown as Pick<typeof db, "transaction">;
      // Start from no results, whatever the real playoff has.
      await resetCfpResults(inTx);

      const groupId = randomUUID();
      await tx.insert(user).values({ id: "sim-user", name: "Sim", email: "sim@example.test" });
      await tx.insert(cfpGroups).values({ id: groupId, name: `Sim ${groupId}` });
      await tx.insert(cfpGroupMembers).values({ groupId, userId: "sim-user" });
      const owner = { userId: "sim-user", groupId, bracketNumber: 1 };

      // Pick the higher seed in every game, saved as the picks API would.
      const teams = await tx.select().from(cfpTeams);
      const games = await tx.select().from(cfpGames);
      const teamIdByName = new Map(teams.map((team) => [team.name, team.id]));
      const gameIdById = new Map(games.map((game) => [game.gameId, game.id]));
      let bracket = (await loadCfpBracket(owner, tx))!;
      const { pickCfpWinner } = await import("./cfp-bracket");
      for (const { id } of allCfpMatches(bracket)) {
        const match = allCfpMatches(bracket).find((entry) => entry.id === id)!;
        const favorite = [...match.teams].sort((a, b) => a!.seed - b!.seed)[0]!;
        bracket = pickCfpWinner(bracket, id, favorite);
        await tx.insert(cfpPicks).values({
          ...owner,
          gameId: gameIdById.get(id)!,
          winnerTeamId: teamIdByName.get(favorite.name)!,
        });
      }

      // Deterministic results so the run is repeatable.
      let seed = 7;
      const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      let previousRounds: (string | null)[] = [];
      for (let through = 1; through <= CFP_ROUNDS.length; through++) {
        await simulateCfpThrough(through, random, inTx);
        const state = (await loadCfpBracket(owner, tx))!;
        const score = scoreCfpBracket(state);

        // Every game in the played rounds has a winner who was in the game,
        // with a higher score; later rounds have none.
        CFP_ROUNDS.forEach((round, index) => {
          for (const match of round.matches(state)) {
            if (index < through) {
              assert.ok(match.actualWinner, `${match.id} should have a result`);
              const [s1, s2] = match.score;
              assert.ok(s1 != null && s2 != null && s1 !== s2, `${match.id} needs a final score`);
            } else assert.equal(match.actualWinner, null, `${match.id} should be unplayed`);
          }
        });

        // Points are the user's correct picks times their round's points:
        // 1, 2, 4 and 8.
        const expectedPoints = CFP_ROUNDS.reduce(
          (sum, round, index) =>
            sum +
            round
              .matches(state)
              .filter((match) => state.picks?.[match.id] && state.picks[match.id] === match.actualWinner?.name)
              .length * CFP_ROUND_POINTS[index],
          0,
        );
        assert.equal(score.points, expectedPoints);
        assert.equal(score.maxPoints, 28);
        assert.equal(
          score.playedPoints,
          CFP_ROUNDS.slice(0, through).reduce(
            (sum, round, index) => sum + round.matches(state).length * CFP_ROUND_POINTS[index],
            0,
          ),
        );

        // Simulating the next round keeps the earlier results.
        const winners = allCfpMatches(state).map((match) => match.actualWinner?.name ?? null);
        previousRounds.forEach((winner, index) => {
          if (winner) assert.equal(winners[index], winner, "earlier results are kept");
        });
        previousRounds = winners;
        console.log(
          `through ${CFP_ROUNDS[through - 1].name}: ${score.points}/${score.playedPoints} points played (${score.rounds.map((round) => `${round.name} ${round.correct}/${round.games}`).join(", ")})`,
        );
      }

      // The leaderboard: a second player who picked the underdog in every
      // First Round game is ranked with the first, each by their own score.
      await tx.insert(user).values({ id: "sim-rival", name: "Rival", email: "rival@example.test" });
      await tx.insert(cfpGroupMembers).values({ groupId, userId: "sim-rival" });
      const live = (await loadCfpBracket(undefined, tx))!;
      for (const quarter of live.quarters) {
        const underdog = [...quarter.firstRound.teams].sort((a, b) => b!.seed - a!.seed)[0]!;
        await tx.insert(cfpPicks).values({
          userId: "sim-rival",
          groupId,
          bracketNumber: 1,
          gameId: gameIdById.get(quarter.firstRound.id)!,
          winnerTeamId: teamIdByName.get(underdog.name)!,
        });
      }
      const standings = await loadCfpLeaderboard(groupId, tx);
      const expected = await Promise.all(
        ["sim-user", "sim-rival"].map(async (userId) => ({
          userId,
          points: scoreCfpBracket(
            (await loadCfpBracket({ userId, groupId, bracketNumber: 1 }, tx))!,
          ).points,
        })),
      );
      assert.deepEqual(
        standings.map((entry) => ({ userId: entry.userId, points: entry.points })),
        [...expected].sort((a, b) => b.points - a.points || (a.userId === "sim-rival" ? -1 : 1)),
      );
      assert.ok(standings.every((entry) => entry.maxPoints === 28 && entry.playedPoints === 28));
      console.log(
        "leaderboard:",
        standings.map((entry) => `${entry.userName} ${entry.points}`).join(", "),
      );

      // Reset clears every result and advanced team; picks stay.
      await resetCfpResults(inTx);
      const reset = (await loadCfpBracket(owner, tx))!;
      assert.ok(allCfpMatches(reset).every((match) => !match.actualWinner));
      assert.equal(scoreCfpBracket(reset).playedPoints, 0);
      assert.equal(
        (await tx.select().from(cfpPicks)).filter(
          (pick) => pick.groupId === groupId && pick.userId === "sim-user",
        ).length,
        11,
      );

      throw rollback;
    }),
    rollback,
  );
});
