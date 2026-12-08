import { and, asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  cfpBrackets,
  cfpGroupMembers,
  cfpGroups,
  cfpPicks,
  user,
} from "@/db/schema";
import { ACTIVE_GROUP_COOKIE_OPTIONS } from "@/lib/groups";
import {
  BracketSummary,
  DEFAULT_BRACKET_NAME,
  GroupSummary,
  MAX_BRACKETS,
  UserGroup,
} from "@/lib/types";

// Playoff groups and brackets, kept apart from the basketball ones in
// @/lib/groups and @/lib/brackets and read the same way.

type Database = Pick<typeof db, "select">;

// The user's active playoff group, chosen separately from their basketball
// one and resolved the same way (resolveActiveGroup in @/lib/groups).
export const ACTIVE_CFP_GROUP_COOKIE = "active_cfp_group";

export function setActiveCfpGroupCookie(
  cookieStore: {
    set(
      name: string,
      value: string,
      options: typeof ACTIVE_GROUP_COOKIE_OPTIONS,
    ): unknown;
  },
  groupId: string,
) {
  cookieStore.set(ACTIVE_CFP_GROUP_COOKIE, groupId, ACTIVE_GROUP_COOKIE_OPTIONS);
}

export async function listCfpGroups(
  database: Database = db,
): Promise<GroupSummary[]> {
  return database
    .select({
      id: cfpGroups.id,
      name: cfpGroups.name,
      memberCount: count(cfpGroupMembers.userId),
      isPrivate: cfpGroups.isPrivate,
    })
    .from(cfpGroups)
    .leftJoin(cfpGroupMembers, eq(cfpGroupMembers.groupId, cfpGroups.id))
    .groupBy(cfpGroups.id)
    .orderBy(asc(cfpGroups.name));
}

export async function listCfpUserGroups(
  userId: string,
  database: Database = db,
): Promise<UserGroup[]> {
  return database
    .select({
      id: cfpGroups.id,
      name: cfpGroups.name,
      role: cfpGroupMembers.role,
    })
    .from(cfpGroupMembers)
    .innerJoin(cfpGroups, eq(cfpGroupMembers.groupId, cfpGroups.id))
    .where(eq(cfpGroupMembers.userId, userId))
    .orderBy(asc(cfpGroups.name));
}

// Creates the playoff group and makes its creator the admin. Returns null
// when the name is already taken (names are unique regardless of case). A
// joinPin makes the group private: others must enter it to join.
export async function createCfpGroup(
  userId: string,
  name: string,
  joinPin?: string,
  database: Pick<typeof db, "transaction"> = db,
): Promise<UserGroup | null> {
  return database.transaction(async (tx) => {
    const [group] = await tx
      .insert(cfpGroups)
      .values({
        name,
        createdBy: userId,
        isPrivate: joinPin !== undefined,
        joinPin: joinPin ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: cfpGroups.id, name: cfpGroups.name });
    if (!group) return null;
    await tx
      .insert(cfpGroupMembers)
      .values({ groupId: group.id, userId, role: "admin" });
    return { ...group, role: "admin" };
  });
}

// Adds the user to a playoff group as a member. Returns null when the group
// does not exist and "wrong-pin" when a private group's PIN does not match;
// joining a group the user already belongs to keeps their role and needs no
// PIN.
export async function joinCfpGroup(
  userId: string,
  groupId: string,
  pin?: string,
  database: Pick<typeof db, "transaction"> = db,
): Promise<UserGroup | "wrong-pin" | null> {
  return database.transaction(async (tx) => {
    const [found] = await tx
      .select({
        id: cfpGroups.id,
        name: cfpGroups.name,
        isPrivate: cfpGroups.isPrivate,
        joinPin: cfpGroups.joinPin,
      })
      .from(cfpGroups)
      .where(eq(cfpGroups.id, groupId));
    if (!found) return null;
    const group = { id: found.id, name: found.name };
    const membership = async () => {
      const [row] = await tx
        .select({ role: cfpGroupMembers.role })
        .from(cfpGroupMembers)
        .where(
          and(
            eq(cfpGroupMembers.groupId, groupId),
            eq(cfpGroupMembers.userId, userId),
          ),
        );
      return row;
    };

    if (found.isPrivate && pin !== found.joinPin) {
      const existing = await membership();
      return existing ? { ...group, role: existing.role } : "wrong-pin";
    }
    await tx
      .insert(cfpGroupMembers)
      .values({ groupId, userId, role: "member" })
      .onConflictDoNothing();
    return { ...group, role: (await membership()).role };
  });
}

export async function findCfpUserGroup(
  userId: string,
  groupId: string,
  database: Database = db,
): Promise<UserGroup | null> {
  const [group] = await database
    .select({
      id: cfpGroups.id,
      name: cfpGroups.name,
      role: cfpGroupMembers.role,
    })
    .from(cfpGroupMembers)
    .innerJoin(cfpGroups, eq(cfpGroupMembers.groupId, cfpGroups.id))
    .where(
      and(
        eq(cfpGroupMembers.groupId, groupId),
        eq(cfpGroupMembers.userId, userId),
      ),
    );
  return group ?? null;
}

