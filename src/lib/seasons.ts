// Which sports the menu shows, by the date in US Eastern time: basketball
// from March 1 through April 15, the football playoff from December 1
// through February 1.
export function activeSeasons(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return {
    basketball: month === 3 || (month === 4 && day <= 15),
    cfp: month === 12 || month === 1 || (month === 2 && day === 1),
  };
}

// Where a signed-in user lands: the live bracket of the sport in season,
// basketball's between seasons.
export function seasonHome(seasons = activeSeasons()) {
  return seasons.cfp ? "/cfp/live-bracket" : "/live-bracket";
}

// The sport a page belongs to, or null for pages shared by both.
export function pageSport(pathname: string): "basketball" | "cfp" | null {
  if (pathname === "/cfp" || pathname.startsWith("/cfp/")) return "cfp";
  return ["/bracket", "/live-bracket", "/leaderboard"].some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  )
    ? "basketball"
    : null;
}

// Whether a sport's pages are hidden: only while the other sport is in
// season, so between seasons both stay open.
export function isOffSeason(
  sport: "basketball" | "cfp",
  seasons = activeSeasons(),
) {
  return sport === "cfp"
    ? seasons.basketball && !seasons.cfp
    : seasons.cfp && !seasons.basketball;
}

// Set by src/proxy.ts on each sport page's request: the page's path.
export const PATHNAME_HEADER = "x-pathname";
