import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { CFP_YEAR } from "@/lib/cfp-import";
import { emptyCfpBracket } from "@/lib/empty-brackets";
import { loadCfpBracket } from "@/lib/load-cfp";
import { refreshCfpScores } from "@/lib/cfp-live";
import { CfpAutoRefresh } from "@/components/cfp-auto-refresh";
import { CfpLiveBracketView } from "@/components/cfp-live-bracket-view";
import { NoBracketModal } from "@/components/no-bracket-modal";
import { PageHeader } from "@/components/page-header";
import {
  CfpBracketState,
  allCfpMatches,
  cfpPhase,
  cfpSeason,
} from "@/lib/cfp-bracket";

export const dynamic = "force-dynamic";

// The playoff's real games and results; nothing here can be picked. Before
// the playoff is loaded it shows an empty bracket and says so; the super
// admin can load it from there.
export default async function CfpLiveBracketPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  let bracket: CfpBracketState | null = null;
  let failed = false;
  try {
    await refreshCfpScores();
    bracket = await loadCfpBracket();
  } catch (error) {
    failed = true;
    console.error("Could not load the live playoff bracket", error);
  }

  return (
    <div className="flex min-h-screen flex-col bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto flex w-full min-w-0 flex-1 flex-col">
        <PageHeader
          title={`${cfpSeason(bracket?.year ?? CFP_YEAR)} College Football Playoff`}
          subtitle={
            bracket || failed
              ? "Every game and result in the playoff"
              : "The playoff hasn't been loaded yet"
          }
          adminMenu="cfp"
        />
        {bracket ? (
          // The bracket sits in the middle of the space under the header.
          <>
            <CfpLiveBracketView state={bracket} />
            <CfpAutoRefresh phase={cfpPhase(allCfpMatches(bracket))} />
          </>
        ) : failed ? (
          <p role="alert" className="text-sm font-semibold text-red-100">
            Could not load the playoff results. Try again in a minute.
          </p>
        ) : (
          <>
            <CfpLiveBracketView state={emptyCfpBracket(CFP_YEAR)} />
            <NoBracketModal
              title="No bracket yet"
              description="The College Football Playoff hasn't been loaded, so there are no teams or games to show."
              loadEndpoint="/api/admin/cfp-bracket"
              loadLabel="Load the playoff bracket"
              canLoad={session.user.isSuperAdmin}
            />
          </>
        )}
      </div>
    </div>
  );
}