// The user's playoff brackets in a playoff group, in order. Bracket 1 is
// listed even before it has been named.
export async function listCfpBrackets(
  userId: string,
  groupId: string,
  database: Database = db,
): Promise<BracketSummary[]> {
  const rows = await database
    .select({ number: cfpBrackets.number, name: cfpBrackets.name })
    .from(cfpBrackets)
    .where(
      and(eq(cfpBrackets.userId, userId), eq(cfpBrackets.groupId, groupId)),
    )
    .orderBy(asc(cfpBrackets.number));
  return [
    rows.find((row) => row.number === 1) ?? {
      number: 1,
      name: DEFAULT_BRACKET_NAME,
    },
    ...rows.filter((row) => row.number !== 1),
  ];
}

export async function hasCfpBracket(
  userId: string,
  groupId: string,
  number: number,
  database: Database = db,
): Promise<boolean> {
  return (await listCfpBrackets(userId, groupId, database)).some(
    (bracket) => bracket.number === number,
  );
}

// Locks the user's row so their playoff bracket and pick edits run one at a
// time.
async function lockUser(tx: Transaction, userId: string) {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Whether the user has named any playoff bracket in the group yet.
export async function hasNamedCfpBracket(
  userId: string,
  groupId: string,
  database: Database = db,
): Promise<boolean> {
  const [row] = await database
    .select({ number: cfpBrackets.number })
    .from(cfpBrackets)
    .where(
      and(eq(cfpBrackets.userId, userId), eq(cfpBrackets.groupId, groupId)),
    )
    .limit(1);
  return Boolean(row);
}

// Adds the user's next empty playoff bracket in the group under the given
// name, up to MAX_BRACKETS. With `first`, names bracket 1 instead, which is
// refused once it has a name.
export async function createCfpBracket(
  userId: string,
  groupId: string,
  name: string,
  { first = false } = {},
  database: Pick<typeof db, "transaction"> = db,
): Promise<BracketSummary | "not-member" | "full" | "exists"> {
  return database.transaction(async (tx) => {
    await lockUser(tx, userId);
    if (!(await findCfpUserGroup(userId, groupId, tx))) return "not-member";
    if (first) {
      const [named] = await tx
        .insert(cfpBrackets)
        .values({ groupId, userId, number: 1, name })
        .onConflictDoNothing()
        .returning({ number: cfpBrackets.number, name: cfpBrackets.name });
      return named ?? "exists";
    }
    const taken = new Set(
      (await listCfpBrackets(userId, groupId, tx)).map(
        (bracket) => bracket.number,
      ),
    );
    const number = Array.from({ length: MAX_BRACKETS }, (_, i) => i + 1).find(
      (candidate) => !taken.has(candidate),
    );
    if (!number) return "full";
    await tx.insert(cfpBrackets).values({ groupId, userId, number, name });
    return { number, name };
  });
}

// Deletes one of the user's playoff brackets in the group with all its
// picks. Brackets after it move up a number, keeping their names and picks,
// so the first bracket is always number 1. Deleting the only bracket leaves
// the user with an unnamed, empty first bracket.
export async function deleteCfpBracket(
  userId: string,
  groupId: string,
  number: number,
  database: Pick<typeof db, "transaction"> = db,
): Promise<"deleted" | "not-member" | "not-found"> {
  return database.transaction(async (tx) => {
    await lockUser(tx, userId);
    if (!(await findCfpUserGroup(userId, groupId, tx))) return "not-member";
    if (!(await hasCfpBracket(userId, groupId, number, tx))) return "not-found";
    const ownPicks = and(
      eq(cfpPicks.userId, userId),
      eq(cfpPicks.groupId, groupId),
    );
    const ownBrackets = and(
      eq(cfpBrackets.userId, userId),
      eq(cfpBrackets.groupId, groupId),
    );
    await tx
      .delete(cfpPicks)
      .where(and(ownPicks, eq(cfpPicks.bracketNumber, number)));
    await tx
      .delete(cfpBrackets)
      .where(and(ownBrackets, eq(cfpBrackets.number, number)));
    // One number at a time, lowest first, so no two brackets ever share one.
    for (let next = number + 1; next <= MAX_BRACKETS; next++) {
      await tx
        .update(cfpPicks)
        .set({ bracketNumber: next - 1 })
        .where(and(ownPicks, eq(cfpPicks.bracketNumber, next)));
      await tx
        .update(cfpBrackets)
        .set({ number: next - 1 })
        .where(and(ownBrackets, eq(cfpBrackets.number, next)));
    }
    return "deleted";
  });
}
