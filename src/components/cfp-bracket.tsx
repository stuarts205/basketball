"use client";
import { CfpBracketState, allCfpMatches } from "@/lib/cfp-bracket";
import { scoreCfpBracket } from "@/lib/cfp-scoring";
import { ScoreSummary } from "./full-bracket";
import { Match, Team } from "@/lib/types";
import React, { useRef, useState } from "react";
import { CfpBracketView } from "./cfp-bracket-view";
import { CfpTiebreakerModal, CfpTiebreakerPanel } from "./cfp-tiebreaker";

// The signed-in user's playoff bracket. Each pick is saved to the active
// playoff group as it's made, and the bracket redraws from what was saved.
export const CfpBracket = ({
  initialState,
  groupId,
  bracketNumber,
  readOnly = false,
  scoreLabel = "Your score",
}: {
  initialState: CfpBracketState;
  // The playoff group the picks are saved in; none means nothing can be
  // saved yet.
  groupId: string | null;
  // Which of the user's brackets in the group this is.
  bracketNumber: number;
  // Shown but not picked: the super admin's, or someone else's opened from
  // the leaderboard.
  readOnly?: boolean;
  // The heading of the score shown once games have results; null shows no
  // score, as for the super admin, who has no picks.
  scoreLabel?: string | null;
}) => {
  const [state, setState] = useState(initialState);
  // A server refresh (e.g. after a reset and reload) replaces local state.
  const [syncedInitialState, setSyncedInitialState] = useState(initialState);
  if (initialState !== syncedInitialState) {
    setSyncedInitialState(initialState);
    setState(initialState);
  }
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveRef = useRef(false);
  // Asks for the tiebreaker right after a champion is picked without one.
  const [askTiebreaker, setAskTiebreaker] = useState(false);

  async function handleSelectTeam(match: Match, team: Team) {
    if (!groupId) {
      setSaveError("Join a playoff group to save your picks.");
      return;
    }
    if (match.winner?.name === team.name) return;
    if (saveRef.current) return;
    saveRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await fetch("/api/cfp/picks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          bracket: bracketNumber,
          gameId: match.id,
          teamName: team.name,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save this pick");
      const saved: CfpBracketState = body.state;
      setState(saved);
      if (match.id === "cfp-championship" && !saved.tiebreaker)
        setAskTiebreaker(true);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save this pick",
      );
    } finally {
      saveRef.current = false;
      setSaving(false);
    }
  }

  // The score, once any playoff game has a result.
  const played = allCfpMatches(state).some((match) => match.actualWinner);
  const score = played && scoreLabel ? scoreCfpBracket(state) : null;

  return (
    <div className="min-w-0">
      {score && scoreLabel && <ScoreSummary score={score} label={scoreLabel} />}
      {/* The super admin makes no picks, so has no tiebreaker. */}
      {scoreLabel && (
        <CfpTiebreakerPanel
          state={state}
          groupId={groupId}
          bracketNumber={bracketNumber}
          readOnly={readOnly}
          onSaved={setState}
        />
      )}
      {askTiebreaker && groupId && !readOnly && (
        <CfpTiebreakerModal
          state={state}
          groupId={groupId}
          bracketNumber={bracketNumber}
          onSaved={(saved) => {
            setState(saved);
            setAskTiebreaker(false);
          }}
          onClose={() => setAskTiebreaker(false)}
        />
      )}
      {saveError && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {saveError}
        </p>
      )}
      {readOnly ? (
        <fieldset disabled className="min-w-0 [&_button]:pointer-events-none">
          <CfpBracketView state={state} onSelectTeam={() => {}} />
        </fieldset>
      ) : (
        <CfpBracketView
          state={state}
          onSelectTeam={handleSelectTeam}
          busy={saving}
        />
      )}
    </div>
  );
};
