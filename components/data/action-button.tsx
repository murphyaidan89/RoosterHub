"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Outcome = { ok: true; message: string; id?: string } | { ok: false; error: string };

/**
 * A button that runs a server action (usually an agent) and shows what
 * happened underneath. `then` navigates afterwards, with {id} replaced by the
 * created record's id.
 */
export function ActionButton({
  action,
  label,
  variant = "outline",
  ai = false,
  then,
  className,
  confirm,
}: {
  action: () => Promise<Outcome>;
  label: string;
  variant?: "default" | "outline" | "secondary" | "ghost" | "brand";
  ai?: boolean;
  then?: string;
  className?: string;
  confirm?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Outcome | null>(null);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Button
        size="sm"
        variant={variant}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const outcome = await action();
            setResult(outcome);
            if (outcome.ok && then) router.push(then.replace("{id}", outcome.id ?? ""));
            else router.refresh();
          });
        }}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : ai ? <Sparkles className="size-3.5 text-agent" /> : null}
        {label}
      </Button>
      {result && (
        <p role="status" className={cn("max-w-md whitespace-pre-line text-xs", result.ok ? "text-muted-foreground" : "text-destructive")}>
          {result.ok ? result.message : result.error}
        </p>
      )}
    </div>
  );
}
