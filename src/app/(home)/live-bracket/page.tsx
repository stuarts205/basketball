import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { games } from "@/db/schema";
import { LiveBracketView } from "@/components/live-bracket-view";
import { NoBracketModal } from "@/components/no-bracket-modal";
import { PageHeader } from "@/components/page-header";
import { auth } from "@/lib/auth";
import { emptyBasketballBracket } from "@/lib/empty-brackets";
import { loadBracketFromDatabase } from "@/lib/load-bracket";
import { resultsAsBracket } from "@/lib/simulate";
import { BracketState } from "@/lib/types";

export const dynamic = "force-dynamic";

// Draws the saved tournament results, the same ones every bracket is scored
// against, for now the super admin's simulations. The real results can still
// be read from CBS with loadCbsBracket in @/lib/cbs-bracket. Before the
// tournament is loaded it shows an empty bracket and says so; the super
// admin can load it from there.
export default async function LiveBracket() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/");

  const [anyGame] = await db.select({ id: games.id }).from(games).limit(1);
  let bracket: { year: number; state: BracketState } | null = null;
  if (anyGame) {
    try {
      const { year, state, results, scores } = await loadBracketFromDatabase();
      bracket = { year, state: resultsAsBracket(state, results, scores) };
    } catch (error) {
      console.error("Could not load the live bracket", error);
    }
  }

  return (
    <div className="min-h-screen bg-court p-6 pt-16 lg:px-3 lg:pt-6">
      <div className="w-full min-w-0 mx-auto">
        <PageHeader
          title={bracket ? `${bracket.year} NCAA Tournament` : "NCAA Tournament"}
          subtitle={
            anyGame
              ? "Every game and result in the tournament"
              : "The tournament hasn't been loaded yet"
          }
        />
        {bracket ? (
          <LiveBracketView state={bracket.state} />
        ) : anyGame ? (
          <p role="alert" className="text-sm text-red-700">
            Could not load the tournament results. Try again in a minute.
          </p>
        ) : (
          <>
            <LiveBracketView state={emptyBasketballBracket()} />
            <NoBracketModal
              title="No bracket yet"
              description="The NCAA Tournament hasn't been loaded, so there are no teams or games to show."
              loadEndpoint="/api/admin/bracket"
              loadLabel="Load the tournament bracket"
              canLoad={session.user.isSuperAdmin}
            />
          </>
        )}
      </div>
    </div>
  );
}
