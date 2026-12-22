"use client";
import { CfpBracketState, allCfpMatches } from "@/lib/cfp-bracket";
import {
  BRACKET_LINE_CLASS,
  BRACKET_LINE_COLOR,
  LARGE_CARD_H as CARD_H,
  LARGE_CARD_W as MIN_CARD_W,
  LARGE_ROW_H as ROW_H,
  Match,
  Team,
} from "@/lib/types";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChampionCard } from "./champion-card";
import { ChampionshipCard, ChampionshipGuess } from "./championship-card";
import { MatchCard } from "./match-card";

// Desktop layout, in unscaled pixels, sized for the large game cards. They
// and the title game are as wide as the longest team name needs (see
// measureWidths). Columns from the left
// edge: First Round, Quarterfinals, Semifinals, then the title game in the
// middle and the same columns mirrored on the right.
const GAP = 32;
const MIN_CHAMP_W = 360;
const LABEL_H = 40;
// Distance between the two Quarterfinals on one side.
const QUARTER_H = 200;
// Room above the first Quarterfinal for the First Round game beside it,
// which sits higher.
const QF_TOP = LABEL_H + 40;
// The middle of a card's top and bottom team rows.
const TOP_SLOT = CARD_H / 2 - ROW_H / 2;
const BOTTOM_SLOT = CARD_H / 2 + ROW_H / 2;
const qfTop = (index: number) => QF_TOP + index * QUARTER_H;
// A First Round game sits level with the Quarterfinal slot it feeds.
const r1Top = (index: number) => qfTop(index) + TOP_SLOT - CARD_H / 2;
const SF_CENTER = (qfTop(0) + qfTop(1) + CARD_H) / 2;
const SF_TOP = SF_CENTER - CARD_H / 2;
const HEIGHT = qfTop(1) + CARD_H + 24;
// Space between the title game and the champion under it, and below that.
const UNDER_TITLE_GAP = 24;

const ROUND_LABELS = ["First Round", "Quarterfinals", "Semifinals"];

// Everything in a large card's team row besides the name: side padding, the
// seed, the logo, the gaps between them, a score and a pick's ✓ or ✕.
const ROW_EXTRAS_W = 145;
// Everything in one of the title game's two team panels besides the name:
// padding, the seed, a pick's ✓ or ✕, the gaps and a two-digit score.
const CHAMP_PANEL_EXTRAS_W = 135;
// The title game card's own padding and border, around its two panels.
const CHAMP_FRAME_W = 34;

// The narrowest game cards and title game that show every team's full name
// in bold, measured in the page's font: the game cards at 18px, never
// narrower than MIN_CARD_W, and the title game's two side-by-side panels at
// 16px, never narrower than MIN_CHAMP_W.
// `header` is the narrowest card whose line above the teams shows in full:
// its two sides at 12px, the card's side padding, the gap between them and a
// live game's dot.
function measureWidths(names: string[], headers: [string, string][]) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return { card: MIN_CARD_W, champ: MIN_CHAMP_W, header: 0 };
  const fontFamily = getComputedStyle(document.body).fontFamily;
  const width = (text: string, size: number) => {
    context.font = `700 ${size}px ${fontFamily}`;
    return context.measureText(text).width;
  };
  const longest = (size: number) =>
    Math.max(0, ...names.map((name) => width(name, size)));
  return {
    card: Math.max(MIN_CARD_W, Math.ceil(ROW_EXTRAS_W + longest(18))),
    champ: Math.max(
      MIN_CHAMP_W,
      Math.ceil(2 * (CHAMP_PANEL_EXTRAS_W + longest(16)) + CHAMP_FRAME_W),
    ),
    header: Math.ceil(
      Math.max(
        0,
        ...headers.map(
          ([left, right]) =>
            HEADER_EXTRAS_W + width(left, 12) + width(right, 12),
        ),
      ),
    ),
  };
}

// Around the two sides of a card's line above the teams: 12px padding each
// side, the gap between them and a live game's dot with its gap.
const HEADER_EXTRAS_W = 24 + 8 + 10;

// What each game card's line above the teams shows, as in GameStatus and
// GameSpread: the winner, the clock or the kickoff in the viewer's time zone
// on the left, the down and distance or the spread on the right.
function cardHeaders(state: CfpBracketState): [string, string][] {
  const kickoff = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  return allCfpMatches(state).map((match) => [
    match.actualWinner
      ? `Winner: ${match.actualWinner.name}`
      : match.status === "upcoming" && match.kickoff
        ? kickoff(match.kickoff)
        : (match.detail ?? ""),
    match.status === "live" && match.downDistance
      ? match.downDistance
      : !match.actualWinner
        ? (match.spread ?? "")
        : "",
  ]);
}

