import { CfpBracketState } from "./cfp-bracket";
import { BracketState, Match } from "./types";

// Mock brackets with every slot empty, shown on a Live Bracket page before
// the tournament or playoff is loaded so the page still shows its shape.

const emptyMatch = (id: string): Match => ({
  id,
  teams: [null, null],
  winner: null,
  score: [null, null],
  status: "upcoming",
});

// The 64-team basketball bracket: four regions of 8, 4, 2 and 1 games, the
// Final Four and the title game.
export function emptyBasketballBracket(): BracketState {
  const rounds = [
    ["First Round", 8],
    ["Second Round", 4],
    ["Sweet 16", 2],
    ["Elite 8", 1],
  ] as const;
  return {
    regions: ["East", "South", "West", "Midwest"].map((region) => ({
      name: region,
      rounds: rounds.map(([name, count], roundIndex) => ({
        name,
        matches: Array.from({ length: count }, (_, index) =>
          emptyMatch(`empty-${region}-${roundIndex}-${index}`),
        ),
      })),
    })),
    firstFour: [],
    ff: [emptyMatch("empty-ff-1"), emptyMatch("empty-ff-2")],
    championship: emptyMatch("empty-championship"),
  };
}

// The 12-team playoff in the CBS layout.
export function emptyCfpBracket(year: number): CfpBracketState {
  const quarter = (index: number) => ({
    firstRound: emptyMatch(`cfp-r1-${index}`),
    quarterfinal: emptyMatch(`cfp-qf-${index}`),
  });
  return {
    year,
    quarters: [quarter(1), quarter(2), quarter(3), quarter(4)],
    semifinals: [emptyMatch("cfp-sf-1"), emptyMatch("cfp-sf-2")],
    championship: emptyMatch("cfp-championship"),
  };
}
