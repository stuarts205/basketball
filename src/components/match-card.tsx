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
import Link from "next/link";
import { LocalTime } from "./local-time";
import React from "react";
import { getTeamLogoUrl } from "@/lib/team-logos";

// The point spread on a game that isn't over yet, or while it's live the
// down, distance and spot when known.
export function GameSpread({ match }: { match: Match }) {
  if (match.status === "live" && match.downDistance)
    return (
      <span className="shrink-0 font-bold text-gray-700">
        {match.downDistance}
      </span>
    );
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
        {/* The pulsing dot says it's live, leaving room for the clock. */}
        <span className="truncate">{match.detail || "Live"}</span>
      </span>
    );
  // Before kickoff, the kickoff time in the viewer's time zone once known.
  if (match.status === "upcoming" && match.kickoff)
    return (
      <span className="min-w-0 truncate text-gray-500">
        <LocalTime iso={match.kickoff} />
      </span>
    );
  return match.detail ? (
    <span className="min-w-0 truncate text-gray-500">{match.detail}</span>
  ) : null;
}

// Whether `team` has the ball in a live game.
export function hasBall(match: Match, team: Team | null | undefined) {
  return (
    match.status === "live" &&
    match.possession != null &&
    team?.name === match.possession
  );
}

// A little brown football, laces and all, by the team with the ball.
export function PossessionDot({ large = false }: { large?: boolean }) {
  return (
    <svg
      role="img"
      aria-label="Has the ball"
      viewBox="0 0 24 14"
      className={`shrink-0 text-amber-800 ${large ? "h-3 w-5" : "h-2 w-3"}`}
    >
      <title>Has the ball</title>
      <path d="M1 7 Q12 -4.5 23 7 Q12 18.5 1 7 Z" fill="currentColor" />
      <path
        d="M8 7 H16 M9.5 5.5 V8.5 M11.5 5.5 V8.5 M13.5 5.5 V8.5 M15 5.8 V8.2"
        stroke="white"
        strokeWidth={1.2}
        strokeLinecap="round"
      />
    </svg>
  );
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

// A link covering a game card, under its team buttons: clicking anywhere on
// the card but a team that can be picked opens `href`.
export function CardLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="absolute inset-0 cursor-pointer rounded-[inherit] hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-ball-500"
    />
  );
}

// The playoff bracket uses the large size; the basketball bracket the
// default one. With `href` the whole card is a link, apart from the teams
// that can still be picked.
export const MatchCard = ({
  match,
  onSelectTeam,
  size = "default",
  width = size === "large" ? LARGE_CARD_W : CARD_W,
  href,
}: {
  match: Match;
  onSelectTeam: (match: Match, team: Team) => void;
  size?: "default" | "large";
  width?: number | string;
  href?: string;
}) => {
  const finished = isFinished(match);
  const large = size === "large";
  const cardH = large ? LARGE_CARD_H : CARD_H;
  const rowH = large ? LARGE_ROW_H : ROW_H;
  const text = large ? "text-lg" : "text-sm";
  const logoSize = large ? 26 : 16;
  return (
    <div
      className={`pointer-events-auto shrink-0 flex flex-col justify-center bg-white rounded-lg shadow-md overflow-hidden ${href ? "relative" : ""} ${pickedCorrectly(match) ? "ring-2 ring-green-600" : ""}`}
      style={{ width, height: cardH }}
    >
      {href && <CardLink href={href} label="Game details" />}
      {(match.actualWinner || match.detail || match.spread) && (
        <div
          className={`flex shrink-0 items-center justify-between gap-1 px-3 leading-3 ${href ? "pointer-events-none relative" : ""} ${large ? "text-xs" : "text-[8px]"}`}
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
              // Above the card's link; a team that can't be picked lets
              // clicks through to it.
              href
                ? `relative ${!team || finished ? "pointer-events-none" : "cursor-pointer"}`
                : "",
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
            {hasBall(match, shownTeam) && <PossessionDot large={large} />}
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