// The game card and title game widths that fit every team's name, measured
// once the page's font has loaded; null until then, so a bracket can stay
// hidden rather than show at the wrong width. Picks move teams between
// games but never change the names, so picking doesn't measure again.
function useMeasuredWidths(state: CfpBracketState) {
  const [measured, setMeasured] = useState<ReturnType<
    typeof measureWidths
  > | null>(null);
  const teamNames = [
    ...new Set(
      allCfpMatches(state).flatMap((match) =>
        match.teams.flatMap((team) => (team ? [team.name] : [])),
      ),
    ),
  ]
    .sort()
    .join("\n");
  const headers = JSON.stringify(cardHeaders(state));
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled)
        setMeasured(measureWidths(teamNames.split("\n"), JSON.parse(headers)));
    });
    return () => {
      cancelled = true;
    };
  }, [teamNames, headers]);
  return measured;
}

type SelectTeam = (match: Match, team: Team) => void;

// A game card opens that game's details page once the game is on the
// scoreboard: it has a kickoff time, has started or is over.
const gameHref = (match: Match) =>
  match.detail || match.status !== "upcoming" || match.actualWinner
    ? `/cfp/game/${match.id}`
    : undefined;

// `onEditGuess` lets the user enter or change their tiebreaker from the
// title game.
export const CfpBracketView = ({
  state,
  onSelectTeam,
  busy = false,
  onEditGuess,
}: {
  state: CfpBracketState;
  onSelectTeam: SelectTeam;
  busy?: boolean;
  onEditGuess?: () => void;
}) => (
  // On desktop the whole field is drawn behind the bracket, as wide as it:
  // the section is at least a field's height for its width, with the
  // bracket centered in it.
  <fieldset
    disabled={busy}
    aria-busy={busy}
    className="min-w-0 py-4 lg:flex lg:aspect-1200/533 lg:flex-col lg:justify-center lg:bg-field-markings lg:p-8"
  >
    <MobileBracket
      state={state}
      onSelectTeam={onSelectTeam}
      onEditGuess={onEditGuess}
    />
    <DesktopBracket
      state={state}
      onSelectTeam={onSelectTeam}
      onEditGuess={onEditGuess}
    />
  </fieldset>
);

// The user's tiebreaker for the title game, once they've picked a champion
// and guessed the score.
function championshipGuess(
  state: CfpBracketState,
): ChampionshipGuess | undefined {
  const champion = state.picks?.["cfp-championship"];
  return champion && state.tiebreaker
    ? { champion, ...state.tiebreaker }
    : undefined;
}

function RoundLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-full bg-sideline-900/85 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-white shadow-sm">
      {children}
    </span>
  );
}

// Phone layout, in pixels: every round in one bracket running left to right,
// First Round through the title game, scrolled sideways. Its cards are as
// wide as their longest name or line above the teams needs (see
// useMeasuredWidths), so nothing is cut off.
const M_GAP = 24;
// Distance between one Quarterfinal and the next.
const M_QUARTER_H = CARD_H + 24;
const mQfTop = (index: number) => QF_TOP + index * M_QUARTER_H;
// A First Round game sits level with the Quarterfinal slot it feeds.
const mR1Top = (index: number) => mQfTop(index) + TOP_SLOT - CARD_H / 2;
// Each Semifinal sits midway between the two Quarterfinals feeding it.
const mSfCenter = (index: number) =>
  (mQfTop(2 * index) + mQfTop(2 * index + 1) + CARD_H) / 2;
const M_TITLE_CENTER = (mSfCenter(0) + mSfCenter(1)) / 2;
const M_HEIGHT = mQfTop(3) + CARD_H + 24;
const M_ROUND_LABELS = [...ROUND_LABELS, "Championship"];

