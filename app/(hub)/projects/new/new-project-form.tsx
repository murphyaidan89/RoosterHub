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
import { Checkbox, Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { OPTIONS, TIER_NAMES } from "@/lib/labels";
import type { ProjectTemplate, Tier } from "@/lib/db/types";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };
type PackItem = { title: string; platform: string; aspect: string; durationSec: number; count: number };
type Pack = { template: string; tier: string; name: string; positioning: string; shootDays: number; deliverables: number; items: PackItem[]; price: string | null };
type DeliverableChoice = { key: string; title: string; platform: string; aspect: string; durationSec: number; on: boolean };
type LinkRow = { label: string; url: string; kind: string };

/** One tickable row per deliverable in the package ("Reel 1", "Reel 2"…). */
function choicesFor(pack: Pack | undefined): DeliverableChoice[] {
  return (pack?.items ?? []).flatMap((item, index) =>
    Array.from({ length: item.count }, (_, i) => ({
      key: `${index}-${i}`,
      title: item.count > 1 ? `${item.title} ${i + 1}` : item.title,
      platform: item.platform,
      aspect: item.aspect,
      durationSec: item.durationSec,
      on: true,
    })),
  );
}

const LINK_KINDS = [
  ["doc", "Doc"],
  ["reference", "Reference"],
  ["deck", "Deck"],
  ["asset", "Asset"],
  ["folder", "Folder"],
  ["other", "Other"],
] as const;

