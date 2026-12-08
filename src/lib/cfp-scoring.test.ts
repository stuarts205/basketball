import assert from "node:assert/strict";
import { test } from "node:test";
import { CfpBracketState } from "./cfp-bracket";
import { scoreCfpBracket } from "./cfp-scoring";
import { Match, Team } from "./types";

const team = (seed: number, name: string): Team => ({ seed, name });
const game = (
  id: string,
  teams: Match["teams"] = [null, null],
  winner: Team | null = null,
  actualWinner: Team | null = null,
): Match => ({
  id,
  teams,
  winner,
  actualWinner,
  score: [null, null],
  status: actualWinner ? "final" : "upcoming",
});

test("correct playoff picks are worth 1, 2, 4 and 8 points by round", () => {
  const texas = team(5, "Texas");
  const boise = team(12, "Boise State");
  const byu = team(8, "BYU");
  const indiana = team(9, "Indiana");
  const tennessee = team(6, "Tennessee");
  const iowa = team(11, "Iowa");
  const wake = team(4, "Wake Forest");
  const state: CfpBracketState = {
    year: 2027,
    quarters: [
      {
        // Picked and right.
        firstRound: game("cfp-r1-1", [texas, boise], texas, texas),
        // Picked Texas, Wake Forest won: wrong.
        quarterfinal: game("cfp-qf-1", [texas, wake], texas, wake),
      },
      {
        // Picked and wrong.
        firstRound: game("cfp-r1-2", [byu, indiana], byu, indiana),
        quarterfinal: game("cfp-qf-2"),
      },
      {
        // Played but never picked: shows the real winner, earns nothing.
        firstRound: game("cfp-r1-3", [tennessee, iowa], iowa, iowa),
        quarterfinal: game("cfp-qf-3"),
      },
      { firstRound: game("cfp-r1-4"), quarterfinal: game("cfp-qf-4") },
    ],
    semifinals: [game("cfp-sf-1"), game("cfp-sf-2")],
    championship: game("cfp-championship"),
    picks: { "cfp-r1-1": "Texas", "cfp-qf-1": "Texas", "cfp-r1-2": "BYU" },
  };

  const score = scoreCfpBracket(state);
  assert.equal(score.points, 1);
  assert.equal(score.maxPoints, 28);
  // Three First Round games (1 each) and one Quarterfinal (2) played.
  assert.equal(score.playedPoints, 5);
  assert.deepEqual(
    score.rounds.map((round) => [round.name, round.correct, round.games, round.points, round.maxPoints]),
    [
      ["First Round", 1, 4, 1, 4],
      ["Quarterfinals", 0, 4, 0, 8],
      ["Semifinals", 0, 2, 0, 8],
      ["Championship", 0, 1, 0, 8],
    ],
  );

  // A correct Semifinal pick earns 4 and a correct Championship pick 8.
  const later = scoreCfpBracket({
    ...state,
    semifinals: [game("cfp-sf-1", [texas, wake], wake, wake), game("cfp-sf-2")],
    championship: game("cfp-championship", [texas, wake], wake, wake),
    picks: {
      ...state.picks,
      "cfp-sf-1": "Wake Forest",
      "cfp-championship": "Wake Forest",
    },
  });
  assert.equal(later.rounds[2].points, 4);
  assert.equal(later.rounds[3].points, 8);
  assert.equal(later.points, 1 + 4 + 8);
});
