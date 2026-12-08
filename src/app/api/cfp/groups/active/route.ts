import { auth } from "@/lib/auth";
import { findCfpUserGroup, setActiveCfpGroupCookie } from "@/lib/cfp-groups";
import { UUID_PATTERN } from "@/lib/groups";
import { cookies } from "next/headers";

// Switches the signed-in user's active playoff group to one they already
// belong to. Their active basketball group is unchanged.
export async function PUT(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json(
        { error: "Sign in to switch groups" },
        { status: 401 },
      );

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    const groupId =
      body && typeof body === "object" && "groupId" in body && typeof body.groupId === "string"
        ? body.groupId
        : "";

    const group = UUID_PATTERN.test(groupId)
      ? await findCfpUserGroup(session.user.id, groupId)
      : null;
    if (!group)
      return Response.json(
        { error: "You are not a member of that group" },
        { status: 404 },
      );

    setActiveCfpGroupCookie(await cookies(), group.id);
    return Response.json({ group });
  } catch (error) {
    console.error("Could not switch playoff group", error);
    return Response.json({ error: "Could not switch group" }, { status: 500 });
  }
}