export function NewProjectForm({
  clients,
  people,
  locations,
  packages,
  me,
  canAddClient,
  isLeadership,
}: {
  clients: Option[];
  people: Option[];
  locations: (Option & { address: string; lat: number; lng: number })[];
  packages: Pack[];
  me: string;
  canAddClient: boolean;
  isLeadership: boolean;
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
  const [budget, setBudget] = useState("");
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [links, setLinks] = useState<LinkRow[]>([{ label: "", url: "", kind: "doc" }]);
  const [newDeliverable, setNewDeliverable] = useState({ title: "", platform: "Instagram", aspect: "9:16" });

  const packFor = (t: string, r: string) => packages.find((row) => row.template === t && row.tier === r);
  const pack = packFor(template, tier);
  const [deliverables, setDeliverables] = useState<DeliverableChoice[]>(() => choicesFor(pack));
  const chooseTemplate = (value: ProjectTemplate) => {
    setTemplate(value);
    setDeliverables(choicesFor(packFor(value, tier)));
  };
  const chooseTier = (value: Tier) => {
    setTier(value);
    setDeliverables(choicesFor(packFor(template, value)));
  };
  const addDeliverable = () => {
    if (!newDeliverable.title.trim()) return;
    setDeliverables((prev) => [...prev, { key: `new-${Date.now()}`, title: newDeliverable.title.trim(), platform: newDeliverable.platform.trim(), aspect: newDeliverable.aspect.trim(), durationSec: 30, on: true }]);
    setNewDeliverable((prev) => ({ ...prev, title: "" }));
  };
  const ticked = deliverables.filter((row) => row.on);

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
        budget: isLeadership && budget.trim() ? Number(budget.replace(/[^0-9.]/g, "")) : null,
        contact: contact.name || contact.email || contact.phone ? contact : null,
        deliverables: ticked.map(({ title, platform, aspect, durationSec }) => ({ title, platform, aspect, durationSec })),
        links: links.filter((link) => link.url.trim()).map((link) => ({ label: link.label.trim(), url: link.url.trim(), kind: link.kind })),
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
          <Field label="Client contact name">
            <Input value={contact.name} onChange={(e) => setContact((prev) => ({ ...prev, name: e.target.value }))} placeholder="e.g. Aoife Brennan" autoComplete="off" />
          </Field>
          <Field label="Client contact email">
            <Input type="email" value={contact.email} onChange={(e) => setContact((prev) => ({ ...prev, email: e.target.value }))} placeholder="name@club.ie" autoComplete="off" />
          </Field>
          <Field label="Client contact phone">
            <Input type="tel" value={contact.phone} onChange={(e) => setContact((prev) => ({ ...prev, phone: e.target.value }))} placeholder="+353 87 …" autoComplete="off" />
          </Field>
          {isLeadership && (
            <Field label="Budget" hint={pack?.price ? `Leave empty to use the package price, ${pack.price}.` : "What the client is paying. Leadership & Ops only."}>
              <Input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder={pack?.price ?? "e.g. 12500"} data-testid="project-budget" />
            </Field>
          )}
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
                onClick={() => chooseTemplate(option.value as ProjectTemplate)}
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
                  onClick={() => chooseTier(value)}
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

        <Card className="flex flex-col gap-3 p-5" data-testid="deliverables-picker">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Deliverables</h2>
            <span className="text-xs text-muted-foreground">{ticked.length} ticked</span>
          </div>
          <p className="text-xs text-muted-foreground">From the package. Untick anything this client isn&apos;t getting, or add extras below. You can change them on the project later too.</p>
          {deliverables.length > 0 ? (
            <ul className="flex flex-col divide-y rounded-md border">
              {deliverables.map((row) => (
                <li key={row.key}>
                  <label className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Checkbox checked={row.on} onChange={(e) => setDeliverables((prev) => prev.map((d) => (d.key === row.key ? { ...d, on: e.target.checked } : d)))} />
                    <span className={cn("flex-1", !row.on && "text-muted-foreground line-through")}>{row.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {[row.platform, row.aspect].filter(Boolean).join(" · ")}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">No package deliverables. Add what the client is getting below.</p>
          )}
          <div className="grid gap-2 sm:grid-cols-[1fr_9rem_6rem_auto] sm:items-end">
            <Field label="Add a deliverable">
              <Input value={newDeliverable.title} onChange={(e) => setNewDeliverable((prev) => ({ ...prev, title: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addDeliverable())} placeholder="e.g. Behind-the-scenes reel" />
            </Field>
            <Field label="Platform">
              <Input value={newDeliverable.platform} onChange={(e) => setNewDeliverable((prev) => ({ ...prev, platform: e.target.value }))} />
            </Field>
            <Field label="Aspect">
              <Input value={newDeliverable.aspect} onChange={(e) => setNewDeliverable((prev) => ({ ...prev, aspect: e.target.value }))} />
            </Field>
            <Button type="button" variant="outline" onClick={addDeliverable} disabled={!newDeliverable.title.trim()}>
              <Plus className="size-4" /> Add
            </Button>
          </div>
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

        <Card className="flex flex-col gap-3 p-5" data-testid="project-links">
          <h2 className="text-sm font-semibold">5. Attachments and links</h2>
          <p className="text-xs text-muted-foreground">Paste links to the brief, references, decks and assets (Google Drive, Dropbox, Frame.io, Docs, websites). Files stay where they are; the hub keeps the link.</p>
          {links.map((link, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_8rem_auto] sm:items-end">
              <Field label={index === 0 ? "Name" : `Name ${index + 1}`}>
                <Input value={link.label} onChange={(e) => setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)))} placeholder="e.g. Client brief" />
              </Field>
              <Field label={index === 0 ? "Link" : `Link ${index + 1}`}>
                <Input type="url" value={link.url} onChange={(e) => setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))} placeholder="https://…" />
              </Field>
              <Field label={index === 0 ? "Type" : `Type ${index + 1}`}>
                <Select value={link.kind} onChange={(e) => setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, kind: e.target.value } : l)))}>
                  {LINK_KINDS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove link" onClick={() => setLinks((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : [{ label: "", url: "", kind: "doc" }]))}>
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setLinks((prev) => [...prev, { label: "", url: "", kind: "reference" }])}>
            <Plus className="size-4" /> Add a link
          </Button>
        </Card>
      </div>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <Card className="flex flex-col gap-3 p-5 text-sm">
          <h2 className="font-semibold">What gets set up</h2>
          <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
            <li>A task plan for the {OPTIONS.template.find((o) => o.value === template)?.label.toLowerCase()} template, dated around your shoot</li>
            <li>{dates.filter(Boolean).length || "Your"} shoot day{dates.filter(Boolean).length === 1 ? "" : "s"} with a starter running order</li>
            <li>{ticked.length ? `${ticked.length} deliverable${ticked.length === 1 ? "" : "s"}` : "No deliverables yet (add them on the project)"}</li>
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
