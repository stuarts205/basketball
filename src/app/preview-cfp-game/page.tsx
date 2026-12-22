// TEMPORARY mock preview of the game details page: BYU vs Georgia live.
// Delete this folder after review.
import { CfpGameDetailsView } from "@/components/cfp-game-details";
import { PageHeader } from "@/components/page-header";
import { CfpGameDetails } from "@/lib/cfp-game";
import { Team } from "@/lib/types";

export const dynamic = "force-dynamic";

const team = (seed: number, name: string, id: number): Team => ({
  seed,
  name,
  logo: `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`,
});

export default function GamePreviewPage() {
  const byu = team(8, "BYU", 252);
  const georgia = team(1, "Georgia", 61);
  const details: CfpGameDetails = {
    round: "Quarterfinals",
    match: {
      id: "cfp-qf-2",
      teams: [byu, georgia],
      winner: null,
      actualWinner: null,
      score: [14, 17],
      status: "live",
      detail: "Q3 8:02",
      spread: "UGA -9.5",
      possession: "BYU",
      downDistance: "3rd & 7 at UGA 35",
    },
    scoreboard: {
      headline: "College Football Playoff Quarterfinal at the Rose Bowl",
      kickoff: "2027-01-01T21:00Z",
      statusDetail: "8:02 - 3rd Quarter",
      venue: "Rose Bowl (Pasadena, CA)",
      attendance: 89_702,
      tv: ["ABC"],
      sides: [
        { linescores: [7, 7, 0], record: "12-2", rank: 8, timeouts: 2 },
        { linescores: [3, 7, 7], record: "12-1", rank: 1, timeouts: 3 },
      ],
      situation: {
        period: "3rd Quarter",
        clock: "8:02",
        offense: 0,
        downDistance: "3rd & 7",
        ballOn: "UGA 35",
        redZone: false,
        drive: "6 plays, 40 yards, 3:12",
        lastPlay:
          "Jake Retzlaff pass complete to Chase Roberts for 12 yds to the UGA 35.",
      },
      plays: [
        {
          text: "Jake Retzlaff pass complete to Chase Roberts for 12 yds to the UGA 35.",
          period: "Q3",
          clock: "8:45",
          teamIndex: 0,
          downDistance: "2nd & 4 at UGA 47",
          type: "Pass Reception",
          scoring: false,
        },
        {
          text: "LJ Martin run for 6 yds to the BYU 47.",
          period: "Q3",
          clock: "9:21",
          teamIndex: 0,
          downDistance: "1st & 10 at BYU 41",
          type: "Rush",
          scoring: false,
        },
        {
          text: "Jake Retzlaff pass complete to Parker Kingston for 16 yds to the BYU 41.",
          period: "Q3",
          clock: "10:02",
          teamIndex: 0,
          downDistance: "2nd & 9 at BYU 25",
          type: "Pass Reception",
          scoring: false,
        },
        {
          text: "Peyton Woodring 38 yd field goal GOOD.",
          period: "Q3",
          clock: "11:14",
          teamIndex: 1,
          downDistance: "4th & 3 at BYU 21",
          type: "Field Goal Good",
          scoring: true,
        },
        {
          text: "Gunner Stockton pass incomplete to Colbie Young, broken up by Jakob Robinson.",
          period: "Q3",
          clock: "11:20",
          teamIndex: 1,
          downDistance: "3rd & 3 at BYU 21",
          type: "Pass Incompletion",
          scoring: false,
        },
      ],
    },
  };
  return (
    <div className="flex min-h-screen flex-col bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col">
        <PageHeader
          title="BYU vs Georgia"
          subtitle={details.scoreboard!.headline}
          adminMenu="cfp"
        />
        <CfpGameDetailsView details={details} />
      </div>
    </div>
  );
}
