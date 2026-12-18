import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { parseBracketNumber } from "@/lib/brackets";
import {
  allCfpMatches,
  cfpPhase,
  cfpPlayoffStarted,
} from "@/lib/cfp-bracket";
import { refreshCfpScores } from "@/lib/cfp-live";
import {
  ACTIVE_CFP_GROUP_COOKIE,
  hasNamedCfpBracket,
  listCfpBrackets,
  listCfpGroups,
  listCfpUserGroups,
} from "@/lib/cfp-groups";
import { resolveActiveGroup } from "@/lib/groups";
import { loadCfpBracket } from "@/lib/load-cfp";
import { CfpAutoRefresh } from "@/components/cfp-auto-refresh";
import { CfpBracket } from "@/components/cfp-bracket";
import { CfpResetPicksButton } from "@/components/cfp-reset-picks-button";
import { GroupPickerModal } from "@/components/group-picker-modal";
import { LoadBracketButton } from "@/components/load-bracket-button";
import { CreateBracketPrompt } from "@/components/create-bracket-prompt";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

// The signed-in user's College Football Playoff picks in their active
// playoff group, saved as they're made. ?b= picks which of their brackets in
// the group to show. Before the playoff is loaded, the super admin can load
// its teams and games here.
export default async function CfpBracketPage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string | string[] }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");
  const isSuperAdmin = session.user.isSuperAdmin;

  const [userGroups, cookieStore] = await Promise.all([
    listCfpUserGroups(session.user.id),
    cookies(),
  ]);
  const activeGroup = resolveActiveGroup(
    userGroups,
    cookieStore.get(ACTIVE_CFP_GROUP_COOKIE)?.value,
  );
  // The super admin runs the playoff rather than playing, so they make no
  // picks and are never asked to join a group.
  const pickingGroup = isSuperAdmin ? null : activeGroup;
  // An unknown or missing ?b= shows the user's first bracket.
  const { b } = await searchParams;
  const userBrackets = pickingGroup
    ? await listCfpBrackets(session.user.id, pickingGroup.id)
    : [];
  const requested = parseBracketNumber(Array.isArray(b) ? b[0] : b);
  const activeBracket =
    userBrackets.find((bracket) => bracket.number === requested) ??
    userBrackets[0];
  await refreshCfpScores();
  const bracket = await loadCfpBracket(
    pickingGroup
      ? {
          userId: session.user.id,
          groupId: pickingGroup.id,
          bracketNumber: activeBracket.number,
        }
      : undefined,
  );

  if (!bracket) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-field p-6">
        <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
          {isSuperAdmin ? (
            <>
              <h1 className="mb-1 text-2xl font-bold text-gray-800">
                No playoff bracket yet
              </h1>
              <p className="mb-6 text-sm text-gray-400">
                Load the teams and games to set up the College Football Playoff.
              </p>
              <LoadBracketButton
                endpoint="/api/admin/cfp-bracket"
                label="Load the playoff bracket"
              />
            </>
          ) : (
            <p className="text-lg font-semibold text-gray-800">
              The playoff bracket has not been loaded
            </p>
          )}
        </div>
      </div>
    );
  }

  // A new member creates their first bracket with the + in the sidebar
  // before picking. Someone who picked before brackets had names isn't
  // asked.
  const mustNameBracket =
    pickingGroup !== null &&
    !(await hasNamedCfpBracket(session.user.id, pickingGroup.id)) &&
    !allCfpMatches(bracket).some(
      (match) => match.winner && match.winner !== match.actualWinner,
    );
  const subtitle = isSuperAdmin
    ? "The super admin doesn't make picks"
    : mustNameBracket && pickingGroup
      ? `Create a bracket to start picking for ${pickingGroup.name}`
      : pickingGroup
        ? `${activeBracket.name} for ${pickingGroup.name}. Click any team to advance them to the next round`
        : "Join a playoff group to make your picks";

  return (
    <div className="flex min-h-screen flex-col bg-field p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="mx-auto flex w-full min-w-0 flex-1 flex-col">
        <PageHeader
          title={`${bracket.year} College Football Playoff`}
          subtitle={subtitle}
          adminMenu="cfp"
          actions={
            pickingGroup &&
            !mustNameBracket && (
              <CfpResetPicksButton
                groupId={pickingGroup.id}
                groupName={pickingGroup.name}
                bracket={activeBracket}
                disabled={cfpPlayoffStarted(allCfpMatches(bracket))}
              />
            )
          }
        />
        {mustNameBracket && pickingGroup && (
          <CreateBracketPrompt groupName={pickingGroup.name} />
        )}
        {/* The bracket sits in the middle of the space under the header,
            once the first bracket has been created. */}
        {!mustNameBracket && (
          <div className="flex min-w-0 flex-1 flex-col lg:justify-center">
            <CfpBracket
              key={`${session.user.id}:${pickingGroup?.id ?? ""}:${activeBracket?.number ?? 1}`}
              initialState={bracket}
              groupId={pickingGroup?.id ?? null}
              bracketNumber={activeBracket?.number ?? 1}
              readOnly={isSuperAdmin}
              scoreLabel={isSuperAdmin ? null : "Your score"}
            />
            <CfpAutoRefresh phase={cfpPhase(allCfpMatches(bracket))} />
          </div>
        )}
      </div>
      {!pickingGroup && !isSuperAdmin && (
        <GroupPickerModal sport="cfp" groups={await listCfpGroups()} />
      )}
    </div>
  );
}
