import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { LeaderboardStandings } from "@/components/leaderboard-standings";
import { PageHeader } from "@/components/page-header";
import { auth } from "@/lib/auth";
import { ACTIVE_GROUP_COOKIE } from "@/lib/groups";
import { loadLeaderboard, resolveLeaderboardGroup } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; group?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const [cookieStore, query] = await Promise.all([cookies(), searchParams]);
  const isSuperAdmin = session.user.isSuperAdmin;
  const { group: activeGroup, choices } = await resolveLeaderboardGroup({
    userId: session.user.id,
    isSuperAdmin,
    activeGroupId: cookieStore.get(ACTIVE_GROUP_COOKIE)?.value,
    requestedGroupId: query.group,
  });
  const entries = activeGroup ? await loadLeaderboard(activeGroup.id) : [];

  return (
    <div className="min-h-screen bg-court p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="w-full min-w-0 mx-auto">
        <PageHeader
          title="Leaderboard"
          subtitle={
            activeGroup
              ? `Standings for ${activeGroup.name}`
              : isSuperAdmin
                ? "No groups yet"
                : "Join a group to see its standings"
          }
        />
        <LeaderboardStandings
          basePath="/leaderboard"
          entries={entries}
          requestedPage={query.page}
          activeGroup={activeGroup}
          choices={choices}
          currentUserId={session.user.id}
          isSuperAdmin={isSuperAdmin}
        />
      </div>
    </div>
  );
}
