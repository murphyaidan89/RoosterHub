"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play, Trash2 } from "lucide-react";

import { removeCustomAgent } from "@/app/actions/admin";
import { runAgentNowAction } from "@/app/actions/agents";
import { AiLabel } from "@/components/ai/ai-label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Prose } from "@/components/ui/prose";

/** "Run now" on an agent card, for agents with no button elsewhere in the hub, plus Remove for custom ones. */
export function AgentRunNow({ agentId, custom }: { agentId: string; custom: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<{ text: string; mock: boolean; sources: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const run = () =>
    start(async () => {
      setError(null);
      const response = await runAgentNowAction(agentId, instruction);
      if (!response.ok) return setError(response.error);
      setResult(response);
      router.refresh();
    });

  const remove = () =>
    start(async () => {
      const response = await removeCustomAgent(agentId);
      if (!response.ok) return setError(response.error);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <Textarea aria-label="What should it do this time?" placeholder="Optional: what should it do this time?" className="min-h-14 text-sm" value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={2000} />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={run} disabled={pending} data-testid={`run-${agentId}`}>
          <Play /> {pending ? "Running…" : "Run now"}
        </Button>
        {custom &&
          (confirmRemove ? (
            <>
              <Button size="sm" variant="destructive" onClick={remove} disabled={pending}>
                Yes, remove it
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)} disabled={pending}>
                Keep it
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)} disabled={pending}>
              <Trash2 /> Remove
            </Button>
          ))}
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>
      {result && (
        <div className="rounded-md border bg-muted/40 p-3 text-sm" data-testid={`run-result-${agentId}`}>
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <AiLabel />
            {result.mock ? "Built-in draft: no AI key is set, so this came from the records alone." : "Written by AI. Check it before acting on it."}
          </div>
          <Prose text={result.text} />
          {result.sources.length > 0 && (
            <ul className="mt-2 text-xs text-muted-foreground">
              {result.sources.slice(0, 6).map((url) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noreferrer" className="underline">
                    {url}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
