// TEMPORARY mock data for the previews; delete this folder after review.
import seeds from "../../../data/cfp-2027.json";
import { buildCfpBracket } from "@/lib/load-cfp";
import { ROUND_GAME_IDS } from "@/lib/cfp-results";

const firstRound = [[5, 12], [8, 9], [6, 11], [7, 10]];
const byes = [4, 1, 3, 2];

export function mockBracket() {
  const teams = seeds.seeds.map((team) => ({
    ...team,
    id: `t${team.seed}`,
  }));
  const games = ROUND_GAME_IDS.flat().map((gameId, index) => {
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
      round: gameId.startsWith("cfp-qf-") ? "Quarterfinal" : "",
      team1Id,
      team2Id,
      actualWinnerTeamId: null as string | null,
      actualScore1: null as number | null,
      actualScore2: null as number | null,
      status: "upcoming",
      statusDetail: "12/19 - 12:00 PM EST" as string | null,
      spread: null as string | null,
      possessionTeamId: null as string | null,
      downDistance: null as string | null,
    };
  });
  const game = (id: string) => games.find((entry) => entry.gameId === id)!;
  // BYU (8) beat the 9 seed in the First Round...
  Object.assign(game("cfp-r1-2"), {
    actualWinnerTeamId: "t8",
    actualScore1: 31,
    actualScore2: 24,
    status: "final",
    statusDetail: "Final",
  });
  // ...and is live against Georgia (1), driving in the 3rd quarter.
  Object.assign(game("cfp-qf-2"), {
    team1Id: "t1",
    team2Id: "t8",
    actualScore1: 17,
    actualScore2: 14,
    status: "live",
    statusDetail: "Q3 8:02",
    spread: "UGA -9.5",
    possessionTeamId: "t8",
    downDistance: "3rd & 7 at UGA 35",
  });
  game("cfp-r1-1").spread = "TEX -3";
  const state = buildCfpBracket(games, teams);
  return state;
}
