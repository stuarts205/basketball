import Image from "next/image";
import { CfpGameDetails, CfpGamePlay, CfpGameSituation } from "@/lib/cfp-game";
import { getTeamLogoUrl } from "@/lib/team-logos";
import { Team } from "@/lib/types";
import { LocalTime } from "./local-time";
import { PossessionDot, hasBall } from "./match-card";

// The body of a playoff game's details page (/cfp/game/[gameId]): the score,
// while live the game situation, the scoring by quarter, game info and, once
// it's over, the recap.
export function CfpGameDetailsView({ details }: { details: CfpGameDetails }) {
  const { match, round, scoreboard } = details;
  const teams = match.actualTeams ?? match.teams;
  const names = teams.map((team) => team?.name ?? "TBD");
  return (
    <div className="flex flex-col gap-4">
      <Scoreboard details={details} teams={teams} />
      {match.status === "live" && scoreboard?.situation && (
        <Situation
          // The latest plays list below already starts with the last play.
          situation={
            scoreboard.plays?.length
              ? { ...scoreboard.situation, lastPlay: undefined }
              : scoreboard.situation
          }
          names={names}
          timeouts={scoreboard.sides.map((side) => side.timeouts)}
        />
      )}
      {scoreboard && scoreboard.sides[0].linescores.length > 0 && (
        <LineScore
          names={names}
          sides={scoreboard.sides}
          totals={match.score}
        />
      )}
      {scoreboard?.plays && scoreboard.plays.length > 0 && (
        <LastPlays plays={scoreboard.plays} names={names} />
      )}
      <Panel title="Game info">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Info label="Round">{round}</Info>
          {scoreboard && (
            <Info label="Kickoff">
              <LocalTime iso={scoreboard.kickoff} />
            </Info>
          )}
          {scoreboard?.venue && <Info label="Venue">{scoreboard.venue}</Info>}
          {scoreboard && scoreboard.tv.length > 0 && (
            <Info label="TV">{scoreboard.tv.join(", ")}</Info>
          )}
          {match.spread && <Info label="Spread">{match.spread}</Info>}
          {scoreboard?.attendance && (
            <Info label="Attendance">
              {scoreboard.attendance.toLocaleString("en-US")}
            </Info>
          )}
        </dl>
        {!scoreboard && (
          <p className="mt-3 text-sm text-gray-500">
            {teams[0] && teams[1]
              ? "More details will show once the game is on the scoreboard."
              : "More details will show once both teams are known."}
          </p>
        )}
      </Panel>
      {scoreboard?.recap && (
        <Panel title="Recap">
          <p className="text-sm leading-relaxed text-gray-700">
            {scoreboard.recap}
          </p>
        </Panel>
      )}
    </div>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl bg-white p-4 shadow-lg sm:p-5">
      <h2 className="mb-3 text-sm font-black uppercase tracking-wide text-gray-900">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Info({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="font-semibold text-gray-900">{children}</dd>
    </div>
  );
}

// The two teams facing each other with the score, or the game's status
// between them before kickoff.
function Scoreboard({
  details: { match, scoreboard },
  teams,
}: {
  details: CfpGameDetails;
  teams: [Team | null, Team | null];
}) {
  // Before kickoff, the kickoff time in the viewer's time zone.
  const status = match.actualWinner ? (
    (scoreboard?.statusDetail ?? "Final")
  ) : match.status === "live" ? (
    (match.detail ?? "Live")
  ) : scoreboard ? (
    <LocalTime iso={scoreboard.kickoff} />
  ) : (
    (match.detail ?? "Not scheduled yet")
  );
  const hasScore = match.score.some((score) => score != null);
  const leading = (index: number) =>
    match.actualWinner
      ? match.actualWinner.name === teams[index]?.name
      : (match.score[index] ?? 0) > (match.score[1 - index] ?? 0);
  return (
    <section className="rounded-xl bg-white p-4 shadow-lg sm:p-6">
      <p
        className={`mb-4 flex items-center justify-center gap-1.5 text-center text-sm font-bold ${match.status === "live" ? "text-red-600" : "text-gray-500"}`}
      >
        {match.status === "live" && (
          <span
            aria-hidden
            className="h-2 w-2 animate-pulse rounded-full bg-red-600"
          />
        )}
        {status}
        {match.status === "live" && match.downDistance && (
          <span className="text-gray-700">· {match.downDistance}</span>
        )}
      </p>
      <div className="flex items-center justify-between gap-3">
        {[0, 1].map((index) => {
          const team = teams[index];
          const logo = team ? team.logo || getTeamLogoUrl(team.name) : null;
          return (
            <div
              key={index}
              className={`flex min-w-0 flex-1 items-center gap-3 ${index === 1 ? "flex-row-reverse" : ""}`}
            >
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                {/* The score sits beside the logo, on the side facing the
                  other team. */}
                <div className="relative">
                  {logo ? (
                    <Image
                      src={logo}
                      alt=""
                      width={64}
                      height={64}
                      className="object-contain"
                      style={{ width: 64, height: 64 }}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="block h-16 w-16 rounded-full bg-gray-100"
                    />
                  )}
                  {(hasScore || hasBall(match, team)) && (
                    <span
                      className={`absolute top-1/2 flex -translate-y-1/2 items-center gap-2 ${index === 0 ? "left-full ml-3 sm:ml-5" : "right-full mr-3 flex-row-reverse sm:mr-5"}`}
                    >
                      {hasScore && (
                        <span
                          className={`text-4xl font-black tabular-nums sm:text-5xl ${leading(index) ? "text-gray-900" : "text-gray-400"}`}
                        >
                          {match.score[index] ?? 0}
                        </span>
                      )}
                      {hasBall(match, team) && <PossessionDot large />}
                    </span>
                  )}
                </div>
                <span
                  className={`max-w-full wrap-break-word text-base sm:text-lg ${hasScore && !leading(index) ? "font-semibold text-gray-500" : "font-bold text-gray-900"}`}
                >
                  {team && (
                    <span className="mr-2 text-sm font-normal text-gray-400">
                      # {team.seed}
                    </span>
                  )}
                  {team?.name ?? "TBD"}
                </span>
              </div>
              {/* Keeps the logo where it was when the score sat here. */}
              {hasBall(match, team) && (
                <span aria-hidden className="invisible">
                  <PossessionDot large />
                </span>
              )}
              {hasScore && (
                <span
                  aria-hidden
                  className="invisible shrink-0 text-4xl font-black tabular-nums sm:text-5xl"
                >
                  {match.score[index] ?? 0}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// Where a live game stands: the quarter and clock, who has the ball, the
// down and distance and spot, timeouts left, and the drive and last play.
function Situation({
  situation,
  names,
  timeouts,
}: {
  situation: CfpGameSituation;
  names: string[];
  timeouts: (number | undefined)[];
}) {
  const {
    period,
    clock,
    offense,
    downDistance,
    ballOn,
    redZone,
    drive,
    lastPlay,
  } = situation;
  return (
    <Panel title="Game situation">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
        <Info label="Quarter">{period ?? "–"}</Info>
        <Info label="Clock">
          <span className="tabular-nums">{clock ?? "–"}</span>
        </Info>
        <Info label="Offense">
          {offense === null ? (
            "–"
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <PossessionDot large />
              {names[offense]}
            </span>
          )}
        </Info>
        <Info label="Defense">
          {offense === null ? "–" : names[1 - offense]}
        </Info>
        <Info label="Down & distance">{downDistance ?? "–"}</Info>
        <Info label="Ball on">
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {ballOn ?? "–"}
            {redZone && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                Red zone
              </span>
            )}
          </span>
        </Info>
        {[0, 1].map((index) => (
          <Info key={index} label={`${names[index]} timeouts`}>
            <Timeouts left={timeouts[index]} />
          </Info>
        ))}
      </dl>
      {(drive || lastPlay) && (
        <dl className="mt-4 flex flex-col gap-3 border-t border-gray-100 pt-4 text-sm">
          {drive && <Info label="Current drive">{drive}</Info>}
          {lastPlay && (
            <Info label="Last play">
              <span className="font-normal text-gray-700">{lastPlay}</span>
            </Info>
          )}
        </dl>
      )}
    </Panel>
  );
}

// Three marks, filled for each timeout a team has left.
function Timeouts({ left }: { left?: number }) {
  if (left == null) return <>–</>;
  return (
    <span
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={`${left} left`}
      title={`${left} left`}
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className={`h-2 w-5 rounded-full ${index < left ? "bg-amber-800" : "bg-gray-200"}`}
        />
      ))}
    </span>
  );
}

// The latest plays, newest first: when each was run and by whom, the down
// and distance before it, and what happened. Scores stand out.
function LastPlays({
  plays,
  names,
}: {
  plays: CfpGamePlay[];
  names: string[];
}) {
  return (
    <Panel title={`Last ${plays.length} plays`}>
      <ol className="divide-y divide-gray-100">
        {plays.map((play, index) => (
          <li key={index} className="flex gap-3 py-2.5 text-sm">
            <span className="w-18 shrink-0 whitespace-nowrap font-bold tabular-nums text-gray-500">
              {[play.period, play.clock].filter(Boolean).join(" ")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-gray-500">
                {play.teamIndex !== null && (
                  <span className="inline-flex items-center gap-1 text-gray-900">
                    <PossessionDot />
                    {names[play.teamIndex]}
                  </span>
                )}
                {play.downDistance && <span>{play.downDistance}</span>}
                {play.scoring && (
                  <span className="rounded bg-ball-500 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                    {play.type ?? "Score"}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-gray-800">{play.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

// Points by quarter, then any overtimes, and the total.
function LineScore({
  names,
  sides,
  totals,
}: {
  names: string[];
  sides: [{ linescores: number[] }, { linescores: number[] }];
  totals: [number | null, number | null];
}) {
  const periods = Math.max(
    4,
    sides[0].linescores.length,
    sides[1].linescores.length,
  );
  const label = (period: number) =>
    period < 4 ? String(period + 1) : period === 4 ? "OT" : `${period - 3}OT`;
  return (
    <Panel title="Scoring">
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs font-bold uppercase text-gray-500">
              <th scope="col" className="py-1 pr-3 text-left">
                Team
              </th>
              {Array.from({ length: periods }, (_, period) => (
                <th key={period} scope="col" className="w-10 py-1 text-center">
                  {label(period)}
                </th>
              ))}
              <th scope="col" className="w-12 py-1 text-center">
                T
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sides.map((side, index) => (
              <tr key={index}>
                <th
                  scope="row"
                  className="max-w-40 truncate py-2 pr-3 text-left font-bold text-gray-900"
                >
                  {names[index]}
                </th>
                {Array.from({ length: periods }, (_, period) => (
                  <td key={period} className="py-2 text-center text-gray-700">
                    {side.linescores[period] ?? "–"}
                  </td>
                ))}
                <td className="py-2 text-center font-black text-gray-900">
                  {totals[index] ?? "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
