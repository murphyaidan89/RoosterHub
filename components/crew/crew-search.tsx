"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, Search, Sparkles } from "lucide-react";

import { actOnSearchResult, runCrewSearch } from "@/app/actions/agents";
import { searchPlaces } from "@/app/actions/projects";
import { AiLabel } from "@/components/ai/ai-label";
import { TonePill } from "@/components/data/pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type SearchResultData = {
  id: string;
  name: string;
  role: string;
  baseTown: string;
  distanceMiles: number;
  inDatabase: boolean;
  availability: string;
  experience: string;
  workedWithUs: boolean;
  sourceUrl: string;
  portfolioUrl: string | null;
  rank: number;
  note: string | null;
  flags: string[];
  action: string;
};

export type SearchData = { id: string; centreName: string; radiusMiles: number; roles: string[]; dates: string[]; summary: string | null; createdAt: string; results: SearchResultData[] };

const ROLES = ["Director of photography", "Camera operator", "Drone pilot", "Sound recordist", "Photographer", "Camera assistant", "Editor", "Gaffer", "Hair & make-up", "Producer"];

/**
 * Crew search by location (docs/crew-finder-agent.md): roles, a radius in
 * miles and dates. The crew finder checks the database first, then the web,
 * and ranks by fit. Holds and emails go through people and the approval queue.
 */
export function CrewSearch({
  projectId,
  defaultCentre,
  dates,
  searches,
}: {
  projectId: string | null;
  defaultCentre: { name: string; lat: number; lng: number } | null;
  dates: string[];
  searches: SearchData[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [centre, setCentre] = useState(defaultCentre);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<{ name: string; lat: number; lng: number }[]>([]);
  const [roles, setRoles] = useState<string[]>(["Drone pilot"]);
  const [radius, setRadius] = useState(60);
  const [message, setMessage] = useState<string | null>(null);
  const [openSearch, setOpenSearch] = useState<string | null>(searches[0]?.id ?? null);

  const run = () =>
    start(async () => {
      if (!centre) return setMessage("Choose where the shoot is first.");
      const result = await runCrewSearch({ projectId, centreName: centre.name, lat: centre.lat, lng: centre.lng, radiusMiles: radius, roles, dates });
      setMessage(result.ok ? result.message : result.error);
      if (result.ok) {
        setOpenSearch(result.id ?? null);
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-agent" />
          <h3 className="text-sm font-semibold">Find crew near the shoot</h3>
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_10rem]">
          <Field label="Centre of the search">
            {centre ? (
              <div className="flex items-center justify-between rounded-md border px-3 py-1.5 text-sm">
                {centre.name}
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setCentre(null)}>
                  Change
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Town, club or venue" />
                  <Button type="button" variant="outline" onClick={() => start(async () => setPlaces(await searchPlaces(query)))}>
                    <Search className="size-4" />
                  </Button>
                </div>
                {places.map((place) => (
                  <button key={place.name} type="button" className="rounded-md border px-3 py-1.5 text-left text-sm hover:bg-accent" onClick={() => setCentre(place)}>
                    {place.name}
                  </button>
                ))}
              </div>
            )}
          </Field>
          <Field label="Radius">
            <Select value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
              {[20, 40, 60, 100, 150, 250].map((miles) => (
                <option key={miles} value={miles}>
                  {miles} miles
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">Roles</span>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]))}
                className={cn("rounded-full border px-3 py-1 text-xs", roles.includes(role) && "border-highlight bg-highlight-soft")}
              >
                {role}
              </button>
            ))}
          </div>
        </div>
        {dates.length > 0 && <p className="text-xs text-muted-foreground">Checks availability on {dates.map(formatDate).join(", ")}.</p>}
        <div className="flex items-center gap-3">
          <Button onClick={run} disabled={pending || roles.length === 0} data-testid="run-crew-search">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Search
          </Button>
          {message && <span className="text-sm text-muted-foreground">{message}</span>}
        </div>
      </Card>

      {searches.map((search) => (
        <Card key={search.id} className="flex flex-col gap-3 p-5">
          <button type="button" className="flex flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpenSearch(openSearch === search.id ? null : search.id)}>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                {search.roles.join(", ")} within {search.radiusMiles} miles of {search.centreName} <AiLabel />
              </div>
              <div className="text-xs text-muted-foreground">
                {search.summary} · {formatDate(search.createdAt)}
              </div>
            </div>
            <span className="text-xs text-muted-foreground">{openSearch === search.id ? "Hide" : "Show"} results</span>
          </button>
          {openSearch === search.id && <Results results={search.results} />}
        </Card>
      ))}
    </div>
  );
}

function Results({ results }: { results: SearchResultData[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<Record<string, string>>({});
  const roles = [...new Set(results.map((row) => row.role))];
  const act = (id: string, action: "added" | "pencilled" | "emailed") =>
    start(async () => {
      const result = await actOnSearchResult(id, action);
      setNote((prev) => ({ ...prev, [id]: result.ok ? result.message : result.error }));
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-4">
      {roles.map((role) => (
        <div key={role} className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{role}</h4>
          <ul className="divide-y rounded-md border">
            {results
              .filter((row) => row.role === role)
              .sort((a, b) => a.rank - b.rank)
              .map((row) => (
                <li key={row.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {row.name}
                      <TonePill tone={row.inDatabase ? "good" : "info"}>{row.inDatabase ? "In our database" : "Found on the web"}</TonePill>
                      {row.workedWithUs && <TonePill tone="accent">Worked with us</TonePill>}
                      <TonePill tone={row.availability === "free" ? "good" : row.availability === "unknown" ? "muted" : "warn"}>
                        {row.availability === "free" ? "Free" : row.availability === "pencilled" ? "Pencilled elsewhere" : row.availability === "booked" ? "Booked" : "Availability unknown"}
                      </TonePill>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {row.baseTown} · {row.distanceMiles} miles · {row.experience}
                    </span>
                    {row.note && <span className="text-xs">{row.note}</span>}
                    {row.flags.length > 0 && <span className="text-xs text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]">Check: {row.flags.join(", ")}</span>}
                    {note[row.id] && <span className="text-xs text-muted-foreground">{note[row.id]}</span>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {(row.portfolioUrl || !row.inDatabase) && (
                      <Button asChild size="sm" variant="ghost">
                        <a href={row.portfolioUrl ?? row.sourceUrl} target="_blank" rel="noreferrer">
                          Work <ExternalLink className="size-3" />
                        </a>
                      </Button>
                    )}
                    {!row.inDatabase && row.action !== "added" && (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => act(row.id, "added")}>
                        Add to database
                      </Button>
                    )}
                    {row.inDatabase && row.action !== "pencilled" && (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => act(row.id, "pencilled")}>
                        Pencil in
                      </Button>
                    )}
                    {row.action !== "emailed" ? (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => act(row.id, "emailed")}>
                        Draft email
                      </Button>
                    ) : (
                      <TonePill tone="info">Email in Approvals</TonePill>
                    )}
                    {row.action === "pencilled" && <TonePill tone="good">Pencilled</TonePill>}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