// Phones: the whole bracket left to right, scrolled sideways.
function MobileBracket({
  state,
  onSelectTeam,
  onEditGuess,
}: {
  state: CfpBracketState;
  onSelectTeam: SelectTeam;
  onEditGuess?: () => void;
}) {
  const titleRef = useRef<HTMLDivElement>(null);
  const underTitleRef = useRef<HTMLDivElement>(null);
  // How far the title game and the champion under it reach down, which can
  // grow the bracket.
  const [titleBottom, setTitleBottom] = useState(0);
  const champion = state.championship.winner;
  const hasChampion = champion != null;
  const measured = useMeasuredWidths(state);
  const cardW = Math.max(
    measured?.card ?? MIN_CARD_W,
    measured?.header ?? 0,
  );
  const champW = measured?.champ ?? MIN_CHAMP_W;
  const column = cardW + M_GAP;
  const titleLeft = 3 * column;
  const totalW = titleLeft + champW;

  useLayoutEffect(() => {
    const title = titleRef.current;
    const under = underTitleRef.current;
    if (!title) return;
    const update = () =>
      setTitleBottom(
        M_TITLE_CENTER +
          title.offsetHeight / 2 +
          (under ? UNDER_TITLE_GAP + under.offsetHeight : 0),
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(title);
    if (under) observer.observe(under);
    return () => observer.disconnect();
  }, [hasChampion]);

  const height = Math.max(M_HEIGHT, titleBottom + UNDER_TITLE_GAP);
  const columnX = (index: number) => index * column;
  const outX = (index: number) => columnX(index) + cardW;
  const lines: string[] = [];
  const placed: { match: Match; left: number; top: number }[] = [];
  state.quarters.forEach((quarter, index) => {
    placed.push(
      { match: quarter.firstRound, left: columnX(0), top: mR1Top(index) },
      { match: quarter.quarterfinal, left: columnX(1), top: mQfTop(index) },
    );
    // First Round winner straight across into the Quarterfinal's top slot.
    const slotY = mQfTop(index) + TOP_SLOT;
    lines.push(`M ${outX(0)} ${slotY} H ${columnX(1)}`);
    // Quarterfinal winner into its slot in the Semifinal.
    const semi = Math.floor(index / 2);
    const fromY = mQfTop(index) + CARD_H / 2;
    const toY =
      mSfCenter(semi) - CARD_H / 2 + (index % 2 === 0 ? TOP_SLOT : BOTTOM_SLOT);
    const midX = outX(1) + M_GAP / 2;
    lines.push(`M ${outX(1)} ${fromY} H ${midX} V ${toY} H ${columnX(2)}`);
  });
  state.semifinals.forEach((match, index) => {
    placed.push({
      match,
      left: columnX(2),
      top: mSfCenter(index) - CARD_H / 2,
    });
    // Semifinal winner into the title game.
    const midX = outX(2) + M_GAP / 2;
    lines.push(
      `M ${outX(2)} ${mSfCenter(index)} H ${midX} V ${M_TITLE_CENTER} H ${titleLeft}`,
    );
  });

  return (
    <div
      className={`overflow-x-auto lg:hidden ${measured === null ? "invisible" : ""}`}
    >
      <div className="relative" style={{ width: totalW, height }}>
        {M_ROUND_LABELS.map((label, index) => (
          <div
            key={label}
            className="absolute top-0 text-center"
            style={{
              left: columnX(index),
              width: index === 3 ? champW : cardW,
            }}
          >
            <RoundLabel>{label}</RoundLabel>
          </div>
        ))}
        <svg
          className={`pointer-events-none absolute inset-0 overflow-visible ${BRACKET_LINE_CLASS}`}
          width={totalW}
          height={height}
          aria-hidden="true"
        >
          {lines.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke={BRACKET_LINE_COLOR}
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
          ))}
        </svg>
        {placed.map(({ match, left, top }) => (
          <div key={match.id} className="absolute" style={{ left, top }}>
            <MatchCard
              match={match}
              onSelectTeam={onSelectTeam}
              href={gameHref(match)}
              size="large"
              width={cardW}
            />
          </div>
        ))}
        {/* The title game is centered between the Semifinals, with the
            champion just below it. */}
        <div
          ref={titleRef}
          className="absolute"
          style={{
            left: titleLeft,
            top: M_TITLE_CENTER,
            width: champW,
            transform: "translateY(-50%)",
          }}
        >
          <ChampionshipCard
            match={state.championship}
            onSelectTeam={onSelectTeam}
            href={gameHref(state.championship)}
            width={champW}
            guess={championshipGuess(state)}
            onEditGuess={onEditGuess}
            large
          />
          {champion && (
            <div
              ref={underTitleRef}
              className="absolute left-0 top-full flex w-full justify-center"
              style={{ marginTop: UNDER_TITLE_GAP }}
            >
              <ChampionCard team={champion} large />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Desktop: the CBS layout, scaled down to fit the page when it's narrower.
function DesktopBracket({
  state,
  onSelectTeam,
  onEditGuess,
}: {
  state: CfpBracketState;
  onSelectTeam: SelectTeam;
  onEditGuess?: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const underTitleRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  // Unscaled heights of the title game and of the champion under it, which
  // grow the bracket downward.
  const [titleH, setTitleH] = useState(0);
  const [underTitleH, setUnderTitleH] = useState(0);
  const measured = useMeasuredWidths(state);
  const CARD_W = measured?.card ?? MIN_CARD_W;
  const CHAMP_W = measured?.champ ?? MIN_CHAMP_W;
  const COLUMN = CARD_W + GAP;
  const WIDTH = 6 * COLUMN + CHAMP_W;
  const champion = state.championship.winner;
  const hasChampion = champion != null;
  const height = hasChampion
    ? Math.max(
        HEIGHT,
        SF_CENTER + titleH / 2 + UNDER_TITLE_GAP + underTitleH + UNDER_TITLE_GAP,
      )
    : HEIGHT;

  useLayoutEffect(() => {
    const title = titleRef.current;
    const under = underTitleRef.current;
    if (!title) return;
    // offsetHeight ignores the scale transform.
    const update = () => {
      setTitleH(title.offsetHeight);
      setUnderTitleH(under?.offsetHeight ?? 0);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(title);
    if (under) observer.observe(under);
    return () => observer.disconnect();
  }, [hasChampion]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () =>
      setScale(Math.min(1, viewport.clientWidth / WIDTH) || 1);
    update();
    // The viewport also changes width when the sidebar opens or closes.
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [WIDTH]);

  // x of a column's left edge, counted from the outside of either side.
  const columnX = (column: number, right: boolean) =>
    right ? WIDTH - column * COLUMN - CARD_W : column * COLUMN;
  const champLeft = 3 * COLUMN;

  const lines: string[] = [];
  const placed: { match: Match; left: number; top: number }[] = [];
  [false, true].forEach((right) => {
    const side = right ? state.quarters.slice(2) : state.quarters.slice(0, 2);
    // Lines leave a card on its inner edge and enter the next on its outer.
    const outX = (column: number) =>
      right ? columnX(column, true) : columnX(column, false) + CARD_W;
    const inX = (column: number) =>
      right ? columnX(column, true) + CARD_W : columnX(column, false);
    const step = right ? -GAP / 2 : GAP / 2;
    side.forEach((quarter, index) => {
      placed.push(
        { match: quarter.firstRound, left: columnX(0, right), top: r1Top(index) },
        { match: quarter.quarterfinal, left: columnX(1, right), top: qfTop(index) },
      );
      // First Round winner straight across into the Quarterfinal's top slot.
      const slotY = qfTop(index) + TOP_SLOT;
      lines.push(`M ${outX(0)} ${slotY} H ${inX(1)}`);
      // Quarterfinal winner into its slot in the Semifinal.
      const fromY = qfTop(index) + CARD_H / 2;
      const toY = SF_TOP + (index === 0 ? TOP_SLOT : BOTTOM_SLOT);
      const midX = outX(1) + step;
      lines.push(`M ${outX(1)} ${fromY} H ${midX} V ${toY} H ${inX(2)}`);
    });
    placed.push({
      match: state.semifinals[right ? 1 : 0],
      left: columnX(2, right),
      top: SF_TOP,
    });
    // Semifinal winner into the title game.
    lines.push(
      `M ${outX(2)} ${SF_CENTER} H ${right ? champLeft + CHAMP_W : champLeft}`,
    );
  });

  return (
    <div
      ref={viewportRef}
      className={`relative hidden w-full overflow-hidden lg:block ${measured === null ? "invisible" : ""}`}
      style={{ height: height * scale }}
    >
      <div
        className="absolute left-1/2 top-0"
        style={{
          width: WIDTH,
          height,
          transform: `translateX(-50%) scale(${scale})`,
          transformOrigin: "top center",
        }}
      >
        {[false, true].flatMap((right) =>
          ROUND_LABELS.map((label, column) => (
            <div
              key={`${right}-${label}`}
              className="absolute top-0 text-center"
              style={{ left: columnX(column, right), width: CARD_W }}
            >
              <RoundLabel>{label}</RoundLabel>
            </div>
          )),
        )}
        <svg
          className={`pointer-events-none absolute inset-0 overflow-visible ${BRACKET_LINE_CLASS}`}
          width={WIDTH}
          height={height}
          aria-hidden="true"
        >
          {lines.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke={BRACKET_LINE_COLOR}
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
          ))}
        </svg>
        {placed.map(({ match, left, top }) => (
          <div key={match.id} className="absolute" style={{ left, top }}>
            <MatchCard
              match={match}
              onSelectTeam={onSelectTeam}
              href={gameHref(match)}
              size="large"
              width={CARD_W}
            />
          </div>
        ))}
        {/* The title game is centered on the Semifinal lines, with the
            champion just below it. */}
        <div
          ref={titleRef}
          className="absolute"
          style={{
            left: champLeft,
            top: SF_CENTER,
            width: CHAMP_W,
            transform: "translateY(-50%)",
          }}
        >
          <ChampionshipCard
            match={state.championship}
            onSelectTeam={onSelectTeam}
            href={gameHref(state.championship)}
            width={CHAMP_W}
            guess={championshipGuess(state)}
            onEditGuess={onEditGuess}
            large
          />
          {champion && (
            <div
              ref={underTitleRef}
              className="absolute left-0 top-full flex w-full justify-center"
              style={{ marginTop: UNDER_TITLE_GAP }}
            >
              <ChampionCard team={champion} large />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
