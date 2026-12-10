"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { updateAgentSetting } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function AgentControls({ agentId, paused, level, budgetEuro, maxLevel }: { agentId: string; paused: boolean; level: number; budgetEuro: number; maxLevel: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [budget, setBudget] = useState(String(budgetEuro));
  const [message, setMessage] = useState<string | null>(null);
  const save = (input: Parameters<typeof updateAgentSetting>[1]) =>
    start(async () => {
      const result = await updateAgentSetting(agentId, input);
      setMessage(result.ok ? null : result.error);
      router.refresh();
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant={paused ? "default" : "outline"} disabled={pending} onClick={() => save({ paused: !paused })}>
        {paused ? "Turn on" : "Pause"}
      </Button>
      <Select aria-label="Autonomy level" className="h-8 w-auto text-xs" value={level} disabled={pending} onChange={(e) => save({ level: Number(e.target.value) as 1 | 2 | 3 })}>
        <option value={1}>Level 1: read and inform</option>
        <option value={2}>Level 2: draft for approval</option>
        {maxLevel >= 3 && <option value={3}>Level 3: act within limits</option>}
      </Select>
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        €
        <Input aria-label="Monthly budget in euro" className="h-8 w-20 text-xs" value={budget} onChange={(e) => setBudget(e.target.value)} onBlur={() => Number(budget) !== budgetEuro && save({ budgetEuro: Number(budget) || 0 })} />
        a month
      </label>
      {message && <span className="text-xs text-destructive">{message}</span>}
    </div>
  );
}
