"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Loader2, Mail } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signInAsDemoUser } from "@/lib/auth/actions";
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}

export function SignInPanel({ demoMode, usingDatabase }: { demoMode: boolean; usingDatabase: boolean }) {
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <Button variant="outline" size="lg" disabled className="w-full justify-center">
          <GoogleGlyph /> Continue with Google
          <span className="ml-auto text-[11px] font-normal text-muted-foreground">Phase 1</span>
        </Button>
        <div className="flex gap-2">
          <Input type="email" placeholder="you@company.ie" disabled aria-label="Email for a magic link" />
          <Button variant="outline" disabled className="shrink-0">
            <Mail /> Send link
          </Button>
        </div>
      </div>

      {demoMode && (
        <>
          <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            Demo mode · pick a role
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
              ? "Each role signs in as a real demo account, so the database decides what it can see."
              : "No database is connected, so demo sign-in uses a signed session cookie. Connect Supabase to apply row-level security."}
          </p>
        </>
      )}
    </div>
  );
}
