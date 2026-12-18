import {
  CARD_H,
  CARD_W,
  LARGE_CARD_H,
  LARGE_CARD_W,
  LARGE_ROW_H,
  Match,
  ROW_H,
  Team,
} from "@/lib/types";
import Image from "next/image";
import React from "react";
import { getTeamLogoUrl } from "@/lib/team-logos";

// The point spread on a game that isn't over yet.
export function GameSpread({ match }: { match: Match }) {
  return match.spread && !match.actualWinner ? (
    <span className="shrink-0 font-semibold text-gray-500">{match.spread}</span>
  ) : null;
}

// A game that has started or has a result can't be picked any more.
export function isFinished(match: Match) {
  return match.status !== "upcoming" || match.actualWinner != null;
}

// The line above a game's teams: its winner once there is one, otherwise
// the live game state or kickoff time from the scoreboard.
export function GameStatus({ match }: { match: Match }) {
  if (match.actualWinner)
    return (
      <span className="min-w-0 truncate text-gray-500">
        Winner: {match.actualWinner.name}
      </span>
    );
  if (match.status === "live")
    return (
      <span className="flex min-w-0 items-center gap-1 font-bold text-red-600">
        <span
          aria-hidden
          className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-red-600"
        />
        <span className="truncate">Live{match.detail && ` · ${match.detail}`}</span>
      </span>
    );
  return match.detail ? (
    <span className="min-w-0 truncate text-gray-500">{match.detail}</span>
  ) : null;
}

export function pickedCorrectly(match: Match) {
  return (
    match.winner != null &&
    match.actualWinner != null &&
    match.winner.name === match.actualWinner.name
  );
}

// What to show for one of a game's two team slots: the user's pick, the
// team that actually played there, and how the pick turned out.
export function slotInfo(match: Match, i: number) {
  const team = match.teams[i];
  const pendingTeams = !team ? match.pendingTeams?.[i as 0 | 1] : undefined;
  const teamName =
    team?.name ??
    pendingTeams?.map((candidate) => candidate.name).join("/") ??
    "";
  // A team the user advanced here that was knocked out in an earlier game.
  const actualTeam = match.actualTeams?.[i];
  const isEliminated =
    team != null && actualTeam != null && actualTeam.name !== team.name;
  // Show the team that actually advanced, keeping the user's pick as a note.
  const shownTeam = isEliminated ? actualTeam : team;
  const shownName = isEliminated ? actualTeam.name : teamName;
  const isWinner = team != null && match.winner?.name === team.name;
  const isActualWinner =
    shownTeam != null && match.actualWinner?.name === shownTeam.name;
  const isCorrectPick = isWinner && isActualWinner;
  const isMissedPick =
    isWinner &&
    match.actualWinner != null &&
    match.actualWinner.name !== team.name;
  const logoUrl = shownTeam
    ? shownTeam.logo || getTeamLogoUrl(shownTeam.name)
    : undefined;
  return {
    team,
    pendingTeams,
    teamName,
    isEliminated,
    shownTeam,
    shownName,
    isWinner,
    isActualWinner,
    isCorrectPick,
    isStruck: isMissedPick || isEliminated,
    // Bold for the team that won: the real winner once there is one, the
    // team ahead while it's live, otherwise the user's pick.
    isLeading: match.actualWinner
      ? isActualWinner
      : match.status === "live"
        ? (match.score[i] ?? 0) > (match.score[1 - i] ?? 0)
        : isWinner,
    score: match.score[i],
    logoUrl,
  };
}

// The playoff bracket uses the large size; the basketball bracket the
// default one.
export const MatchCard = ({
  match,
  onSelectTeam,
  size = "default",
  width = size === "large" ? LARGE_CARD_W : CARD_W,
}: {
  match: Match;
  onSelectTeam: (match: Match, team: Team) => void;
  size?: "default" | "large";
  width?: number | string;
}) => {
  const finished = isFinished(match);
  const large = size === "large";
  const cardH = large ? LARGE_CARD_H : CARD_H;
  const rowH = large ? LARGE_ROW_H : ROW_H;
  const text = large ? "text-lg" : "text-sm";
  const logoSize = large ? 26 : 16;
  return (
    <div
      className={`pointer-events-auto shrink-0 flex flex-col justify-center bg-white rounded-lg shadow-md overflow-hidden ${pickedCorrectly(match) ? "ring-2 ring-green-600" : ""}`}
      style={{ width, height: cardH }}
    >
      {(match.actualWinner || match.detail || match.spread) && (
        <div
          className={`flex shrink-0 items-center justify-between gap-1 px-3 leading-3 ${large ? "text-xs" : "text-[8px]"}`}
          style={{ height: cardH - rowH * 2 - 2 }}
        >
          <GameStatus match={match} />
          <GameSpread match={match} />
        </div>
      )}
      {/* <div
        className="px-3 pt-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider"
        style={{ height: CARD_H - ROW_H * 2 }}
      >
        {match.status === "final"
          ? "Final"
          : match.status === "live"
            ? "Live"
            : ""}
      </div> */}
      {match.teams.map((_, i) => {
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
        } = slotInfo(match, i);
        return (
          <button
            key={i}
            title={
              isEliminated
                ? `${shownName} (your pick: ${teamName})`
                : teamName || undefined
            }
            onClick={() => team && !finished && onSelectTeam(match, team)}
            disabled={!team || finished}
            style={{ height: rowH, width: "100%" }}
            className={[
              "flex items-center gap-2 px-3 text-left transition-colors",
              i > 0 ? "border-t border-gray-100" : "",
              isCorrectPick
                ? "font-bold text-green-700"
                : isWinner
                    ? "font-bold text-gray-900"
                    : "text-gray-400",
              team && !isWinner && !finished
                ? "hover:bg-gray-50 cursor-pointer"
                : "",
              !team || finished ? "cursor-default" : "",
            ].join(" ")}
          >
            <span
              className={`${large ? "w-5 text-sm" : "w-4 text-[11px]"} shrink-0 ${isWinner ? "text-gray-500" : "text-gray-300"}`}
            >
              {shownTeam?.seed ?? pendingTeams?.[0]?.seed ?? ""}
            </span>
            {logoUrl && (
              <Image
                src={logoUrl}
                alt=""
                width={logoSize}
                height={logoSize}
                className="shrink-0 object-contain"
                style={{ width: logoSize, height: logoSize }}
              />
            )}
            <span
              className={`min-w-0 flex-1 ${pendingTeams ? "text-[10px] leading-3 whitespace-normal break-words text-gray-500" : `truncate ${text}`}`}
            >
              {shownName}
              {isEliminated && (
                <span className="ml-1 text-[9px] font-normal text-red-400 line-through">
                  {teamName}
                </span>
              )}
            </span>
            {isStruck ? (
              <span
                aria-label="Pick missed"
                className={`shrink-0 font-bold text-red-600 ${text}`}
              >
                ✕
              </span>
            ) : (
              isCorrectPick && (
                <span
                  aria-label="Correct pick"
                  className={`shrink-0 font-bold text-green-600 ${text}`}
                >
                  ✓
                </span>
              )
            )}
            {score != null && (
              <span
                className={`shrink-0 tabular-nums ${text} ${isLeading ? "font-bold text-gray-900" : "font-normal text-gray-400"}`}
              >
                {score}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
