import { redirect } from "next/navigation";

import { landingPath } from "@/lib/auth/roles";
import { getSessionUser } from "@/lib/auth/session";

export default async function Index() {
  const user = await getSessionUser();
  redirect(user ? landingPath(user.role) : "/login");
}
