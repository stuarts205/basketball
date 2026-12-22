import Link from "next/link";
import { ChevronLeftIcon } from "@/lib/icons";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { CfpAutoRefresh } from "@/components/cfp-auto-refresh";
import { CfpBracket } from "@/components/cfp-bracket";
import { PageHeader } from "@/components/page-header";
import { auth } from "@/lib/auth";
import { allCfpMatches, cfpPhase, cfpSeason } from "@/lib/cfp-bracket";
import { ACTIVE_CFP_GROUP_COOKIE } from "@/lib/cfp-groups";
import { refreshCfpScores } from "@/lib/cfp-live";
import {
  loadCfpLeaderboard,
  resolveCfpLeaderboardGroup,
} from "@/lib/cfp-leaderboard";
import { leaderboardQuery } from "@/lib/leaderboard";
import { loadCfpBracket } from "@/lib/load-cfp";

export const dynamic = "force-dynamic";

// A playoff bracket opened from the CFP leaderboard, read-only, with its
// score. Only brackets in the viewer's active playoff group can be opened,
// or for the super admin, the group chosen on the leaderboard.
export default async function CfpLeaderboardBracketPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string; bracket: string }>;
  searchParams: Promise<{ page?: string; group?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const [cookieStore, { userId, bracket }, query] = await Promise.all([
    cookies(),
    params,
    searchParams,
  ]);
  const isSuperAdmin = session.user.isSuperAdmin;
  const { group: activeGroup } = await resolveCfpLeaderboardGroup({
    userId: session.user.id,
    isSuperAdmin,
    activeGroupId: cookieStore.get(ACTIVE_CFP_GROUP_COOKIE)?.value,
    requestedGroupId: query.group,
  });
  if (!activeGroup) redirect("/cfp/leaderboard");

  await refreshCfpScores();
  const entry = (await loadCfpLeaderboard(activeGroup.id)).find(
    (candidate) =>
      candidate.userId === userId &&
      String(candidate.bracketNumber) === bracket,
  );
  if (!entry) notFound();

  const state = await loadCfpBracket({
    userId: entry.userId,
    groupId: activeGroup.id,
    bracketNumber: entry.bracketNumber,
  });
  if (!state) redirect("/cfp/leaderboard");
  // Returns to the standings page the bracket was opened from.
  const backHref = `/cfp/leaderboard${leaderboardQuery(
    Math.floor(Number(query.page)) || 1,
    isSuperAdmin ? activeGroup.id : undefined,
  )}`;

  return (
    <div className="flex min-h-screen flex-col bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto flex w-full min-w-0 flex-1 flex-col">
        <Link
          href={backHref}
          className="mb-4 inline-flex items-center gap-1 self-start rounded-md bg-transparent px-2 py-1.5 text-sm font-semibold text-white hover:bg-white/10"
        >
          <ChevronLeftIcon />
          Back to leaderboard
        </Link>
        <PageHeader
          title={`${entry.userName}'s ${cfpSeason(state.year)} Playoff Bracket`}
          subtitle={`${entry.bracketName} in ${activeGroup.name}`}
          adminMenu="cfp"
        />
        <div className="flex min-w-0 flex-1 flex-col lg:justify-center">
          <CfpBracket
            initialState={state}
            groupId={activeGroup.id}
            bracketNumber={entry.bracketNumber}
            readOnly
            scoreLabel="Score"
          />
          <CfpAutoRefresh phase={cfpPhase(allCfpMatches(state))} />
        </div>
      </div>
    </div>
  );
}
