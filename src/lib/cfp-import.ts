import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { cfpGames, cfpTeams } from "../db/schema";
import { fetchCbsBracket } from "./cbs-bracket";

export const CFP_YEAR = 2027;
const season = "2026-27";
const sourceUrl = "https://www.cbssports.com/college-football/playoff/bracket/";
const espnApi = "https://site.api.espn.com/apis";
const fieldFile = path.join(process.cwd(), "data", `cfp-${CFP_YEAR}.json`);
// The four quarters of the CBS bracket in our order: left side top to
// bottom, then right side. Each pairs a bye seed with the First Round game
// whose winner it hosts in the Quarterfinal; the two quarters on a side meet
// in a Semifinal.
const quarters = [
  { position: "top_left", bye: 4, firstRound: [5, 12] },
  { position: "bottom_left", bye: 1, firstRound: [8, 9] },
  { position: "top_right", bye: 3, firstRound: [6, 11] },
  { position: "bottom_right", bye: 2, firstRound: [7, 10] },
];
// CBS and ESPN name a few schools differently.
const espnLocation: Record<string, string> = {
  "Miami (Fla.)": "Miami",
  "Miami (Ohio)": "Miami (OH)",
};
// ESPN's short conference names, where they read oddly on their own.
const conferenceName: Record<string, string> = {
  "FBS Indep.": "Independent",
};
export const CFP_TEAM_COUNT = 12;
// 4 First Round games, 4 Quarterfinals, 2 Semifinals and the Championship.
export const CFP_GAME_COUNT = 11;

// The playoff field saved in data/cfp-<year>.json, seeds 1 to 12.
export type CfpField = {
  season: string;
  sourceUrl: string;
  retrievedAt: string;
  seeds: Omit<typeof cfpTeams.$inferInsert, "id">[];
};

type GameRow = Omit<typeof cfpGames.$inferInsert, "team1Id" | "team2Id"> & {
  // Source team ids (ESPN), swapped for database ids on import.
  team1: string | null;
  team2: string | null;
};

type EspnTeam = {
  id: string;
  slug: string;
  abbreviation: string;
  name: string;
  location: string;
  color?: string;
  alternateColor?: string;
  logos?: { href: string }[];
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
}

export async function loadCfpField(): Promise<CfpField> {
  return JSON.parse(await readFile(fieldFile, "utf8"));
}

export async function saveCfpField(field: CfpField) {
  await writeFile(fieldFile, `${JSON.stringify(field, null, 2)}\n`);
}

// Downloads the seeded field from CBS, with each team's details and
// conference from ESPN, without saving it anywhere.
export async function fetchCfpField(): Promise<CfpField> {
  const bracket = await fetchCbsBracket(sourceUrl);
  // CBS names the 2026-27 season by its starting year.
  if (bracket.seasonYear + 1 !== CFP_YEAR)
    throw new Error(`CBS did not return the ${season} playoff`);
  const cbsTeamBySeed = new Map<number, number>();
  for (const { position, bye, firstRound } of quarters) {
    const group = bracket.groups.find((group) => group.position === position);
    const [opening, quarterfinal] = group?.rounds ?? [];
    const participants = [
      ...(opening?.games[0]?.gameParticipants ?? []),
      ...(quarterfinal?.games[0]?.gameParticipants ?? []),
    ].filter((participant) => participant.teamId);
    const seeds = participants.map((participant) => participant.seed);
    if ([bye, ...firstRound].some((seed) => !seeds.includes(seed)))
      throw new Error(
        `CBS ${position} should have seeds ${bye}, ${firstRound.join(" and ")}`,
      );
    for (const { seed, teamId } of participants)
      cbsTeamBySeed.set(seed, teamId!);
  }

  const [catalog, standings] = await Promise.all([
    fetchJson<{
      sports: { leagues: { teams: { team: EspnTeam }[] }[] }[];
    }>(`${espnApi}/site/v2/sports/football/college-football/teams?limit=1000`),
    // Group 80 is the FBS, split into conferences.
    fetchJson<{
      children: {
        shortName: string;
        // Missing for a conference with no standings yet.
        standings?: { entries: { team: { id: string } }[] };
      }[];
    }>(
      `${espnApi}/v2/sports/football/college-football/standings?group=80&season=${CFP_YEAR - 1}`,
    ),
  ]);
  const byLocation = new Map(
    catalog.sports[0].leagues[0].teams.map(({ team }) => [team.location, team]),
  );
  const conferenceById = new Map(
    standings.children.flatMap((conference) =>
      (conference.standings?.entries ?? []).map(
        ({ team }) =>
          [
            team.id,
            conferenceName[conference.shortName] ?? conference.shortName,
          ] as const,
      ),
    ),
  );

  const seeds = [...cbsTeamBySeed]
    .sort(([a], [b]) => a - b)
    .map(([seed, cbsId]) => {
      const location = bracket.picksTeams[cbsId]?.location;
      const team = location && byLocation.get(espnLocation[location] ?? location);
      if (!team) throw new Error(`No team details for ${location ?? cbsId}`);
      const conference = conferenceById.get(team.id);
      if (!conference) throw new Error(`No conference for ${team.location}`);
      return {
        teamId: team.id,
        slug: team.slug,
        abbreviation: team.abbreviation,
        name: team.location,
        nickname: team.name,
        color: team.color || "000000",
        alternateColor: team.alternateColor || "ffffff",
        logo: team.logos?.[0]?.href ?? "",
        seed,
        conference,
      };
    });
  return {
    season,
    sourceUrl,
    retrievedAt: new Date().toISOString().slice(0, 10),
    seeds,
  };
}

