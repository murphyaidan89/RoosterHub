"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { cn } from "@/lib/utils";

/** The project code (M26-4821) as a badge; click to copy it for an email, invoice or file name. */
export function ProjectCode({ code, className }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      data-testid="project-code"
      title="Project code: click to copy"
      onClick={() => {
        void navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-highlight/40 bg-highlight-soft px-2 py-0.5 font-mono text-xs font-semibold tracking-wide text-foreground hover:border-highlight",
        className,
      )}
    >
      {code}
      {copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3 opacity-60" aria-hidden />}
      <span className="sr-only">{copied ? "Copied" : "Copy project code"}</span>
    </button>
  );
}
