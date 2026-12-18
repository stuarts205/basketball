"use client";
import { CfpBracketState } from "@/lib/cfp-bracket";
import React, { useState } from "react";

// The playoff bracket's tiebreaker: the user's predicted Championship final
// score, asked for once they pick a champion. It decides ties for the most
// points on the leaderboard.

// The two teams in the user's title game, in bracket order, and their
// champion; null until a champion is picked.
export function championshipMatchup(state: CfpBracketState) {
  const [first, second] = state.championship.teams;
  const champion = state.picks?.["cfp-championship"];
  if (!first || !second || !champion) return null;
  return { teams: [first.name, second.name] as const, champion };
}

// With `newChampion`, the user is switching their champion: the scores start
// empty, and the new champion is saved together with the score, so
// cancelling leaves the old champion and score as they were.
function TiebreakerForm({
  state,
  groupId,
  bracketNumber,
  newChampion,
  onSaved,
  onChampionSaved,
  onCancel,
  autoFocus = false,
}: {
  state: CfpBracketState;
  groupId: string;
  bracketNumber: number;
  newChampion?: string;
  onSaved: (state: CfpBracketState) => void;
  // When the new champion saved but its score didn't.
  onChampionSaved?: (state: CfpBracketState) => void;
  // Shown as a "Later" or "Cancel" button when given.
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const matchup = championshipMatchup(state);
  // Each team's score, in bracket order; a saved guess gives the champion
  // the winning score.
  const [scores, setScores] = useState<[string, string]>(() => {
    const { tiebreaker } = state;
    if (!matchup || !tiebreaker || newChampion) return ["", ""];
    const scoreOf = (name: string) =>
      String(
        name === matchup.champion
          ? tiebreaker.winnerScore
          : tiebreaker.loserScore,
      );
    return [scoreOf(matchup.teams[0]), scoreOf(matchup.teams[1])];
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!matchup) return null;
  const { teams } = matchup;
  const champion = newChampion ?? matchup.champion;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (scores.some((score) => score === "")) {
      setError("Enter both scores");
      return;
    }
    const [first, second] = scores.map(Number);
    if (first === second) {
      setError("The Championship can't end in a tie");
      return;
    }
    const winnerIndex = first > second ? 0 : 1;
    if (teams[winnerIndex] !== champion) {
      setError(`${champion} is your champion, so needs the higher score`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (newChampion) {
        const picked = await fetch("/api/cfp/picks", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupId,
            bracket: bracketNumber,
            gameId: "cfp-championship",
            teamName: newChampion,
          }),
        });
        const body = await picked.json();
        if (!picked.ok)
          throw new Error(body.error ?? "Could not change your champion");
        onChampionSaved?.(body.state);
      }
      const response = await fetch("/api/cfp/picks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          bracket: bracketNumber,
          winnerScore: Math.max(first, second),
          loserScore: Math.min(first, second),
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error ?? "Could not save the tiebreaker");
      onSaved(body.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the tiebreaker");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-16 rounded border border-gray-300 px-2 py-1.5 text-center text-base font-bold tabular-nums text-gray-900 focus:border-ball-500 focus:outline-none focus:ring-2 focus:ring-ball-500/20";
  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3"
    >
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold text-gray-800"
      >
        {teams.map((name, index) => {
          const input = (
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={150}
              required
              autoFocus={autoFocus && index === 0}
              value={scores[index]}
              onChange={(event) => {
                const next = [...scores] as [string, string];
                next[index] = event.target.value;
                setScores(next);
              }}
              disabled={saving}
              aria-label={`${name} score`}
              className={inputClass}
            />
          );
          const label = <span className="min-w-0 truncate">{name}</span>;
          return (
            <React.Fragment key={name}>
              {index === 1 && (
                <span aria-hidden className="text-gray-400">
                  –
                </span>
              )}
              <label className="flex items-center gap-2">
                {index === 0 ? (
                  <>
                    {label}
                    {input}
                  </>
                ) : (
                  <>
                    {input}
                    {label}
                  </>
                )}
              </label>
            </React.Fragment>
          );
        })}
      </div>
      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {state.tiebreaker || newChampion ? "Cancel" : "Later"}
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-ball-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-ball-600 disabled:cursor-wait disabled:opacity-50"
        >
          {saving ? "Saving..." : state.tiebreaker ? "Update score" : "Save score"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}

// Opens after the first champion pick, when the user picks a different
// champion (`newChampion`, saved only with its score), and from the title
// game's tiebreaker button. "Later" leaves that button marked required.
export function CfpTiebreakerModal({
  state,
  groupId,
  bracketNumber,
  newChampion,
  onSaved,
  onChampionSaved,
  onClose,
}: {
  state: CfpBracketState;
  groupId: string;
  bracketNumber: number;
  newChampion?: string;
  onSaved: (state: CfpBracketState) => void;
  onChampionSaved?: (state: CfpBracketState) => void;
  onClose: () => void;
}) {
  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tiebreaker-title"
        className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg"
      >
        <h2 id="tiebreaker-title" className="mb-1 text-2xl font-bold text-gray-800">
          Predict the final score
        </h2>
        <p className="mb-5 text-sm text-gray-500">
          Your tiebreaker: if you tie for the most points, the closest guess
          at the Championship final score wins. It&apos;s required to finish
          your bracket.
        </p>
        <TiebreakerForm
          state={state}
          groupId={groupId}
          bracketNumber={bracketNumber}
          newChampion={newChampion}
          onSaved={onSaved}
          onChampionSaved={onChampionSaved}
          onCancel={onClose}
          autoFocus
        />
      </div>
    </div>
  );
}
