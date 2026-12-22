import assert from "node:assert/strict";
import { test } from "node:test";
import { cfpGames } from "@/db/schema";
import { ScoreboardEvent, applyCfpScoreboard } from "./cfp-live";
import { ROUND_GAME_IDS } from "./cfp-results";

type Game = typeof cfpGames.$inferSelect;

// Seeds 1 to 12 as database ids "t1".."t12", with scoreboard ids "e1"..
// "e12". First Round games are 5v12, 8v9, 6v11 and 7v10; seeds 4, 1, 3 and 2
// wait in the Quarterfinals, as the import lays them out.
const firstRound = [[5, 12], [8, 9], [6, 11], [7, 10]];
const byes = [4, 1, 3, 2];
const scoreboardIdOf = new Map(
  Array.from({ length: 12 }, (_, index) => [`t${index + 1}`, `e${index + 1}`]),
);

function seededGames(): Game[] {
  return ROUND_GAME_IDS.flat().map((gameId, index) => {
    const quarter = Number(gameId.slice(-1)) - 1;
    const [team1Id, team2Id] = gameId.startsWith("cfp-r1-")
      ? firstRound[quarter].map((seed) => `t${seed}`)
      : gameId.startsWith("cfp-qf-")
        ? [`t${byes[quarter]}`, null]
        : [null, null];
    return {
      id: `g${index}`,
      gameId,
      year: 2027,
      round: "",
      team1Id,
      team2Id,
      actualWinnerTeamId: null,
      actualScore1: null,
      actualScore2: null,
      status: "upcoming",
      statusDetail: null,
      spread: null,
      possessionTeamId: null,
      downDistance: null,
      kickoff: null,
    };
  });
}

// A scoreboard event; teams are listed home first, the reverse of the
// bracket's order, to check scores follow the teams.
function event(
  [away, home]: [number, number],
  state: "pre" | "in" | "post",
  shortDetail: string,
  [awayScore, homeScore]: [number, number] = [0, 0],
  headline = "College Football Playoff First Round Game",
): ScoreboardEvent {
  return {
    date: "2026-12-19T17:00Z",
    competitions: [
      {
        notes: [{ headline }],
        status: { type: { state, completed: state === "post", shortDetail } },
        competitors: [
          {
            team: { id: `e${home}` },
            score: String(homeScore),
            winner: state === "post" && homeScore > awayScore,
          },
          {
            team: { id: `e${away}` },
            score: String(awayScore),
            winner: state === "post" && awayScore > homeScore,
          },
        ],
      },
    ],
  };
}

const gameById = (games: Game[]) =>
  new Map(games.map((game) => [game.gameId, game]));

test("a final game scores its winner and moves them on; a live game only shows its score", () => {
  const games = gameById(
    applyCfpScoreboard(seededGames(), scoreboardIdOf, [
      event([12, 5], "post", "Final/OT", [31, 28]),
      event([9, 8], "in", "Q3 4:12", [14, 10]),
      event([11, 6], "pre", "12/19 - 3:30 PM EST"),
      // A bowl between playoff teams isn't a playoff game.
      event([10, 7], "post", "Final", [3, 0], "Some Other Bowl"),
    ]),
  );

  const upset = games.get("cfp-r1-1")!;
  assert.equal(upset.status, "final");
  assert.equal(upset.statusDetail, "Final/OT");
  assert.equal(upset.actualWinnerTeamId, "t12");
  assert.deepEqual([upset.actualScore1, upset.actualScore2], [28, 31]);
  assert.equal(games.get("cfp-qf-1")!.team2Id, "t12");

  const live = games.get("cfp-r1-2")!;
  assert.equal(live.status, "live");
  assert.equal(live.statusDetail, "Q3 4:12");
  assert.equal(live.actualWinnerTeamId, null);
  assert.deepEqual([live.actualScore1, live.actualScore2], [10, 14]);
  assert.equal(games.get("cfp-qf-2")!.team2Id, null);

  const later = games.get("cfp-r1-3")!;
  assert.equal(later.status, "upcoming");
  assert.equal(later.statusDetail, "12/19 - 3:30 PM EST");
  assert.deepEqual([later.actualScore1, later.actualScore2], [null, null]);

  const notOnScoreboard = games.get("cfp-r1-4")!;
  assert.equal(notOnScoreboard.status, "upcoming");
  assert.equal(notOnScoreboard.statusDetail, null);
});

