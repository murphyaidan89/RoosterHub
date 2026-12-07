import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MaverickLogo, Wordmark } from "@/components/brand/logo";
import { landingPath } from "@/lib/auth/roles";
import { getSessionUser } from "@/lib/auth/session";
import { authMode, env } from "@/lib/env";
import { SignInPanel } from "./sign-in-panel";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(landingPath(user.role));

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-black p-12 text-[#efe7d6] lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-48 -top-48 size-[40rem] rounded-full bg-[radial-gradient(circle,rgb(239_231_214/0.10),transparent_62%)]"
        />
        <MaverickLogo className="relative text-[2.6rem]" />
        <div className="relative mt-auto max-w-md">
          <p className="text-3xl font-semibold leading-tight tracking-tight">Welcome back.</p>
          <p className="mt-4 text-[15px] leading-relaxed text-[#a59e90]">
            Projects, shoots, crew and delivery for the whole team, in one place. Sign in to pick up where you left
            off.
          </p>
        </div>
        <p className="relative mt-12 text-xs text-[#a59e90]">
          Rooster Hub · Maverick Social&apos;s production hub. All names and data in this demo are fictional.
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <Wordmark />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Staff sign in with Google Workspace. Clients and crew get a magic link by email.
          </p>
          <SignInPanel demoMode={env.demoMode} usingDatabase={authMode() === "supabase"} />
        </div>
      </main>
    </div>
  );
}
