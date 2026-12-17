"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { revokeToken } from "@/integrations/google/oauth";
import {
  defaultKeyMaterial,
  GOOGLE_TOKEN_COOKIE,
  GOOGLE_VIEW_COOKIE,
  openToken,
} from "@/integrations/google/token-store";

const viewSchema = z.enum(["live", "sample"]);

/** Switch Home between the connected Google account and sample data. */
export async function setGoogleView(view: string) {
  await requireStaff();
  const parsed = viewSchema.parse(view);
  const cookieStore = await cookies();
  cookieStore.set(GOOGLE_VIEW_COOKIE, parsed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // In demo mode the choice lasts until the browser closes, so demos start on sample data.
    ...(env.demoMode ? {} : { maxAge: 60 * 60 * 24 * 365 }),
  });
  revalidatePath("/home");
  revalidatePath("/calendar");
}

/** Disconnect: tell Google to cancel the hub's access and forget the token. */
export async function disconnectGoogle() {
  const user = await requireStaff();
  const cookieStore = await cookies();
  const material = defaultKeyMaterial();
  if (material) {
    const stored = await openToken(cookieStore.get(GOOGLE_TOKEN_COOKIE)?.value, user.id, material);
    if (stored) await revokeToken(stored.refreshToken);
  }
  cookieStore.delete(GOOGLE_TOKEN_COOKIE);
  cookieStore.delete(GOOGLE_VIEW_COOKIE);
  revalidatePath("/home");
  revalidatePath("/calendar");
  revalidatePath("/admin");
}
