import { auth } from "@/lib/auth";
import { joinCfpGroup, setActiveCfpGroupCookie } from "@/lib/cfp-groups";
import { UUID_PATTERN, parsePin } from "@/lib/groups";
import { cookies } from "next/headers";

// Joins the signed-in user to the playoff group as a member and makes it
// their active playoff group. Body (optional): { pin?: string }; pin is
// required for private groups.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ groupId: string }> },
) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      return Response.json({ error: "Sign in to join a group" }, { status: 401 });

    // The body is optional; it only carries the PIN.
    let body: unknown;
    try {
      const text = await request.text();
      body = text ? JSON.parse(text) : undefined;
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    // A malformed PIN can never match, so it is treated as a wrong one.
    const pin = parsePin(body);

    const { groupId } = await params;
    const group = UUID_PATTERN.test(groupId)
      ? await joinCfpGroup(session.user.id, groupId, pin ?? undefined)
      : null;
    if (!group)
      return Response.json({ error: "Group not found" }, { status: 404 });
    if (group === "wrong-pin")
      return Response.json(
        { error: "Incorrect PIN for this private group" },
        { status: 403 },
      );

    setActiveCfpGroupCookie(await cookies(), group.id);
    return Response.json({ group });
  } catch (error) {
    console.error("Could not join playoff group", error);
    return Response.json({ error: "Could not join group" }, { status: 500 });
  }
}
