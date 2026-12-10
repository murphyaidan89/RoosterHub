"use server";

import { revalidatePath } from "next/cache";

import { requireStaff } from "@/lib/auth/session";
import { disconnect } from "@/lib/oauth/connections";
import { isOAuthProvider } from "@/lib/oauth/providers";

/** Forgets this browser's connection to Frame.io or Xero. */
export async function disconnectService(key: string) {
  await requireStaff();
  if (!isOAuthProvider(key)) return;
  await disconnect(key);
  revalidatePath("/admin", "layout");
}
