import "server-only";

import type { Actor } from "@/lib/db/store";
import { requireUser, type SessionUser } from "./session";

/** The signed-in person as the author of a change. */
export function actorFor(user: SessionUser): Actor {
  return { viewer: { id: user.id, role: user.role }, name: user.fullName, type: "person" };
}

/** An agent acting for the signed-in person: labelled as AI in the activity log. */
export function agentActorFor(user: SessionUser, agentName: string): Actor {
  return { viewer: { id: user.id, role: user.role }, name: `${agentName} (AI)`, type: "agent" };
}

export async function currentActor(): Promise<{ user: SessionUser; actor: Actor }> {
  const user = await requireUser();
  return { user, actor: actorFor(user) };
}
