import "dotenv/config";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  cfpBrackets, cfpGames, cfpGroupMembers, cfpGroups, cfpPicks, groupMembers,
  groups, user,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { allCfpMatches } from "@/lib/cfp-bracket";
import { CFP_GAME_COUNT } from "@/lib/cfp-import";
import { resetCfpResults } from "@/lib/cfp-results";
import {
  createCfpBracket, deleteCfpBracket, listCfpBrackets,
} from "@/lib/cfp-groups";
import { loadCfpBracket } from "@/lib/load-cfp";
import { DELETE, PATCH, PUT } from "./route";

// Runs against the loaded playoff in a transaction that is always rolled
// back, so nothing it writes is kept.
test("playoff picks save, carry forward, clear later picks and reset in playoff groups", async (t) => {
  const rollback = new Error("Roll back playoff pick test");
  const originalTransaction = db.transaction.bind(db);
  const games = await db.select().from(cfpGames);
  assert.equal(games.length, CFP_GAME_COUNT, "Load the playoff before testing");

  await assert.rejects(
    originalTransaction(async (tx) => {
      // Start from no results, whatever the real playoff has.
      await resetCfpResults({
        transaction: (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      } as unknown as Pick<typeof db, "transaction">);
      const groupId = randomUUID();
      const basketballGroupId = randomUUID();
      await tx.insert(user).values([
        { id: "cfp-user-a", name: "User A", email: "cfp-a@example.test" },
        { id: "cfp-admin", name: "Admin", email: "cfp-admin@example.test" },
      ]);
      await tx.insert(cfpGroups).values({ id: groupId, name: `CFP ${groupId}` });
      await tx.insert(cfpGroupMembers).values({ groupId, userId: "cfp-user-a" });
      // A basketball group doesn't count for the playoff.
      await tx
        .insert(groups)
        .values({ id: basketballGroupId, name: `Hoops ${basketballGroupId}` });
      await tx
        .insert(groupMembers)
        .values({ groupId: basketballGroupId, userId: "cfp-user-a" });

      type AuthSession = NonNullable<
        Awaited<ReturnType<typeof auth.api.getSession>>
      >;
      const sessionFor = (id: string, isSuperAdmin = false): AuthSession => {
        const now = new Date();
        return {
          user: {
            id, name: id, email: `${id}@example.test`, emailVerified: false,
            createdAt: now, updatedAt: now, image: null, isSuperAdmin,
          },
          session: {
            id: `session-${id}`, userId: id, token: `token-${id}`,
            expiresAt: new Date(now.getTime() + 3600000),
            createdAt: now, updatedAt: now, ipAddress: null, userAgent: null,
          },
        };
      };
      let activeSession: AuthSession | null = sessionFor("cfp-user-a");
      t.mock.method(auth.api, "getSession", async () => activeSession);
      t.mock.method(
        db,
        "transaction",
        async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      );

      const owner = { userId: "cfp-user-a", groupId, bracketNumber: 1 };
      const pick = (
        gameId: string,
        teamName: string,
        bracket = 1,
        inGroup = groupId,
      ) =>
        PUT(
          new Request("http://localhost/api/cfp/picks", {
            method: "PUT",
            body: JSON.stringify({ groupId: inGroup, bracket, gameId, teamName }),
          }),
        );
      const winners = async () =>
        Object.fromEntries(
          allCfpMatches((await loadCfpBracket(owner, tx))!).map((match) => [
            match.id,
            match.winner?.name ?? null,
          ]),
        );
      const savedCount = async () =>
        (await tx.select().from(cfpPicks).where(eq(cfpPicks.groupId, groupId)))
          .length;

      const bracket = (await loadCfpBracket(owner, tx))!;
      const [r1Top, r1Bottom] = bracket.quarters[0].firstRound.teams;
      const bye = bracket.quarters[0].quarterfinal.teams[1]!;
      const [r1OtherTop] = bracket.quarters[1].firstRound.teams;
      const otherBye = bracket.quarters[1].quarterfinal.teams[1]!;

      // Who may pick, and what.
      activeSession = null;
      assert.equal((await pick("cfp-r1-1", r1Top!.name)).status, 401);
      activeSession = sessionFor("cfp-admin", true);
      assert.equal((await pick("cfp-r1-1", r1Top!.name)).status, 403);
      activeSession = sessionFor("cfp-user-a");
      assert.equal(
        (await pick("cfp-r1-1", r1Top!.name, 1, basketballGroupId)).status,
        404,
      );
      assert.equal((await pick("cfp-r1-1", r1Top!.name, 2)).status, 404);
      assert.equal((await pick("cfp-r1-1", otherBye.name)).status, 400);
      assert.equal((await pick("cfp-nope", r1Top!.name)).status, 404);
      // The Quarterfinal waits for its First Round winner.
      assert.equal((await pick("cfp-qf-1", bye.name)).status, 409);
      assert.equal(await savedCount(), 0);

      // Picks carry forward into later games.
      const saved = await pick("cfp-r1-1", r1Top!.name);
      assert.equal(saved.status, 200);
      const body = await saved.json();
      assert.equal(body.state.quarters[0].quarterfinal.teams[0].name, r1Top!.name);
      assert.equal((await pick("cfp-qf-1", r1Top!.name)).status, 200);
      assert.equal((await pick("cfp-r1-2", r1OtherTop!.name)).status, 200);
      assert.equal((await pick("cfp-qf-2", otherBye.name)).status, 200);
      assert.equal((await pick("cfp-sf-1", r1Top!.name)).status, 200);
      assert.equal(await savedCount(), 5);
      assert.equal((await winners())["cfp-sf-1"], r1Top!.name);

      // Changing a First Round pick drops the later picks it knocked out and
      // keeps the rest.
      assert.equal((await pick("cfp-r1-1", r1Bottom!.name)).status, 200);
      const after = await winners();
      assert.equal(after["cfp-r1-1"], r1Bottom!.name);
      assert.equal(after["cfp-qf-1"], null);
      assert.equal(after["cfp-sf-1"], null);
      assert.equal(after["cfp-qf-2"], otherBye.name);
      assert.equal(await savedCount(), 3);

      // A second named playoff bracket keeps its own picks.
      await tx
        .insert(cfpBrackets)
        .values({ groupId, userId: "cfp-user-a", number: 2, name: "Second" });
      assert.equal((await pick("cfp-r1-1", r1Top!.name, 2)).status, 200);
      assert.equal((await winners())["cfp-r1-1"], r1Bottom!.name);
      assert.equal(await savedCount(), 4);

      // Resetting clears only that bracket's picks.
      const reset = await DELETE(
        new Request(
          `http://localhost/api/cfp/picks?groupId=${groupId}&bracket=1`,
          { method: "DELETE" },
        ),
      );
      assert.equal(reset.status, 200);
      assert.equal(await savedCount(), 1);
      assert.ok(
        allCfpMatches((await reset.json()).state).every(
          (match: { winner: unknown }) => !match.winner,
        ),
      );

      // Adding and deleting brackets: a third one is added, then deleting the
      // second moves the third, with its picks, up to number 2.
      const inTx = { transaction: (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx) } as unknown as Pick<typeof db, "transaction">;
      assert.deepEqual(
        await createCfpBracket("cfp-user-a", groupId, "Third", {}, inTx),
        { number: 3, name: "Third" },
      );
      assert.equal(
        await createCfpBracket("cfp-user-a", groupId, "Fourth", {}, inTx),
        "full",
      );
      // Naming the first bracket works once.
      assert.deepEqual(
        await createCfpBracket("cfp-user-a", groupId, "Main", { first: true }, inTx),
        { number: 1, name: "Main" },
      );
      assert.equal(
        await createCfpBracket("cfp-user-a", groupId, "Again", { first: true }, inTx),
        "exists",
      );
      assert.equal((await pick("cfp-r1-2", r1OtherTop!.name, 3)).status, 200);
      assert.equal(
        await deleteCfpBracket("cfp-user-a", groupId, 2, inTx),
        "deleted",
      );
      assert.deepEqual(
        (await listCfpBrackets("cfp-user-a", groupId, tx)).map(
          (entry) => `${entry.number}:${entry.name}`,
        ),
        ["1:Main", "2:Third"],
      );
      const moved = await tx
        .select({ bracketNumber: cfpPicks.bracketNumber })
        .from(cfpPicks)
        .where(eq(cfpPicks.groupId, groupId));
      assert.deepEqual(moved.map((row) => row.bracketNumber), [2]);
      assert.equal(
        await deleteCfpBracket("cfp-user-a", basketballGroupId, 1, inTx),
        "not-member",
      );

      // The tiebreaker: the Championship final score, saved with PATCH once
      // there's a champion pick.
      const tiebreaker = (winnerScore: number, loserScore: number) =>
        PATCH(
          new Request("http://localhost/api/cfp/picks", {
            method: "PATCH",
            body: JSON.stringify({ groupId, bracket: 1, winnerScore, loserScore }),
          }),
        );
      assert.equal((await tiebreaker(31, 24)).status, 409);
      // Pick the top team in every game through the Championship.
      for (const { id } of allCfpMatches((await loadCfpBracket(owner, tx))!)) {
        const match = allCfpMatches((await loadCfpBracket(owner, tx))!).find(
          (entry) => entry.id === id,
        )!;
        assert.equal((await pick(id, match.teams[0]!.name)).status, 200);
      }
      assert.equal((await loadCfpBracket(owner, tx))!.tiebreaker, undefined);
      assert.equal((await tiebreaker(24, 24)).status, 400);
      assert.equal((await tiebreaker(20, 27)).status, 400);
      const savedTiebreaker = await tiebreaker(31, 24);
      assert.equal(savedTiebreaker.status, 200);
      assert.deepEqual((await savedTiebreaker.json()).state.tiebreaker, {
        winnerScore: 31,
        loserScore: 24,
      });
      // Changing the champion keeps the guess; resetting the bracket clears it.
      const championship = (await loadCfpBracket(owner, tx))!.championship;
      assert.equal(
        (await pick("cfp-championship", championship.teams[1]!.name)).status,
        200,
      );
      assert.deepEqual((await loadCfpBracket(owner, tx))!.tiebreaker, {
        winnerScore: 31,
        loserScore: 24,
      });
      await DELETE(
        new Request(
          `http://localhost/api/cfp/picks?groupId=${groupId}&bracket=1`,
          { method: "DELETE" },
        ),
      );
      assert.equal((await loadCfpBracket(owner, tx))!.tiebreaker, undefined);

      throw rollback;
    }),
    rollback,
  );
});
