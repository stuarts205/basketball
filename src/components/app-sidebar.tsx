"use client";
import { CopyPicksModal } from "@/components/copy-picks-modal";
import { GroupPickerModal } from "@/components/group-picker-modal";
import { NewBracketModal } from "@/components/new-bracket-modal";
import { BracketConfirmModal } from "@/components/bracket-confirm-modal";
import { ResetDataModal } from "@/components/reset-data-modal";
import { authClient } from "@/lib/auth-client";
import {
  LogoIcon,
  BracketIcon,
  CheckIcon,
  ChevronIcon,
  EllipsisIcon,
  LiveBracketIcon,
  LockIcon,
  MenuIcon,
  PlusIcon,
  ResetIcon,
  SettingsIcon,
  SidebarIcon,
  TrashIcon,
  TrophyIcon,
} from "@/lib/icons";
import {
  BracketSummary,
  GroupSummary,
  MAX_BRACKETS,
  PickSource,
  SIDEBAR_COOKIE,
  UserGroup,
} from "@/lib/types";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";

export const APP_NAME = "PickEm";

const NAV_ITEMS = [
  { href: "/bracket", label: "My Bracket", icon: BracketIcon },
  { href: "/live-bracket", label: " Live Bracket", icon: LiveBracketIcon },
  { href: "/leaderboard", label: "Leaderboard", icon: TrophyIcon }
];

// The College Football Playoff bracket, its own section of the menu.
const CFP_NAV_ITEMS = [
  { href: "/cfp/bracket", label: "My Bracket", icon: BracketIcon },
  { href: "/cfp/live-bracket", label: "Live Bracket", icon: LiveBracketIcon },
  { href: "/cfp/leaderboard", label: "Leaderboard", icon: TrophyIcon },
];

// "My Bracket" reads "My Brackets" once the user has more than one there.
function pluralizeMyBracket<T extends { href: string; label: string }>(
  items: T[],
  href: string,
  count: number,
): T[] {
  return count > 1
    ? items.map((item) =>
        item.href === href ? { ...item, label: "My Brackets" } : item,
      )
    : items;
}

// Matches the page itself and pages nested under it, so "/bracket" isn't
// active on "/bracket-results".
function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function groupLabel(group: UserGroup | undefined) {
  if (!group) return "No group yet";
  return group.role === "admin" ? `${group.name} (admin)` : group.name;
}

