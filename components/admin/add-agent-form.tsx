"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Plus, X } from "lucide-react";

import { createCustomAgent } from "@/app/actions/admin";
import { AGENT_MODELS, CUSTOM_AGENT_TOOLS } from "@/agents/options";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const STARTER_PROMPT = `You help the team at Maverick Social with ...

When you run:
1. Look at ...
2. Write ...

Keep it short and specific. Use only the records you're given and say when something is missing.`;

/** Settings → Agents → "Add AI agent": a new agent with a name, instructions, model, tools and limits. */
export function AddAgentForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [prompt, setPrompt] = useState(STARTER_PROMPT);
  const [model, setModel] = useState<string>(AGENT_MODELS[0].id);
  const [level, setLevel] = useState<1 | 2 | 3>(1);
  const [tools, setTools] = useState<string[]>(["hub.read"]);
  const [touches, setTouches] = useState(false);
  const [budget, setBudget] = useState("10");

  const reset = () => {
    setName("");
    setPurpose("");
    setPrompt(STARTER_PROMPT);
    setModel(AGENT_MODELS[0].id);
    setLevel(1);
    setTools(["hub.read"]);
    setTouches(false);
    setBudget("10");
    setError(null);
  };

  if (!open)
    return (
      <Button variant="highlight" size="lg" onClick={() => setOpen(true)} data-testid="add-agent">
        <Plus className="size-5" strokeWidth={2.5} /> Add AI agent
      </Button>
    );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    start(async () => {
      const result = await createCustomAgent({
        name,
        purpose,
        prompt,
        model,
        level,
        tools: tools as ("hub.read" | "web.search")[],
        touchesMoneyOrMessages: touches,
        budgetEuro: Number(budget) || 0,
      });
      if (!result.ok) return setError(result.error);
      reset();
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <Card className="p-5" data-testid="add-agent-form">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-semibold">
              <Bot className="size-4" /> New AI agent
            </h3>
            <p className="text-sm text-muted-foreground">It appears with the other agents below. Run it from its card whenever you need it.</p>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setOpen(false)}>
            <X />
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" htmlFor="agent-name">
            <Input id="agent-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brief checker" maxLength={60} required />
          </Field>
          <Field label="What it does, in one line" htmlFor="agent-purpose">
            <Input id="agent-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Checks new briefs for missing details" maxLength={240} required />
          </Field>
        </div>
        <Field label="Instructions" htmlFor="agent-prompt" hint="Write it like a note to a new team member: what to look at, what to produce and what to avoid.">
          <Textarea id="agent-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} className="min-h-40 font-mono text-xs" required />
        </Field>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Model" htmlFor="agent-model">
            <Select id="agent-model" value={model} onChange={(e) => setModel(e.target.value)}>
              {AGENT_MODELS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="How much it may do" htmlFor="agent-level">
            <Select id="agent-level" value={level} onChange={(e) => setLevel(Number(e.target.value) as 1 | 2 | 3)}>
              <option value={1}>Level 1: read and inform</option>
              <option value={2}>Level 2: draft for approval</option>
              {!touches && <option value={3}>Level 3: act within limits</option>}
            </Select>
          </Field>
          <Field label="Monthly budget (€)" htmlFor="agent-budget" hint="It pauses itself when this is used up.">
            <Input id="agent-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">What it can use</legend>
          {CUSTOM_AGENT_TOOLS.map((tool) => (
            <label key={tool.id} className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-0.5" checked={tools.includes(tool.id)} onChange={(e) => setTools(e.target.checked ? [...tools, tool.id] : tools.filter((id) => id !== tool.id))} />
              <span>
                {tool.label}
                <span className="block text-xs text-muted-foreground">{tool.hint}</span>
              </span>
            </label>
          ))}
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={touches}
              onChange={(e) => {
                setTouches(e.target.checked);
                if (e.target.checked && level === 3) setLevel(2);
              }}
            />
            <span>
              It writes messages to clients or crew, or deals with money or usage rights
              <span className="block text-xs text-muted-foreground">Then it can only ever draft for approval (level 2).</span>
            </span>
          </label>
        </fieldset>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add agent"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
