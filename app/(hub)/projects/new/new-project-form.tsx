"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, X } from "lucide-react";

import { quickCreate } from "@/app/actions/options";
import { createProject } from "@/app/actions/projects";
import { PlaceSearch, type Place } from "@/components/places/place-search";
import { WeatherPreview } from "@/components/places/weather-preview";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { OPTIONS, TIER_NAMES } from "@/lib/labels";
import type { ProjectTemplate, Tier } from "@/lib/db/types";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };
type Pack = { template: string; tier: string; name: string; positioning: string; shootDays: number; deliverables: number };

export function NewProjectForm({
  clients,
  people,
  locations,
  packages,
  me,
  canAddClient,
}: {
  clients: Option[];
  people: Option[];
  locations: (Option & { address: string; lat: number; lng: number })[];
  packages: Pack[];
  me: string;
  canAddClient: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [template, setTemplate] = useState<ProjectTemplate>("golf");
  const [tier, setTier] = useState<Tier | "">("eagle");
  const [producerId, setProducerId] = useState(me);
  const [place, setPlace] = useState<Place | null>(null);
  const [dates, setDates] = useState<string[]>([""]);
  const [backupDate, setBackupDate] = useState("");
  const [outdoor, setOutdoor] = useState(true);
  const [summary, setSummary] = useState("");

  const pack = packages.find((row) => row.template === template && row.tier === tier);

  const known: Place[] = locations.filter((row) => row.lat !== 0 || row.lng !== 0).map((row) => ({ id: row.id, name: row.name, address: row.address, lat: row.lat, lng: row.lng }));

  const submit = () =>
    start(async () => {
      const result = await createProject({
        name,
        clientId,
        template,
        tier: tier || null,
        producerId: producerId || null,
        locationId: place?.id ?? null,
        newPlace: place && !place.id ? { name: place.name, address: place.address, lat: place.lat, lng: place.lng } : null,
        shootDates: dates.filter(Boolean),
        backupDate: backupDate || null,
        outdoor,
        summary: summary || null,
      });
      if (!result.ok) setError(result.error);
      else router.push(`/projects/${result.id}`);
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-6">
        <Card className="grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="text-sm font-semibold sm:col-span-2">1. The basics</h2>
          <Field label="Project name" className="sm:col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spring membership film" />
          </Field>
          <Field label="Client" hint={canAddClient ? "Type a new name to add a client." : undefined}>
            <Combobox
              aria-label="Client"
              options={clients.map((client) => ({ value: client.id, label: client.name }))}
              value={clientId || null}
              onChange={(value) => setClientId(value ?? "")}
              placeholder="Choose a client"
              createNoun="client"
              onCreate={
                canAddClient
                  ? async (label) => {
                      const result = await quickCreate({ table: "clients", name: label });
                      if (!result.ok) {
                        setError(result.error);
                        return null;
                      }
                      router.refresh();
                      return { value: result.data.id, label: result.data.label };
                    }
                  : undefined
              }
            />
          </Field>
          <Field label="Producer">
            <Combobox
              aria-label="Producer"
              options={people.map((person) => ({ value: person.id, label: person.name }))}
              value={producerId || null}
              onChange={(value) => setProducerId(value ?? "")}
              placeholder="Choose a producer"
            />
          </Field>
          <Field label="Summary" className="sm:col-span-2">
            <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="What the client wants and why. The deck agent uses this for its first draft." />
          </Field>
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <h2 className="text-sm font-semibold">2. Template and package</h2>
          <div className="grid gap-2 sm:grid-cols-4">
            {OPTIONS.template.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={() => setTemplate(option.value as ProjectTemplate)}
                className={cn("rounded-md border px-3 py-2 text-left text-sm", template === option.value ? "border-highlight bg-highlight-soft" : "hover:bg-accent")}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["birdie", "eagle", "albatross"] as Tier[]).map((value) => {
              const option = packages.find((row) => row.template === template && row.tier === value);
              return (
                <button
                  type="button"
                  key={value}
                  onClick={() => setTier(value)}
                  className={cn("flex flex-col gap-1 rounded-md border p-3 text-left", tier === value ? "border-highlight bg-highlight-soft" : "hover:bg-accent")}
                >
                  <span className="text-sm font-medium">{TIER_NAMES[template][value]}</span>
                  <span className="text-xs text-muted-foreground">{option ? `${option.shootDays} shoot day${option.shootDays === 1 ? "" : "s"}, ${option.deliverables} deliverables` : "Custom scope"}</span>
                </button>
              );
            })}
          </div>
          {pack && <p className="text-sm text-muted-foreground">{pack.positioning}</p>}
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <h2 className="text-sm font-semibold">3. Location</h2>
          <Field label="Where's the shoot?" hint="Start typing: places we've filmed before come first, then golf clubs, hotels, venues, towns and Eircodes.">
            <PlaceSearch value={place} onChange={setPlace} known={known} ariaLabel="Location" mapHeight={220} />
          </Field>
          {place && !place.id && <p className="text-xs text-muted-foreground">A new location. It&apos;s saved with the project; add parking and contacts on it afterwards.</p>}
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <h2 className="text-sm font-semibold">4. Shoot dates</h2>
          {dates.map((date, index) => (
            <div key={index} className="flex items-end gap-2">
              <Field label={`Shoot day ${index + 1}`} className="flex-1">
                <Input type="date" value={date} onChange={(e) => setDates((prev) => prev.map((d, i) => (i === index ? e.target.value : d)))} />
              </Field>
              {dates.length > 1 && (
                <Button type="button" variant="ghost" size="icon" aria-label="Remove day" onClick={() => setDates((prev) => prev.filter((_, i) => i !== index))}>
                  <X className="size-4" />
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setDates((prev) => [...prev, ""])}>
            <Plus className="size-4" /> Add a day
          </Button>
          <Field label="Backup date for day 1 (for weather)">
            <Input type="date" value={backupDate} onChange={(e) => setBackupDate(e.target.value)} />
          </Field>
          <WeatherPreview
            place={place}
            dates={[...dates, backupDate]}
            labels={Object.fromEntries([...dates.map((date, index) => [date, `Day ${index + 1}`]), ...(backupDate ? [[backupDate, "Backup"]] : [])])}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={outdoor} onChange={(e) => setOutdoor(e.target.checked)} /> Mostly outdoors (weather checks on)
          </label>
        </Card>
      </div>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <Card className="flex flex-col gap-3 p-5 text-sm">
          <h2 className="font-semibold">What gets set up</h2>
          <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
            <li>A task plan for the {OPTIONS.template.find((o) => o.value === template)?.label.toLowerCase()} template, dated around your shoot</li>
            <li>{dates.filter(Boolean).length || "Your"} shoot day{dates.filter(Boolean).length === 1 ? "" : "s"} with a starter running order</li>
            <li>{pack ? `${pack.deliverables} deliverables from the package` : "Deliverables you add yourself"}</li>
            <li>The deck, with AI-drafted sections for the team to edit</li>
            <li>Budget and billing schedule (Leadership & Ops)</li>
          </ul>
          {error && <p className="text-destructive" role="alert">{error}</p>}
          <Button onClick={submit} disabled={pending} data-testid="create-project">
            {pending && <Loader2 className="size-4 animate-spin" />} {pending ? "Setting up the project…" : "Create project"}
          </Button>
        </Card>
      </aside>
    </div>
  );
}