export const AppSidebar = ({
  userName,
  isSuperAdmin,
  groups,
  activeGroupId,
  joinableGroups,
  cfpGroups,
  activeCfpGroupId,
  joinableCfpGroups,
  brackets,
  cfpBrackets,
  cfpStarted,
  tournamentStarted,
  initialCollapsed,
  showBasketball,
  showCfp,
}: {
  userName: string;
  isSuperAdmin: boolean;
  groups: UserGroup[];
  activeGroupId: string | null;
  joinableGroups: GroupSummary[];
  // The user's College Football Playoff groups, chosen separately.
  cfpGroups: UserGroup[];
  activeCfpGroupId: string | null;
  joinableCfpGroups: GroupSummary[];
  // The user's brackets in the active group.
  brackets: BracketSummary[];
  // The user's playoff brackets in the active playoff group.
  cfpBrackets: BracketSummary[];
  // Whether the playoff has started, after which its picks can't be reset.
  cfpStarted: boolean;
  // Whether the basketball tournament has started; likewise for its picks.
  tournamentStarted: boolean;
  // Whether the desktop sidebar starts collapsed, from SIDEBAR_COOKIE.
  initialCollapsed: boolean;
  // Whether each sport's section shows, by the time of year.
  showBasketball: boolean;
  showCfp: boolean;
}) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Matches the bracket page: an unknown or missing ?b= shows bracket 1.
  const activeBracketNumber =
    brackets.find((bracket) => String(bracket.number) === searchParams.get("b"))
      ?.number ?? 1;
  const activeCfpBracketNumber =
    cfpBrackets.find(
      (bracket) => String(bracket.number) === searchParams.get("b"),
    )?.number ?? 1;
  const activeGroup = groups.find((group) => group.id === activeGroupId);
  const activeCfpGroup = cfpGroups.find(
    (group) => group.id === activeCfpGroupId,
  );
  const [open, setOpen] = useState(false);
  // On desktop the sidebar can shrink to a strip holding only its toggle.
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  // Which sport's join-or-create popup is open.
  const [joining, setJoining] = useState<Sport | null>(null);
  // Which sport the user is adding a bracket for.
  const [addingBracket, setAddingBracket] = useState<Sport | null>(null);
  // Which reset the super admin asked for, awaiting confirmation.
  const [resetting, setResetting] = useState<"all" | "cfp" | null>(null);
  // A bracket the user asked to reset or delete, awaiting confirmation.
  const [confirming, setConfirming] = useState<{
    action: "reset" | "delete";
    bracket: BracketSummary;
    sport: Sport;
  } | null>(null);
  // The group and brackets the open bracket popup acts on.
  const bracketSport = confirming?.sport ?? addingBracket;
  const bracketGroup = bracketSport === "cfp" ? activeCfpGroup : activeGroup;
  const sportBrackets = bracketSport === "cfp" ? cfpBrackets : brackets;
  const [copyPrompt, setCopyPrompt] = useState<SwitchedToEmptyGroup | null>(
    null,
  );
  const hiddenWhenCollapsed = collapsed ? "lg:hidden" : "";
  // The super admin has no bracket of their own: theirs shows the results.
  const navItems = isSuperAdmin
    ? NAV_ITEMS.map((item) =>
        item.href === "/bracket" ? { ...item, label: "Bracket" } : item,
      )
    : pluralizeMyBracket(NAV_ITEMS, "/bracket", brackets.length);
  const cfpNavItems = pluralizeMyBracket(
    CFP_NAV_ITEMS,
    "/cfp/bracket",
    cfpBrackets.length,
  );

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    // Remembered so the next page load renders the same way on the server.
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="fixed left-3 top-3 z-30 rounded border border-gray-300 bg-white p-2 text-gray-700 shadow-sm hover:bg-gray-50 lg:hidden"
      >
        <MenuIcon />
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-gray-900/50 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-zinc-900 text-white transition-[transform,width] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "lg:w-14" : ""}`}
      >
        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Show sidebar"
            aria-expanded={false}
            title="Show sidebar"
            className="mx-auto mt-4 hidden rounded p-2 text-white/75 hover:bg-white/10 hover:text-white lg:block"
          >
            <SidebarIcon />
          </button>
        )}

        <div
          className={`flex items-center gap-3 border-b border-white/15 py-5 pl-5 pr-3 ${hiddenWhenCollapsed}`}
        >
          <LogoIcon />
          <span className="flex-1 text-2xl font-bold">{APP_NAME}</span>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Hide sidebar"
            aria-expanded={true}
            title="Hide sidebar"
            className="hidden shrink-0 rounded p-2 text-white/60 hover:bg-white/10 hover:text-white lg:block"
          >
            <SidebarIcon />
          </button>
        </div>

        {showBasketball && (
        <nav
          aria-labelledby="cbb-nav-heading"
          className={`flex flex-col gap-1 border-b border-white/15 px-3 py-4 ${hiddenWhenCollapsed}`}
        >
          <h2
            id="cbb-nav-heading"
            className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-white/50"
          >
            CBB Bracket
          </h2>
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            const link = (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded px-3 py-2 text-sm font-semibold ${active ? "bg-white/15 text-white shadow-[inset_3px_0_0_white]" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon />
                {label}
              </Link>
            );
            if (href !== "/bracket" || !activeGroup || isSuperAdmin)
              return link;
            return (
              <BracketLinks
                key={href}
                link={link}
                href={href}
                brackets={brackets}
                locked={
                  tournamentStarted
                    ? "Brackets are locked now that the tournament has started"
                    : undefined
                }
                activeNumber={active ? activeBracketNumber : null}
                onNavigate={() => setOpen(false)}
                onAdd={() => {
                  setOpen(false);
                  setAddingBracket("basketball");
                }}
                onChoose={(action, bracket) => {
                  setOpen(false);
                  setConfirming({ action, bracket, sport: "basketball" });
                }}
              />
            );
          })}
        </nav>
        )}

        {showCfp && (
        <nav
          aria-labelledby="cfp-nav-heading"
          className={`flex flex-col gap-1 border-b border-white/15 px-3 py-4 ${hiddenWhenCollapsed}`}
        >
          <h2
            id="cfp-nav-heading"
            className="flex items-center gap-1.5 px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-white/50"
          >
            CFP Bracket
            {/* Picks lock once the playoff has started. */}
            {cfpStarted && (
              <span
                title="Brackets are locked now that the playoff has started"
                className="inline-flex"
              >
                <LockIcon />
                <span className="sr-only">(locked)</span>
              </span>
            )}
          </h2>
          {cfpNavItems.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            const link = (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded px-3 py-2 text-sm font-semibold ${active ? "bg-white/15 text-white shadow-[inset_3px_0_0_white]" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon />
                {label}
              </Link>
            );
            if (href !== "/cfp/bracket" || !activeCfpGroup || isSuperAdmin)
              return link;
            return (
              <BracketLinks
                key={href}
                link={link}
                href={href}
                brackets={cfpBrackets}
                locked={
                  cfpStarted
                    ? "Brackets are locked now that the playoff has started"
                    : undefined
                }
                activeNumber={active ? activeCfpBracketNumber : null}
                onNavigate={() => setOpen(false)}
                onAdd={() => {
                  setOpen(false);
                  setAddingBracket("cfp");
                }}
                onChoose={(action, bracket) => {
                  setOpen(false);
                  setConfirming({ action, bracket, sport: "cfp" });
                }}
              />
            );
          })}
        </nav>
        )}

        {/* Collapsed on desktop: just the icons, with names on hover. */}
        {collapsed && showBasketball && (
          <nav className="mt-3 hidden flex-col items-center gap-1 border-t border-white/15 pt-3 lg:flex">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <div key={href} className="flex flex-col items-center gap-1">
                  <Link
                    href={href}
                    aria-label={label.trim()}
                    title={label.trim()}
                    aria-current={active ? "page" : undefined}
                    className={`rounded p-2 ${active ? "bg-white/15 text-white shadow-[inset_3px_0_0_white]" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
                  >
                    <Icon />
                  </Link>
                  {href === "/bracket" &&
                    brackets.map((bracket) => {
                      const current =
                        active && bracket.number === activeBracketNumber;
                      return (
                        <Link
                          key={bracket.number}
                          href={`/bracket?b=${bracket.number}`}
                          aria-label={bracket.name}
                          title={bracket.name}
                          aria-current={current ? "page" : undefined}
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${current ? "bg-white text-zinc-900" : "bg-white/10 text-white/60 hover:bg-white/20 hover:text-white"}`}
                        >
                          {bracket.number}
                        </Link>
                      );
                    })}
                </div>
              );
            })}
          </nav>
        )}
        {collapsed && showCfp && (
          <nav
            aria-label="CFP Bracket"
            className="mt-3 hidden flex-col items-center gap-1 border-t border-white/15 pt-3 lg:flex"
          >
            {cfpNavItems.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(pathname, href);
              return (
                <div key={href} className="flex flex-col items-center gap-1">
                  <Link
                    href={href}
                    aria-label={`CFP ${label}`}
                    title={`CFP ${label}`}
                    aria-current={active ? "page" : undefined}
                    className={`rounded p-2 ${active ? "bg-white/15 text-white shadow-[inset_3px_0_0_white]" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
                  >
                    <Icon />
                  </Link>
                  {href === "/cfp/bracket" &&
                    cfpBrackets.map((bracket) => {
                      const current =
                        active && bracket.number === activeCfpBracketNumber;
                      return (
                        <Link
                          key={bracket.number}
                          href={`/cfp/bracket?b=${bracket.number}`}
                          aria-label={`CFP ${bracket.name}`}
                          title={`CFP ${bracket.name}`}
                          aria-current={current ? "page" : undefined}
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${current ? "bg-white text-zinc-900" : "bg-white/10 text-white/60 hover:bg-white/20 hover:text-white"}`}
                        >
                          {bracket.number}
                        </Link>
                      );
                    })}
                </div>
              );
            })}
          </nav>
        )}

        <div className={`mt-auto p-2 ${collapsed ? "lg:px-1" : ""}`}>
          <UserMenu
            compact={collapsed}
            userName={userName}
            isSuperAdmin={isSuperAdmin}
            onNavigate={() => setOpen(false)}
            groups={groups}
            activeGroupId={activeGroupId}
            cfpGroups={cfpGroups}
            activeCfpGroupId={activeCfpGroupId}
            onJoinGroup={(sport) => {
              setOpen(false);
              setJoining(sport);
            }}
            onSwitchedToEmptyGroup={(prompt) => {
              setOpen(false);
              setCopyPrompt(prompt);
            }}
            onReset={(scope) => {
              setOpen(false);
              setResetting(scope);
            }}
          />
        </div>
      </aside>

      {/* Rendered outside the aside: its transform would otherwise contain
          the modal's fixed positioning on small screens. */}
      {joining && (
        <GroupPickerModal
          sport={joining}
          groups={joining === "cfp" ? joinableCfpGroups : joinableGroups}
          userGroups={joining === "cfp" ? cfpGroups : groups}
          activeGroupId={joining === "cfp" ? activeCfpGroupId : activeGroupId}
          onClose={() => setJoining(null)}
        />
      )}
      {confirming && bracketGroup && (
        <BracketConfirmModal
          sport={confirming.sport}
          action={confirming.action}
          groupId={bracketGroup.id}
          groupName={bracketGroup.name}
          bracket={confirming.bracket}
          viewingNumber={
            confirming.sport === "cfp"
              ? isActivePath(pathname, "/cfp/bracket")
                ? activeCfpBracketNumber
                : null
              : isActivePath(pathname, "/bracket")
                ? activeBracketNumber
                : null
          }
          onClose={() => setConfirming(null)}
        />
      )}
      {/* With no bracket listed yet, + creates and names the first one. */}
      {addingBracket && bracketGroup && (
        <NewBracketModal
          sport={addingBracket}
          first={sportBrackets.length === 0}
          groupId={bracketGroup.id}
          groupName={bracketGroup.name}
          bracketNumber={
            Array.from({ length: MAX_BRACKETS }, (_, i) => i + 1).find(
              (number) =>
                !sportBrackets.some((bracket) => bracket.number === number),
            ) ?? MAX_BRACKETS
          }
          onClose={() => setAddingBracket(null)}
        />
      )}
      {copyPrompt && (
        <CopyPicksModal
          groupId={copyPrompt.group.id}
          groupName={copyPrompt.group.name}
          sources={copyPrompt.sources}
          defaultSourceId={copyPrompt.previousGroupId}
          onClose={() => setCopyPrompt(null)}
        />
      )}
      {resetting && (
        <ResetDataModal scope={resetting} onClose={() => setResetting(null)} />
      )}
    </>
  );
};

type Sport = "basketball" | "cfp";

// A My Bracket link with the user's brackets in the active group under it:
// a + to add one, and on each a menu to reset its picks or delete it.
function BracketLinks({
  link,
  href,
  brackets,
  locked,
  activeNumber,
  onNavigate,
  onAdd,
  onChoose,
}: {
  link: React.ReactNode;
  // The bracket page; ?b= picks a bracket on it.
  href: string;
  brackets: BracketSummary[];
  // Why the brackets can no longer be changed, once the games have started:
  // no new brackets and no resets.
  locked?: string;
  // The bracket on screen, or null when not on this bracket page.
  activeNumber: number | null;
  onNavigate: () => void;
  onAdd: () => void;
  onChoose: (action: "reset" | "delete", bracket: BracketSummary) => void;
}) {
  const full = brackets.length >= MAX_BRACKETS;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-1">
        {link}
        <button
          type="button"
          onClick={onAdd}
          disabled={full || locked != null}
          aria-label="Add a bracket"
          title={
            locked ??
            (full
              ? `You can fill out up to ${MAX_BRACKETS} brackets per group`
              : "Add a bracket")
          }
          className="shrink-0 rounded p-2 text-white/75 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <PlusIcon />
        </button>
      </div>
      {brackets.length > 0 && (
        <ul className="flex flex-col gap-0.5 pl-8">
          {brackets.map((bracket) => {
            const current = bracket.number === activeNumber;
            return (
              <li
                key={bracket.number}
                className="relative flex items-center gap-1"
              >
                <Link
                  href={`${href}?b=${bracket.number}`}
                  onClick={onNavigate}
                  aria-current={current ? "page" : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded px-3 py-1.5 text-sm ${current ? "bg-white/10 font-semibold text-white" : "text-white/60 hover:bg-white/10 hover:text-white"}`}
                >
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${current ? "bg-white" : "bg-white/30"}`}
                  />
                  <span className="min-w-0 truncate">{bracket.name}</span>
                </Link>
                <BracketMenu
                  name={bracket.name}
                  resetLocked={locked}
                  onChoose={(action) => onChoose(action, bracket)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// One sport's groups in the user menu: switch between them, or open the
// popup to join or create another.
function GroupSection({
  title,
  groups,
  activeGroupId,
  switchingId,
  busy,
  onSwitch,
  onJoin,
}: {
  title: string;
  groups: UserGroup[];
  activeGroupId: string | null;
  switchingId: string | null;
  busy: boolean;
  onSwitch: (groupId: string) => void;
  onJoin: () => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-white/50">
        {title}
      </div>
      {groups.length ? (
        <div className="max-h-40 overflow-y-auto">
          {groups.map((group) => {
            const active = group.id === activeGroupId;
            return (
              <button
                key={group.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => onSwitch(group.id)}
                disabled={busy}
                className={`flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm disabled:cursor-wait ${active ? "bg-white/10 font-semibold text-white" : "text-white/80 hover:bg-white/10"}`}
              >
                <span className="min-w-0 flex-1 truncate">
                  {group.name}
                  {group.role === "admin" && (
                    <span className="ml-1 text-xs font-normal text-white/50">
                      admin
                    </span>
                  )}
                </span>
                {switchingId === group.id ? (
                  <span className="text-xs text-white/60">...</span>
                ) : (
                  active && <CheckIcon />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="px-3 py-2 text-sm text-white/60">No groups yet</p>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={onJoin}
        disabled={busy}
        className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm font-semibold text-white/90 hover:bg-white/10 disabled:opacity-50"
      >
        <PlusIcon />
        Join or create a group
      </button>
    </div>
  );
}

type SwitchedToEmptyGroup = {
  group: UserGroup;
  sources: PickSource[];
  previousGroupId: string | null;
};

const UserMenu = ({
  compact,
  userName,
  isSuperAdmin,
  onNavigate,
  groups,
  activeGroupId,
  cfpGroups,
  activeCfpGroupId,
  onJoinGroup,
  onSwitchedToEmptyGroup,
  onReset,
}: {
  // In the collapsed desktop sidebar: only the avatar shows, and the menu
  // opens to its right.
  compact: boolean;
  userName: string;
  isSuperAdmin: boolean;
  // Closes the mobile sidebar after following a link.
  onNavigate: () => void;
  groups: UserGroup[];
  activeGroupId: string | null;
  cfpGroups: UserGroup[];
  activeCfpGroupId: string | null;
  // Opens the popup to join or create a group for that sport.
  onJoinGroup: (sport: Sport) => void;
  // Called when the user has no picks in the group they switched to but has
  // a bracket in another group they could copy.
  onSwitchedToEmptyGroup: (prompt: SwitchedToEmptyGroup) => void;
  // Super admin only: asks to wipe the basketball or the playoff data.
  onReset: (scope: "all" | "cfp") => void;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const settingsActive = isActivePath(pathname, "/settings");
  // The CFP pages show the playoff groups; every other page the basketball
  // ones.
  const sport: Sport = isActivePath(pathname, "/cfp") ? "cfp" : "basketball";
  const sportGroups = sport === "cfp" ? cfpGroups : groups;
  const sportActiveGroupId =
    sport === "cfp" ? activeCfpGroupId : activeGroupId;
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const label = groupLabel(
    sportGroups.find((group) => group.id === sportActiveGroupId),
  );
  const busy = signingOut || switchingId !== null;

  useEffect(() => {
    if (!open) return;
    function handleClick(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Basketball and playoff groups are switched separately; only a basketball
  // switch can offer to copy picks.
  async function handleSwitch(sport: Sport, groupId: string) {
    if (busy) return;
    if (groupId === (sport === "cfp" ? activeCfpGroupId : activeGroupId)) {
      setOpen(false);
      return;
    }
    setSwitchingId(groupId);
    setError(null);
    try {
      const response = await fetch(
        sport === "cfp" ? "/api/cfp/groups/active" : "/api/groups/active",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ groupId }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not switch group");
      const { group, picksFrom = [] }: {
        group: UserGroup;
        picksFrom?: PickSource[];
      } = body;
      setOpen(false);
      router.refresh();
      if (picksFrom.length)
        onSwitchedToEmptyGroup({
          group,
          sources: picksFrom,
          previousGroupId: activeGroupId,
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch group");
    } finally {
      setSwitchingId(null);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={menuRef} className="relative">
      {open && (
        <div
          role="menu"
          className={`absolute inset-x-0 bottom-full z-50 mb-2 rounded-lg border border-white/15 bg-zinc-800 p-1 shadow-lg ${compact ? "lg:inset-x-auto lg:bottom-0 lg:left-full lg:mb-0 lg:ml-3 lg:w-60" : ""}`}
        >
          {/* Only the groups for the bracket being viewed. */}
          <GroupSection
            title={sport === "cfp" ? "CFP groups" : "Basketball groups"}
            groups={sportGroups}
            activeGroupId={sportActiveGroupId}
            switchingId={switchingId}
            busy={busy}
            onSwitch={(groupId) => handleSwitch(sport, groupId)}
            onJoin={() => {
              setOpen(false);
              onJoinGroup(sport);
            }}
          />
          {error && (
            <p role="alert" className="px-3 py-1 text-xs text-red-300">
              {error}
            </p>
          )}
          <div className="my-1 border-t border-white/15" />
          {isSuperAdmin && (
            <Link
              href="/settings"
              role="menuitem"
              aria-current={settingsActive ? "page" : undefined}
              onClick={() => {
                setOpen(false);
                onNavigate();
              }}
              className={`flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm font-semibold ${settingsActive ? "bg-white/15 text-white shadow-[inset_3px_0_0_white]" : "text-white/90 hover:bg-white/10"}`}
            >
              <SettingsIcon />
              Settings
              {settingsActive && <CheckIcon />}
            </Link>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onReset("cfp");
              }}
              disabled={busy}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm font-semibold text-red-300 hover:bg-white/10 disabled:opacity-50"
            >
              <ResetIcon />
              Reset football playoff data
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onReset("all");
              }}
              disabled={busy}
              className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm font-semibold text-red-300 hover:bg-white/10 disabled:opacity-50"
            >
              <TrashIcon />
              Reset basketball data
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={handleSignOut}
            disabled={busy}
            className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-white/90 hover:bg-white/10 disabled:cursor-wait disabled:opacity-50"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={compact ? `${userName}, ${label}` : undefined}
        title={compact ? `${userName} · ${label}` : undefined}
        className={`flex w-full items-center gap-3 rounded-lg border border-white/15 bg-white/10 px-3 py-3 text-left hover:bg-white/15 ${compact ? "lg:justify-center lg:border-0 lg:bg-transparent lg:p-1 lg:hover:bg-white/10" : ""}`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold">
          {initials(userName)}
        </span>
        <span className={`min-w-0 flex-1 ${compact ? "lg:hidden" : ""}`}>
          <span className="block truncate text-sm font-semibold">
            {userName}
          </span>
          <span className="block truncate text-xs text-white/70" title={label}>
            {label}
          </span>
        </span>
        <span className={compact ? "lg:hidden" : ""}>
          <ChevronIcon open={open} />
        </span>
      </button>
    </div>
  );
};

// The options next to one of the user's brackets: reset its picks or delete
// it. Each is confirmed in a popup before anything changes.
function BracketMenu({
  name,
  resetLocked,
  onChoose,
}: {
  name: string;
  resetLocked?: string;
  onChoose: (action: "reset" | "delete") => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const choose = (action: "reset" | "delete") => {
    setOpen(false);
    onChoose(action);
  };

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Options for ${name}`}
        title={`Options for ${name}`}
        className="rounded p-1.5 text-white/40 hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white"
      >
        <EllipsisIcon />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-1 w-44 rounded-lg border border-white/15 bg-zinc-800 p-1 text-sm shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => choose("reset")}
            disabled={resetLocked != null}
            title={resetLocked}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left font-semibold text-white/90 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <ResetIcon />
            Reset picks
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => choose("delete")}
            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left font-semibold text-red-300 hover:bg-red-500/15"
          >
            <TrashIcon />
            Delete bracket
          </button>
        </div>
      )}
    </div>
  );
}
