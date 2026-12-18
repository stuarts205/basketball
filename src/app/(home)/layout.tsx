import { AdminMenuProvider } from "@/components/admin-menu";
import { CfpAdminMenuProvider } from "@/components/cfp-admin-menu";
import { AppSidebar } from "@/components/app-sidebar";
import {
  ACTIVE_GROUP_COOKIE,
  listGroups,
  listUserGroups,
  resolveActiveGroup,
} from "@/lib/groups";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasNamedBracket, listBrackets } from "@/lib/brackets";
import {
  ACTIVE_CFP_GROUP_COOKIE,
  hasNamedCfpBracket,
  listCfpBrackets,
  listCfpGroups,
  listCfpUserGroups,
} from "@/lib/cfp-groups";
import {
  hasTournamentStarted,
  loadBracketFromDatabase,
} from "@/lib/load-bracket";
import { hasCfpPlayoffStarted } from "@/lib/cfp-live";
import { loadCfpBracket } from "@/lib/load-cfp";
import { SIDEBAR_COOKIE } from "@/lib/types";

export default async function HomeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const [userGroups, allGroups, cfpUserGroups, allCfpGroups, cookieStore] =
    await Promise.all([
      listUserGroups(session.user.id),
      listGroups(),
      listCfpUserGroups(session.user.id),
      listCfpGroups(),
      cookies(),
    ]);
  const activeCfpGroup = resolveActiveGroup(
    cfpUserGroups,
    cookieStore.get(ACTIVE_CFP_GROUP_COOKIE)?.value,
  );
  const joinedCfpIds = new Set(cfpUserGroups.map((group) => group.id));
  // Playoff brackets show in the menu once the user has named one in the
  // group, as for basketball. The super admin has none.
  const cfpBrackets =
    activeCfpGroup &&
    !session.user.isSuperAdmin &&
    (await hasNamedCfpBracket(session.user.id, activeCfpGroup.id))
      ? await listCfpBrackets(session.user.id, activeCfpGroup.id)
      : [];
  // Their picks can't be reset once the playoff has started.
  const cfpStarted =
    cfpBrackets.length > 0 &&
    (await hasCfpPlayoffStarted().catch(() => false));
  const activeGroup = resolveActiveGroup(
    userGroups,
    cookieStore.get(ACTIVE_GROUP_COOKIE)?.value,
  );
  // Brackets show in the menu once the user has named one in the group. The
  // super admin makes no picks, so has none.
  const userBrackets =
    activeGroup &&
    !session.user.isSuperAdmin &&
    (await hasNamedBracket(session.user.id, activeGroup.id))
      ? await listBrackets(session.user.id, activeGroup.id)
      : [];
  // Their picks can't be reset once the tournament has started.
  const tournamentStarted =
    userBrackets.length > 0 &&
    (await hasTournamentStarted().catch(() => false));
  const joinedIds = new Set(userGroups.map((group) => group.id));
  const joinableGroups = allGroups.filter((group) => !joinedIds.has(group.id));
  // The super admin's menu on every page needs the tournament, once it's set
  // up; before then loading it fails and there is no menu.
  const tournament = session.user.isSuperAdmin
    ? await loadBracketFromDatabase().catch(() => null)
    : null;
  // Likewise the playoff for the CFP pages' menu, null until it's loaded.
  const playoff = session.user.isSuperAdmin
    ? await loadCfpBracket().catch(() => null)
    : null;

  return (
    <AdminMenuProvider tournament={tournament}>
    <CfpAdminMenuProvider playoff={playoff}>
    <div className="flex min-h-screen bg-lobby">
      <AppSidebar
        userName={session.user.name || session.user.email}
        isSuperAdmin={session.user.isSuperAdmin}
        groups={userGroups}
        activeGroupId={activeGroup?.id ?? null}
        joinableGroups={joinableGroups}
        cfpGroups={cfpUserGroups}
        activeCfpGroupId={activeCfpGroup?.id ?? null}
        joinableCfpGroups={allCfpGroups.filter(
          (group) => !joinedCfpIds.has(group.id),
        )}
        brackets={userBrackets}
        cfpBrackets={cfpBrackets}
        cfpStarted={cfpStarted}
        tournamentStarted={tournamentStarted}
        initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "1"}
      />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
    </CfpAdminMenuProvider>
    </AdminMenuProvider>
  );
}
