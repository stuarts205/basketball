import { auth } from "@/lib/auth";
import { syncCfpScores } from "@/lib/cfp-live";
import {
  CFP_ROUND_COUNT,
  resetCfpResults,
  simulateCfpThrough,
} from "@/lib/cfp-results";

// The super admin's playoff results: POST syncs the real scores from the
// live scoreboard now; PUT { through: 1..4 } simulates the playoff through
// that round (1 = First Round, 4 = Championship), keeping earlier results;
// DELETE clears every result. Results apply to everyone's picks; the picks
// themselves are kept. The pages sync real scores on their own too, which
// replaces simulated results.

async function superAdminOnly(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session)
    return Response.json(
      { error: "Sign in to simulate the playoff" },
      { status: 401 },
    );
  if (!session.user.isSuperAdmin)
    return Response.json(
      { error: "Only the super admin can simulate the playoff" },
      { status: 403 },
    );
  return null;
}

export async function POST(request: Request) {
  try {
    const refused = await superAdminOnly(request);
    if (refused) return refused;
    return Response.json(await syncCfpScores());
  } catch (error) {
    console.error("Could not sync the playoff's live scores", error);
    return Response.json(
      { error: "Could not sync the live scores" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const refused = await superAdminOnly(request);
    if (refused) return refused;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    const through =
      body && typeof body === "object" && "through" in body
        ? body.through
        : null;
    if (
      typeof through !== "number" ||
      !Number.isInteger(through) ||
      through < 1 ||
      through > CFP_ROUND_COUNT
    )
      return Response.json(
        { error: `through must be a round from 1 to ${CFP_ROUND_COUNT}` },
        { status: 400 },
      );

    const decided = await simulateCfpThrough(through);
    return Response.json({ decided });
  } catch (error) {
    console.error("Could not simulate the playoff", error);
    return Response.json(
      { error: "Could not simulate the playoff" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const refused = await superAdminOnly(request);
    if (refused) return refused;
    await resetCfpResults();
    return Response.json({ reset: true });
  } catch (error) {
    console.error("Could not reset the playoff simulation", error);
    return Response.json(
      { error: "Could not reset the playoff simulation" },
      { status: 500 },
    );
  }
}
