import { db } from "@/db";
import { cfpGames } from "@/db/schema";
import { auth } from "@/lib/auth";
import { importCfp, loadCfpField, validateCfpField } from "@/lib/cfp-import";
import { sql } from "drizzle-orm";

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json(
        { error: "Sign in to set up the playoff bracket" },
        { status: 401 },
      );
    if (!session.user.isSuperAdmin)
      return Response.json(
        { error: "Only the super admin can set up the playoff bracket" },
        { status: 403 },
      );

    const [existing] = await db
      .select({ id: cfpGames.id })
      .from(cfpGames)
      .limit(1);
    if (existing)
      return Response.json(
        { error: "The playoff bracket is already set up" },
        { status: 409 },
      );

    const playoff = validateCfpField(await loadCfpField());
    await importCfp(db, playoff);
    return Response.json({
      teams: playoff.teamRows.size,
      games: playoff.gameRows.length,
    });
  } catch (error) {
    console.error("Could not load the playoff bracket", error);
    return Response.json(
      { error: "Could not load the playoff bracket" },
      { status: 500 },
    );
  }
}

// Clears the playoff's teams and games and every playoff group, bracket and
// pick so the super admin can start the playoff over. The basketball
// tournament and its groups are untouched.
export async function DELETE(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json(
        { error: "Sign in to reset the playoff bracket" },
        { status: 401 },
      );
    if (!session.user.isSuperAdmin)
      return Response.json(
        { error: "Only the super admin can reset the playoff bracket" },
        { status: 403 },
      );

    await db.execute(sql`truncate cfp_brackets, cfp_games, cfp_group_members, cfp_groups, cfp_picks, cfp_teams restart identity`);
    return Response.json({ reset: true });
  } catch (error) {
    console.error("Could not reset the playoff bracket", error);
    return Response.json(
      { error: "Could not reset the playoff bracket" },
      { status: 500 },
    );
  }
}
