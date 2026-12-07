import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LogoMark, Wordmark } from "@/components/brand/logo";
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
      <aside className="relative hidden overflow-hidden bg-[oklch(0.17_0.005_60)] p-12 text-[oklch(0.94_0.003_75)] lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full bg-[radial-gradient(circle,oklch(0.6_0.19_33/0.28),transparent_65%)]"
        />
        <div className="flex items-center gap-2">
          <LogoMark className="[&_rect]:fill-[oklch(0.94_0.003_75)]" />
          <span className="text-[15px] font-semibold tracking-tight">
            Rooster <span className="font-normal opacity-60">Hub</span>
          </span>
        </div>
        <div className="relative mt-auto max-w-md">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Sell, plan, shoot, deliver and get paid. In one place.
          </p>
          <p className="mt-4 text-[15px] leading-relaxed opacity-70">
            The production hub for high-end social video. Agents draft the admin; your team decides, approves and
            creates.
          </p>
        </div>
        <p className="relative mt-12 text-xs opacity-50">All names and data in this demo are fictional.</p>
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
