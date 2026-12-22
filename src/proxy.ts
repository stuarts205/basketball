import { NextRequest, NextResponse } from "next/server";
import { PATHNAME_HEADER } from "@/lib/seasons";

// Tells the (home) layout which sport page is open, so it can send pages of
// the sport out of season to the one in season.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(PATHNAME_HEADER, request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    "/bracket/:path*",
    "/live-bracket/:path*",
    "/leaderboard/:path*",
    "/cfp/:path*",
  ],
};
