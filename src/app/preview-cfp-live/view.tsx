"use client";
// TEMPORARY mock preview; delete this folder after review.
import { CfpBracketView } from "@/components/cfp-bracket-view";
import { MatchCard } from "@/components/match-card";
import { ChampionshipCard } from "@/components/championship-card";
import { CfpBracketState } from "@/lib/cfp-bracket";

export function PreviewView({ state }: { state: CfpBracketState }) {
  const live = state.quarters[1].quarterfinal;
  return (
    <div className="min-h-screen bg-field p-6">
      <div className="mb-6 flex flex-wrap items-start gap-6">
        <div>
          <p className="mb-2 text-sm font-bold text-white">Live card, close up</p>
          <MatchCard
            match={live}
            onSelectTeam={() => {}}
            size="large"
            width={220}
            href="#"
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-bold text-white">
            If this were the title game
          </p>
          <ChampionshipCard
            match={{ ...live, id: "cfp-championship" }}
            onSelectTeam={() => {}}
            width={420}
            large
          />
        </div>
      </div>
      <CfpBracketView state={state} onSelectTeam={() => {}} />
    </div>
  );
}