// Checks the field is complete and builds the team and game rows.
export function validateCfpField(field: CfpField) {
  if (field.season !== season) throw new Error(`Expected the ${season} playoff`);
  const teamRows = new Map<string, typeof cfpTeams.$inferInsert>();
  const teamBySeed = new Map<number, string>();
  for (const team of field.seeds) {
    if (!Number.isInteger(team.seed) || team.seed < 1 || team.seed > 12)
      throw new Error(`${team.name} has an invalid seed ${team.seed}`);
    if (teamBySeed.has(team.seed))
      throw new Error(`Seed ${team.seed} is listed twice`);
    if (teamRows.has(team.teamId)) throw new Error(`${team.name} is in twice`);
    if (!team.conference) throw new Error(`${team.name} has no conference`);
    teamRows.set(team.teamId, team);
    teamBySeed.set(team.seed, team.teamId);
  }
  if (teamRows.size !== CFP_TEAM_COUNT)
    throw new Error(`Expected ${CFP_TEAM_COUNT} teams, found ${teamRows.size}`);

  const gameRows: GameRow[] = [];
  const row = (
    gameId: string,
    round: string,
    team1: string | null = null,
    team2: string | null = null,
  ) => gameRows.push({ gameId, year: CFP_YEAR, round, team1, team2 });
  // Higher seed on top; the bye team waits on top of its Quarterfinal.
  quarters.forEach(({ firstRound: [top, bottom] }, index) =>
    row(
      `cfp-r1-${index + 1}`,
      "First Round",
      teamBySeed.get(top),
      teamBySeed.get(bottom),
    ),
  );
  quarters.forEach(({ bye }, index) =>
    row(`cfp-qf-${index + 1}`, "Quarterfinal", teamBySeed.get(bye)),
  );
  row("cfp-sf-1", "Semifinal");
  row("cfp-sf-2", "Semifinal");
  row("cfp-championship", "Championship");
  if (gameRows.length !== CFP_GAME_COUNT)
    throw new Error(`Expected ${CFP_GAME_COUNT} games, built ${gameRows.length}`);
  return { teamRows, gameRows };
}

// Writes the playoff's teams and games in one transaction; `replace` clears
// existing playoff games and teams first.
export async function importCfp(
  database: NodePgDatabase,
  { teamRows, gameRows }: ReturnType<typeof validateCfpField>,
  { replace = false } = {},
) {
  await database.transaction(async (transaction) => {
    if (replace) {
      await transaction.delete(cfpGames);
      await transaction.delete(cfpTeams);
    }
    const idByTeamId = new Map<string, string>();
    for (const team of teamRows.values()) {
      const [saved] = await transaction
        .insert(cfpTeams)
        .values(team)
        .onConflictDoUpdate({ target: cfpTeams.teamId, set: team })
        .returning({ id: cfpTeams.id });
      idByTeamId.set(team.teamId, saved.id);
    }
    for (const { team1, team2, ...game } of gameRows) {
      const values = {
        ...game,
        team1Id: team1 && idByTeamId.get(team1)!,
        team2Id: team2 && idByTeamId.get(team2)!,
        actualWinnerTeamId: null,
        actualScore1: null,
        actualScore2: null,
        status: "upcoming",
        statusDetail: null,
        spread: null,
        possessionTeamId: null,
        downDistance: null,
        kickoff: null,
      };
      await transaction
        .insert(cfpGames)
        .values(values)
        .onConflictDoUpdate({ target: cfpGames.gameId, set: values });
    }
    const storedGames = await transaction
      .select()
      .from(cfpGames)
      .where(eq(cfpGames.year, CFP_YEAR));
    const filledSlots = storedGames
      .flatMap((game) => [game.team1Id, game.team2Id])
      .filter(Boolean).length;
    // Two teams in each First Round game, one in each Quarterfinal.
    if (storedGames.length !== CFP_GAME_COUNT || filledSlots !== CFP_TEAM_COUNT)
      throw new Error("Database verification failed; rolling back import");
  });
}
