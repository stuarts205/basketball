import { PencilIcon } from "@/lib/icons";
import { Match, Team } from "@/lib/types";
import Image from "next/image";
import React from "react";
import {
  GameSpread,
  GameStatus,
  isFinished,
  pickedCorrectly,
  slotInfo,
} from "./match-card";

// The user's tiebreaker: their champion and predicted final score.
export type ChampionshipGuess = {
  champion: string;
  winnerScore: number;
  loserScore: number;
};

// The title game, drawn larger than the other games: each team gets a panel
// with a big logo, and the scores face each other in the middle. With the
// user's tiebreaker, each team's predicted score shows there until the real
// one replaces it. Clicking a team's logo or name picks it;
// with `onEditGuess`, a button under the teams enters or changes the guess.
// `large` is the playoff bracket's bigger size.
export const ChampionshipCard = ({
  match,
  onSelectTeam,
  width,
  guess,
  onEditGuess,
  large = false,
}: {
  match: Match;
  onSelectTeam: (match: Match, team: Team) => void;
  width: number | string;
  guess?: ChampionshipGuess;
  onEditGuess?: () => void;
  large?: boolean;
}) => {
  const finished = isFinished(match);
  const showScoreLabel =
    guess != null || match.score.some((score) => score != null);
  return (
    <div
      className={`pointer-events-auto rounded-xl bg-white px-4 pb-4 pt-3 text-center shadow-lg ${pickedCorrectly(match) ? "ring-2 ring-green-600" : ""}`}
      style={{ width }}
    >
      <h2
        className={`${large ? "text-3xl" : "text-2xl"} font-black uppercase tracking-tight text-gray-900`}
      >
        Championship Game
      </h2>
      <p
        className={`mb-3 flex justify-center font-bold text-gray-500 ${large ? "h-5 text-sm" : "h-4 text-xs"}`}
      >
        {match.actualWinner ? (
          "Final"
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <GameStatus match={match} />
            {match.spread && <span aria-hidden>·</span>}
            <GameSpread match={match} />
          </span>
        )}
      </p>
      <div className="relative flex overflow-hidden rounded-lg border border-gray-200">
        {[0, 1].map((i) => (
          <TeamPanel
            key={i}
            match={match}
            index={i}
            finished={finished}
            onSelectTeam={onSelectTeam}
            guess={guess}
            showScoreLabel={showScoreLabel}
            large={large}
          />
        ))}
        {/* One label for both scores, centered between them. */}
        {showScoreLabel && (
          <span
            className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 font-bold uppercase leading-none tracking-wide text-gray-400 ${large ? "text-xs" : "text-[10px]"}`}
          >
            Score
          </span>
        )}
      </div>
      {onEditGuess && (
        <button
          type="button"
          onClick={onEditGuess}
          className={`mt-3 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-bold shadow-sm transition-colors ${large ? "text-sm" : "text-xs"} ${guess ? "border-2 border-ball-500 bg-white text-ball-600 hover:border-black hover:bg-black hover:text-white" : "bg-amber-100 text-amber-800 ring-1 ring-amber-300 hover:bg-amber-200"}`}
        >
          {guess && <PencilIcon />}
          {guess ? "Edit tie breaker score" : "Enter tie breaker score (required)"}
        </button>
      )}
    </div>
  );
};

function TeamPanel({
  match,
  index,
  finished,
  onSelectTeam,
  guess,
  showScoreLabel,
  large,
}: {
  match: Match;
  index: number;
  finished: boolean;
  onSelectTeam: (match: Match, team: Team) => void;
  guess?: ChampionshipGuess;
  // The bar between the teams stops above the "Score" label when it shows.
  showScoreLabel: boolean;
  large: boolean;
}) {
  const {
    team,
    pendingTeams,
    teamName,
    isEliminated,
    shownTeam,
    shownName,
    isWinner,
    isCorrectPick,
    isStruck,
    isLeading,
    score,
    logoUrl,
  } = slotInfo(match, index);
  const left = index === 0;
  const logoSize = large ? 56 : 48;
  const scoreText = large ? "text-4xl" : "text-3xl";
  // The score the user predicted for the team they put in this slot.
  const guessed =
    guess && team
      ? team.name === guess.champion
        ? guess.winnerScore
        : guess.loserScore
      : null;
  const scoreEl =
    score != null ? (
      <span
        className={`shrink-0 ${scoreText} font-black tabular-nums ${isLeading ? "text-gray-900" : "text-gray-400"}`}
      >
        {score}
      </span>
    ) : (
      guessed != null && (
        <span
          className={`shrink-0 ${scoreText} font-black tabular-nums text-ball-500/70`}
          title="Your tiebreaker guess"
        >
          {guessed}
        </span>
      )
    );
  return (
    <div
      className={[
        "relative flex min-w-0 flex-1 items-center gap-2 px-3 py-3",
        left ? "" : "flex-row-reverse",
        isLeading ? "bg-white" : "bg-gray-50",
      ].join(" ")}
    >
      {/* The winning side's inner edge is marked, like the bar between the
          two scores. */}
      {isLeading && (
        <span
          aria-hidden
          className={`absolute top-0 w-1 bg-ball-500 ${showScoreLabel ? (large ? "bottom-6" : "bottom-5") : "bottom-0"} ${left ? "right-0" : "left-0"}`}
        />
      )}
      {/* Only the logo and name pick the team. */}
      <button
        type="button"
        title={
          isEliminated
            ? `${shownName} (your pick: ${teamName})`
            : teamName || undefined
        }
        onClick={() => team && !finished && onSelectTeam(match, team)}
        disabled={!team || finished}
        className={[
          "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-1 py-1 transition-colors",
          team && !isWinner && !finished
            ? "cursor-pointer hover:bg-gray-100"
            : "cursor-default",
        ].join(" ")}
      >
        {logoUrl ? (
          <Image
            src={logoUrl}
            alt=""
            width={logoSize}
            height={logoSize}
            className="object-contain"
            style={{ width: logoSize, height: logoSize }}
          />
        ) : (
          <span
            aria-hidden
            className="rounded-full bg-gray-100"
            style={{ width: logoSize, height: logoSize }}
          />
        )}
        <span
          className={`flex min-h-5 max-w-full items-baseline gap-1 ${large ? "text-base" : "text-sm"} ${isCorrectPick ? "font-bold text-green-700" : isLeading ? "font-bold text-gray-900" : "font-semibold text-gray-500"}`}
        >
          <span
            className={`${large ? "text-xs" : "text-[11px]"} font-normal text-gray-400`}
          >
            {shownTeam?.seed ?? pendingTeams?.[0]?.seed ?? ""}
          </span>
          {/* Wraps rather than cutting the name off on narrow screens. */}
          <span className="min-w-0 wrap-break-word">{shownName}</span>
          {isStruck ? (
            <span aria-label="Pick missed" className="font-bold text-red-600">
              ✕
            </span>
          ) : (
            isCorrectPick && (
              <span aria-label="Correct pick" className="font-bold text-green-600">
                ✓
              </span>
            )
          )}
        </span>
        {isEliminated && (
          <span className="max-w-full truncate text-[10px] text-red-400 line-through">
            {teamName}
          </span>
        )}
      </button>
      {scoreEl}
    </div>
  );
}
