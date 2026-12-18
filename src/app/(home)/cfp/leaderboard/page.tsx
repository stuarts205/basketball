import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { CfpAutoRefresh } from "@/components/cfp-auto-refresh";
import { LeaderboardStandings } from "@/components/leaderboard-standings";
import { PageHeader } from "@/components/page-header";
import { auth } from "@/lib/auth";
import {
  loadCfpLeaderboard,
  resolveCfpLeaderboardGroup,
} from "@/lib/cfp-leaderboard";
import { ACTIVE_CFP_GROUP_COOKIE } from "@/lib/cfp-groups";
import { loadCfpPhase, refreshCfpScores } from "@/lib/cfp-live";

export const dynamic = "force-dynamic";

// Standings for a playoff group, scored one point per correct pick. Players
// see their active playoff group; the super admin chooses any.
export default async function CfpLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; group?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const [cookieStore, query] = await Promise.all([cookies(), searchParams]);
  const isSuperAdmin = session.user.isSuperAdmin;
  const { group: activeGroup, choices } = await resolveCfpLeaderboardGroup({
    userId: session.user.id,
    isSuperAdmin,
    activeGroupId: cookieStore.get(ACTIVE_CFP_GROUP_COOKIE)?.value,
    requestedGroupId: query.group,
  });
  await refreshCfpScores();
  const [entries, phase] = await Promise.all([
    activeGroup ? loadCfpLeaderboard(activeGroup.id) : [],
    loadCfpPhase(),
  ]);

  return (
    <div className="min-h-screen bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto w-full min-w-0">
        <PageHeader
          title="CFP Leaderboard"
          subtitle={
            activeGroup
              ? `Playoff standings for ${activeGroup.name}`
              : isSuperAdmin
                ? "No playoff groups yet"
                : "Join a playoff group to see its standings"
          }
          adminMenu="cfp"
        />
        <LeaderboardStandings
          basePath="/cfp/leaderboard"
          entries={entries}
          requestedPage={query.page}
          activeGroup={activeGroup}
          choices={choices}
          currentUserId={session.user.id}
          isSuperAdmin={isSuperAdmin}
        />
        <CfpAutoRefresh phase={phase} />
      </div>
    </div>
  );
}
