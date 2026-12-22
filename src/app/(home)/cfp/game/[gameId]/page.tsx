import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { CfpAutoRefresh } from "@/components/cfp-auto-refresh";
import { CfpGameDetailsView } from "@/components/cfp-game-details";
import { PageHeader } from "@/components/page-header";
import { auth } from "@/lib/auth";
import { loadCfpGameDetails } from "@/lib/cfp-game";
import { refreshCfpScores } from "@/lib/cfp-live";
import { cfpPhase } from "@/lib/cfp-bracket";

export const dynamic = "force-dynamic";

// One playoff game, opened from a game card on a CFP bracket: its teams,
// score and status, and from the live scoreboard the scoring by quarter and
// where and when it's played.
export default async function CfpGamePage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const { gameId } = await params;
  await refreshCfpScores();
  const details = await loadCfpGameDetails(gameId);
  if (!details) notFound();
  const { match, round, scoreboard } = details;
  const names = (match.actualTeams ?? match.teams).map(
    (team) => team?.name ?? "TBD",
  );

  return (
    <div className="flex min-h-screen flex-col bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col">
        <BackButton fallbackHref="/cfp/live-bracket" label="Back to bracket" />
        <PageHeader
          title={`${names[0]} vs ${names[1]}`}
          subtitle={bowlName(scoreboard?.headline) ?? round}
          adminMenu="cfp"
        />
        <CfpGameDetailsView details={details} />
        <CfpAutoRefresh phase={cfpPhase([match])} />
      </div>
    </div>
  );
}

// Just the bowl from the scoreboard's headline, like "Rose Bowl" from
// "College Football Playoff Quarterfinal at the Rose Bowl"; none for a
// game that isn't a bowl, like a First Round game on campus.
function bowlName(headline?: string) {
  return /\bat the (.+)$/i.exec(headline ?? "")?.[1];
}
