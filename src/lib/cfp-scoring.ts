import { CFP_ROUNDS, CfpBracketState } from "./cfp-bracket";
import { BracketScore } from "./scoring";

// Points per correct pick, doubling each round like basketball: 1 in the
// First Round, 2 in the Quarterfinals, 4 in the Semifinals and 8 for the
// Championship, in CFP_ROUNDS order. A round scores its correct picks times
// its points; a perfect bracket scores 4 + 8 + 8 + 8 = 28.
export const CFP_ROUND_POINTS = [1, 2, 4, 8] as const;

// Scores the user's playoff picks against each game's actual winner, in the
// same shape as the basketball scoreBracket. Only the user's own picks count
// (state.picks when the bracket was loaded for them), never a played game's
// winner shown in a game they didn't pick.
export function scoreCfpBracket(state: CfpBracketState): BracketScore {
  const pickFor = (gameId: string, shown: string | undefined) =>
    state.picks ? state.picks[gameId] : shown;
  const rounds = CFP_ROUNDS.map(({ name, matches: roundMatches }, index) => {
    const points = CFP_ROUND_POINTS[index];
    const matches = roundMatches(state);
    const correct = matches.filter((match) => {
      const pick = pickFor(match.id, match.winner?.name);
      return pick != null && pick === match.actualWinner?.name;
    }).length;
    const played = matches.filter((match) => match.actualWinner != null).length;
    return {
      name,
      correct,
      games: matches.length,
      points: correct * points,
      maxPoints: matches.length * points,
      playedPoints: played * points,
    };
  });
  return {
    rounds,
    points: rounds.reduce((sum, round) => sum + round.points, 0),
    maxPoints: rounds.reduce((sum, round) => sum + round.maxPoints, 0),
    playedPoints: rounds.reduce((sum, round) => sum + round.playedPoints, 0),
  };
}
