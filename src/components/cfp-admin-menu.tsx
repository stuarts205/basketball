"use client";
import { useRouter } from "next/navigation";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { CFP_ROUNDS as ROUNDS, CfpBracketState } from "@/lib/cfp-bracket";
import { EllipsisIcon, MenuItem, ResetIcon } from "./admin-menu";

const CfpTournamentContext = createContext<CfpBracketState | null>(null);

// Given only to the super admin, once the playoff is loaded, so the CFP
// pages' headers can show the playoff's simulation menu.
export function CfpAdminMenuProvider({
  playoff,
  children,
}: {
  playoff: CfpBracketState | null;
  children: React.ReactNode;
}) {
  return (
    <CfpTournamentContext.Provider value={playoff}>
      {children}
    </CfpTournamentContext.Provider>
  );
}

// The super admin's results menu for the playoff: sync the real scores now,
// or simulate round by round like AdminMenu for basketball. Shows nothing for anyone else. Saved results
// apply to everyone, so the page is refreshed to show them.
export function CfpAdminMenu() {
  const playoff = useContext(CfpTournamentContext);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [storing, setStoring] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleClick(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  if (!playoff) return null;
  // Rounds with every game decided; the next round is the latest one that
  // can be simulated.
  const roundsDone = ROUNDS.findIndex(
    (round) => !round.matches(playoff).every((match) => match.actualWinner),
  );
  const nextRound = roundsDone === -1 ? ROUNDS.length : roundsDone;
  const busy = storing || refreshing;

  // `through` is a round number (1 = First Round); null resets and "live"
  // syncs the real scores.
  async function simulate(through: number | null | "live") {
    setStoring(true);
    setStatus(null);
    setError(null);
    try {
      const response = await fetch(
        "/api/admin/cfp-results",
        through === "live"
          ? { method: "POST" }
          : through
            ? {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ through }),
              }
            : { method: "DELETE" },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error ?? "Could not save the results");
      setStatus(
        through === "live"
          ? `Synced live scores: ${body.live} live, ${body.final} final`
          : through
            ? `Played ${body.decided} playoff games for everyone`
            : "Cleared the playoff scores and winners",
      );
      startRefresh(() => router.refresh());
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save the results",
      );
    } finally {
      setStoring(false);
    }
  }

  const menuLabel = "Playoff simulation options";
  return (
    <div className="flex items-center gap-3">
      {(busy || status || error) && (
        <p
          role={error ? "alert" : "status"}
          className={`text-sm font-semibold ${error ? "text-red-700" : "text-gray-700"}`}
        >
          {busy ? "Saving playoff results..." : (error ?? status)}
        </p>
      )}
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={menuLabel}
          title={menuLabel}
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-100 aria-expanded:border-gray-800 aria-expanded:bg-gray-800 aria-expanded:text-white"
        >
          {busy ? <ResetIcon spinning /> : <EllipsisIcon />}
        </button>
        {menuOpen && (
          // Choosing an option closes the menu.
          <div
            role="menu"
            onClick={() => setMenuOpen(false)}
            className="absolute right-0 top-full z-30 mt-2 w-60 rounded-lg border border-gray-200 bg-white p-1 text-sm shadow-lg"
          >
            <MenuItem
              disabled={busy}
              hint="Saves the real scores and winners from the scoreboard now"
              onSelect={() => simulate("live")}
            >
              Sync Live Scores
            </MenuItem>
            <div className="my-1 border-t border-gray-100" />
            <p className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              Simulate through
            </p>
            {ROUNDS.map((round, index) => (
              // A round can only be played once every game before it has a
              // result.
              <MenuItem
                key={round.name}
                disabled={busy || index > nextRound}
                hint={
                  index > nextRound
                    ? `Simulate the ${ROUNDS[index - 1].name} first`
                    : `Keeps earlier results and plays through the ${round.name}`
                }
                onSelect={() => simulate(index + 1)}
              >
                {round.name}
              </MenuItem>
            ))}
            <div className="my-1 border-t border-gray-100" />
            <MenuItem
              disabled={busy}
              hint="Clears the scores and actual winners; picks are kept"
              onSelect={() => simulate(null)}
            >
              Reset Simulation
            </MenuItem>
          </div>
        )}
      </div>
    </div>
  );
}
