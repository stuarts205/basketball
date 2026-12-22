// TEMPORARY mock preview of the game details page: BYU vs Georgia live.
// Delete the preview-cfp-live folder after review.
import { CfpGameDetailsView } from "@/components/cfp-game-details";
import { PageHeader } from "@/components/page-header";
import { CfpGameDetails } from "@/lib/cfp-game";
import { mockBracket } from "../mock";

export const dynamic = "force-dynamic";

export default function GamePreviewPage() {
  const match = mockBracket().quarters[1].quarterfinal;
  // The Quarterfinal draws BYU on top, so BYU's side comes first.
  const details: CfpGameDetails = {
    match,
    round: "Quarterfinals",
    scoreboard: {
      headline: "College Football Playoff Quarterfinal at the Rose Bowl",
      kickoff: "2027-01-01T21:00Z",
      statusDetail: "Q3 8:02",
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
