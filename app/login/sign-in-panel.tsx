"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { signInAsDemoUser } from "@/lib/auth/actions";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

export function SignInPanel({ demoMode, usingDatabase }: { demoMode: boolean; usingDatabase: boolean }) {
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-8 flex flex-col gap-6">

      {demoMode && (
        <>
          <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            Sign in as
            <span className="h-px flex-1 bg-border" />
          </div>
          <ul className="flex flex-col gap-2">
            {DEMO_USERS.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  disabled={pending}
                  data-testid={`demo-login-${user.role}`}
                  onClick={() => {
                    setChosen(user.id);
                    setError(null);
                    startTransition(async () => {
                      const result = await signInAsDemoUser(user.id);
                      if (result?.error) setError(result.error);
                    });
                  }}
                  className={cn(
                    "group flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-card px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] hover:border-foreground/20 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-wait disabled:opacity-70",
                    chosen === user.id && pending && "border-highlight/60",
                  )}
                >
                  <Avatar name={user.fullName} className="size-9 text-xs" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {ROLE_LABELS[user.role]}
                      <span className="truncate font-normal text-muted-foreground">· {user.fullName}</span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{user.blurb}</span>
                  </span>
                  {chosen === user.id && pending ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  ) : (
                    <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  )}
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            {usingDatabase
              ? "Each person signs in to their own account, so the database decides what they can see."
              : "Each person sees only what their role allows. Google Workspace sign-in for staff and email links for clients and crew switch on once accounts are set up."}
          </p>
        </>
      )}
    </div>
  );
}
