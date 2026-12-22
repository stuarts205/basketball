"use client";
import { CfpBracketState, allCfpMatches } from "@/lib/cfp-bracket";
import { scoreCfpBracket } from "@/lib/cfp-scoring";
import { LockedNotice, ScoreSummary } from "./full-bracket";
import { Match, Team } from "@/lib/types";
import React, { useRef, useState } from "react";
import { CfpBracketView } from "./cfp-bracket-view";
import { CfpTiebreakerModal, championshipMatchup } from "./cfp-tiebreaker";

// The signed-in user's playoff bracket. Each pick is saved to the active
// playoff group as it's made, and the bracket redraws from what was saved.
export const CfpBracket = ({
  initialState,
  groupId,
  bracketNumber,
  readOnly = false,
  locked = false,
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
  // The playoff has started, so the user's own picks can't change.
  locked?: boolean;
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
  // Asks for the tiebreaker score after the first champion pick, when the
  // champion is switched, and when asked to from the title game.
  const [askTiebreaker, setAskTiebreaker] = useState(false);
  // A different champion the user clicked, saved only with its score.
  const [newChampion, setNewChampion] = useState<string | null>(null);

  async function handleSelectTeam(match: Match, team: Team) {
    if (!groupId) {
      setSaveError("Join a playoff group to save your picks.");
      return;
    }
    if (match.winner?.name === team.name) return;
    if (
      match.id === "cfp-championship" &&
      state.picks?.["cfp-championship"]
    ) {
      setNewChampion(team.name);
      setAskTiebreaker(true);
      return;
    }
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
      if (match.id === "cfp-championship") setAskTiebreaker(true);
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
  // The tiebreaker can be entered or changed from the title game once a
  // champion is picked, until the Championship starts. The super admin makes
  // no picks, so has no tiebreaker.
  const canEditGuess =
    Boolean(
      scoreLabel && groupId && !readOnly && !locked && championshipMatchup(state),
    ) && state.championship.status === "upcoming";

  return (
    <div className="min-w-0">
      {score && scoreLabel && <ScoreSummary score={score} label={scoreLabel} />}
      {askTiebreaker && groupId && !readOnly && !locked && (
        <CfpTiebreakerModal
          state={state}
          groupId={groupId}
          bracketNumber={bracketNumber}
          newChampion={newChampion ?? undefined}
          onSaved={(saved) => {
            setState(saved);
            setNewChampion(null);
            setAskTiebreaker(false);
          }}
          onChampionSaved={(saved) => {
            setState(saved);
            setNewChampion(null);
          }}
          onClose={() => {
            setNewChampion(null);
            setAskTiebreaker(false);
          }}
        />
      )}
      {saveError && (
        <p role="alert" className="mb-4 text-sm font-semibold text-red-100">
          {saveError}
        </p>
      )}
      {locked && !readOnly && (
        <LockedNotice>
          Your picks are locked now that the playoff has started
        </LockedNotice>
      )}
      {readOnly || locked ? (
        <fieldset disabled className="min-w-0 [&_button]:pointer-events-none">
          <CfpBracketView
            state={state}
            onSelectTeam={() => {}}
          />
        </fieldset>
      ) : (
        <CfpBracketView
          state={state}
          onSelectTeam={handleSelectTeam}
          busy={saving}
          onEditGuess={canEditGuess ? () => setAskTiebreaker(true) : undefined}
        />
      )}
    </div>
  );
};
