"use client";
import { CfpBracketState } from "@/lib/cfp-bracket";
import React, { useState } from "react";

// The playoff bracket's tiebreaker: the user's predicted Championship final
// score, asked for once they pick a champion. It decides ties for the most
// points on the leaderboard.

// The picked champion and the team they'd beat, or null before a champion
// is picked.
export function championshipPick(state: CfpBracketState) {
  const champion = state.picks?.["cfp-championship"];
  if (!champion) return null;
  const opponent = state.championship.teams.find(
    (team) => team && team.name !== champion,
  );
  return { champion, opponent: opponent?.name ?? "Opponent" };
}

function TiebreakerForm({
  state,
  groupId,
  bracketNumber,
  onSaved,
  onCancel,
  autoFocus = false,
}: {
  state: CfpBracketState;
  groupId: string;
  bracketNumber: number;
  onSaved: (state: CfpBracketState) => void;
  // Shown as a "Later" button when given.
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const pick = championshipPick(state);
  const [winnerScore, setWinnerScore] = useState(
    state.tiebreaker ? String(state.tiebreaker.winnerScore) : "",
  );
  const [loserScore, setLoserScore] = useState(
    state.tiebreaker ? String(state.tiebreaker.loserScore) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!pick) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const winner = Number(winnerScore);
    const loser = Number(loserScore);
    if (winnerScore === "" || loserScore === "") {
      setError("Enter both scores");
      return;
    }
    if (winner <= loser) {
      setError(`${pick!.champion} needs the higher score`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/cfp/picks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          bracket: bracketNumber,
          winnerScore: winner,
          loserScore: loser,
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold text-gray-800">
        <label className="flex items-center gap-2">
          <span className="min-w-0 truncate">{pick.champion}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={150}
            required
            autoFocus={autoFocus}
            value={winnerScore}
            onChange={(event) => setWinnerScore(event.target.value)}
            disabled={saving}
            aria-label={`${pick.champion} score`}
            className={inputClass}
          />
        </label>
        <span aria-hidden className="text-gray-400">
          –
        </span>
        <label className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={150}
            required
            value={loserScore}
            onChange={(event) => setLoserScore(event.target.value)}
            disabled={saving}
            aria-label={`${pick.opponent} score`}
            className={inputClass}
          />
          <span className="min-w-0 truncate">{pick.opponent}</span>
        </label>
      </div>
      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Later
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

// Above the bracket once a champion is picked: the saved guess, or a form
// marked required until it's filled in. Read-only brackets just show it.
export function CfpTiebreakerPanel({
  state,
  groupId,
  bracketNumber,
  readOnly,
  onSaved,
}: {
  state: CfpBracketState;
  groupId: string | null;
  bracketNumber: number;
  readOnly: boolean;
  onSaved: (state: CfpBracketState) => void;
}) {
  const [editing, setEditing] = useState(false);
  const pick = championshipPick(state);
  if (!pick) return null;
  const { tiebreaker } = state;
  const missing = !tiebreaker;

  return (
    <section
      aria-label="Tiebreaker"
      className={`mb-6 rounded-lg border bg-white p-4 shadow-md ${missing && !readOnly ? "border-amber-400 ring-2 ring-amber-300" : "border-gray-200"}`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-widest text-gray-500">
          Tiebreaker
        </span>
        {missing && !readOnly && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Required
          </span>
        )}
        <span className="text-sm text-gray-500">
          Championship final score, used if points are tied
        </span>
      </div>
      {readOnly || (tiebreaker && !editing) || !groupId ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-base font-bold tabular-nums text-gray-900">
            {tiebreaker
              ? `${pick.champion} ${tiebreaker.winnerScore} – ${tiebreaker.loserScore} ${pick.opponent}`
              : "No final score entered"}
          </p>
          {!readOnly && groupId && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded border border-gray-300 px-3 py-1 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Edit
            </button>
          )}
        </div>
      ) : (
        <TiebreakerForm
          // A new champion pick starts the form over.
          key={pick.champion}
          state={state}
          groupId={groupId}
          bracketNumber={bracketNumber}
          onSaved={(saved) => {
            setEditing(false);
            onSaved(saved);
          }}
          onCancel={tiebreaker ? () => setEditing(false) : undefined}
        />
      )}
    </section>
  );
}

// Opens right after a champion is picked without a tiebreaker, so it's
// filled in while the pick is fresh. "Later" leaves the required panel.
export function CfpTiebreakerModal({
  state,
  groupId,
  bracketNumber,
  onSaved,
  onClose,
}: {
  state: CfpBracketState;
  groupId: string;
  bracketNumber: number;
  onSaved: (state: CfpBracketState) => void;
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
          onSaved={onSaved}
          onCancel={onClose}
          autoFocus
        />
      </div>
    </div>
  );
}