test("winners carry through every round in one sync, and simulated results are replaced", () => {
  const simulated = seededGames().map((game) =>
    game.gameId === "cfp-r1-4"
      ? { ...game, actualWinnerTeamId: "t10", actualScore1: 1, actualScore2: 2, status: "final" }
      : game,
  );
  const games = gameById(
    applyCfpScoreboard(simulated, scoreboardIdOf, [
      event([12, 5], "post", "Final", [7, 21]),
      event([5, 4], "post", "Final", [24, 17], "College Football Playoff Quarterfinal"),
      event([10, 7], "pre", "12/20 - 7:30 PM EST"),
    ]),
  );
  assert.equal(games.get("cfp-qf-1")!.team2Id, "t5");
  assert.equal(games.get("cfp-qf-1")!.actualWinnerTeamId, "t5");
  assert.equal(games.get("cfp-sf-1")!.team1Id, "t5");
  // The simulated First Round result is gone, and its team with it.
  assert.equal(games.get("cfp-r1-4")!.actualWinnerTeamId, null);
  assert.equal(games.get("cfp-r1-4")!.status, "upcoming");
  assert.equal(games.get("cfp-qf-4")!.team2Id, null);
});

test("a game shows the scoreboard's spread, and keeps it once the line comes off", () => {
  const withLine = (scoreboardEvent: ScoreboardEvent, details: string) => {
    scoreboardEvent.competitions[0].odds = [{ details }];
    return scoreboardEvent;
  };
  const before = applyCfpScoreboard(seededGames(), scoreboardIdOf, [
    withLine(event([12, 5], "pre", "12/19 - 12:00 PM EST"), "T5 -7.5"),
  ]);
  assert.equal(gameById(before).get("cfp-r1-1")!.spread, "T5 -7.5");
  assert.equal(gameById(before).get("cfp-r1-2")!.spread, null);

  const live = gameById(
    applyCfpScoreboard(before, scoreboardIdOf, [
      event([12, 5], "in", "Q1 9:30", [0, 7]),
    ]),
  );
  assert.equal(live.get("cfp-r1-1")!.spread, "T5 -7.5");
});

test("a live game shows which team has the ball, and clears it once over", () => {
  const withBall = (scoreboardEvent: ScoreboardEvent, possession: string) => {
    scoreboardEvent.competitions[0].situation = { possession };
    return scoreboardEvent;
  };
  const live = gameById(
    applyCfpScoreboard(seededGames(), scoreboardIdOf, [
      withBall(event([12, 5], "in", "Q2 3:10", [7, 3]), "e12"),
    ]),
  );
  assert.equal(live.get("cfp-r1-1")!.possessionTeamId, "t12");
  assert.equal(live.get("cfp-r1-2")!.possessionTeamId, null);

  const over = gameById(
    applyCfpScoreboard([...live.values()], scoreboardIdOf, [
      withBall(event([12, 5], "post", "Final", [17, 24]), "e5"),
    ]),
  );
  assert.equal(over.get("cfp-r1-1")!.possessionTeamId, null);
});

test("a live game shows the down, distance and spot, and clears them once over", () => {
  const withSituation = (scoreboardEvent: ScoreboardEvent, text: string) => {
    scoreboardEvent.competitions[0].situation = { downDistanceText: text };
    return scoreboardEvent;
  };
  const live = gameById(
    applyCfpScoreboard(seededGames(), scoreboardIdOf, [
      withSituation(event([12, 5], "in", "Q3 8:02", [10, 14]), "3rd & 7 at E5 35"),
    ]),
  );
  assert.equal(live.get("cfp-r1-1")!.downDistance, "3rd & 7 at E5 35");

  const over = gameById(
    applyCfpScoreboard([...live.values()], scoreboardIdOf, [
      withSituation(event([12, 5], "post", "Final", [17, 24]), "1st & 10 at E5 25"),
    ]),
  );
  assert.equal(over.get("cfp-r1-1")!.downDistance, null);
});

test("a game keeps the scoreboard's kickoff time, unless it's still TBD", () => {
  const at = (scoreboardEvent: ScoreboardEvent, date: string, timeValid = true) => {
    Object.assign(scoreboardEvent.competitions[0], { date, timeValid });
    return scoreboardEvent;
  };
  const set = gameById(
    applyCfpScoreboard(seededGames(), scoreboardIdOf, [
      at(event([12, 5], "pre", "12/19 - 12:00 PM EST"), "2026-12-19T17:00Z"),
      at(event([9, 8], "pre", "TBD"), "2026-12-20T05:00Z", false),
    ]),
  );
  assert.equal(set.get("cfp-r1-1")!.kickoff, "2026-12-19T17:00Z");
  assert.equal(set.get("cfp-r1-2")!.kickoff, null);
  assert.equal(set.get("cfp-qf-1")!.kickoff, null);
});
