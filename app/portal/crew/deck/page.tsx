import type { Metadata } from "next";
import Link from "next/link";
import { MapPreview } from "@/components/places/map-preview";
import { ExternalLink, Phone } from "lucide-react";

import { Empty, Panel } from "@/components/dashboard/parts";
import { DeckView } from "@/components/deck/deck-view";
import { ShotList } from "@/components/portal/crew-forms";
import { PortalPage } from "@/components/portal/portal-page";
import { Button } from "@/components/ui/button";
import { getWeatherAdapter } from "@/integrations/weather";
import { formatDayDate, isoInDays } from "@/lib/dates";
import { loadDeck } from "@/lib/deck/load";
import { anyHub } from "@/lib/hub";
import { crewContext } from "@/lib/portal";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shoot-day deck" };

export default async function Page({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const hub = await anyHub();
  const { mine, dayOf, projectOf, crew, bookings } = await crewContext(hub);
  const today = isoInDays(0);
  const days = [...new Set(mine.filter((row) => row.status === "confirmed").map((row) => row.shootDayId))]
    .map((id) => dayOf.get(id))
    .filter((day): day is NonNullable<typeof day> => Boolean(day))
    .sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = days.filter((day) => day.date >= today);
  const { day: chosen } = await searchParams;
  const day = days.find((row) => row.id === chosen) ?? upcoming[0] ?? days[days.length - 1];

  if (!day) {
    return (
      <PortalPage title="Shoot-day deck">
        <Empty>Your shoot-day deck appears here once you&apos;re confirmed on a shoot.</Empty>
      </PortalPage>
    );
  }
  const project = projectOf.get(day.projectId);
  const [locations, shots] = await Promise.all([hub.load("locations"), hub.load("shots")]);
  const location = locations.find((row) => row.id === day.locationId);
  const forecast = await getWeatherAdapter().forecast({ name: location?.name ?? day.location, lat: location?.lat ?? 53.35, lng: location?.lng ?? -6.26 }, day.date, today);
  const team = bookings.filter((row) => row.shootDayId === day.id && row.status === "confirmed" && !row.backup);
  const deck = await loadDeck(hub, day.projectId);
  const dayShots = shots.filter((row) => row.projectId === day.projectId && (row.shootDayId === day.id || row.shootDayId === null)).sort((a, b) => a.number - b.number);

  return (
    <PortalPage title={`${location?.name ?? day.location} · ${formatDayDate(day.date)}`} description={`${project?.name ?? ""} · day ${day.dayNumber} · call ${day.callTime}`}>
      {days.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {days.map((row) => (
            <Link key={row.id} href={`/portal/crew/deck?day=${row.id}`} className={cn("rounded-full border px-3 py-1 text-sm", row.id === day.id && "border-highlight bg-highlight-soft")}>
              {formatDayDate(row.date)}
            </Link>
          ))}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Where and when">
          <div className="flex flex-col gap-2 text-sm">
            <span>
              <strong>Call</strong> {day.callTime}
              {day.firstShot ? ` · first shot ${day.firstShot}` : ""}
              {day.wrapTime ? ` · wrap ${day.wrapTime}` : ""}
            </span>
            {location && <span>{location.address}</span>}
            {location?.reportTo && <span>Report to: {location.reportTo}</span>}
            {location?.parking && <span>Parking: {location.parking}</span>}
            {location?.nearestAe && <span>Nearest A&amp;E: {location.nearestAe}</span>}
            {location && (
              <Button asChild size="sm" variant="outline" className="mt-1 self-start">
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`} target="_blank" rel="noreferrer">
                  Directions <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            {location && <MapPreview place={location} height={200} links={false} className="mt-2" />}
          </div>
        </Panel>
        <Panel title="Weather">
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{forecast.summary}</span>
            <span>
              {forecast.tempC}°C · rain {forecast.rainPct}% · wind {forecast.windMph} mph
            </span>
            <span className="text-xs text-muted-foreground">
              Sunrise {forecast.sunrise} · sunset {forecast.sunset} · golden hour {forecast.goldenHour}
            </span>
          </div>
        </Panel>
        <Panel title="Running order">
          <ol className="flex flex-col gap-1.5 text-sm">
            {day.runningOrder.map((item, index) => (
              <li key={index} className="flex gap-3">
                <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{item.time}</span>
                {item.item}
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Crew on the day">
          <ul className="flex flex-col gap-2 text-sm">
            {team.map((row) => {
              const member = crew.find((c) => c.id === row.crewId);
              return (
                <li key={row.id} className="flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{member?.name ?? "Crew"}</span> <span className="text-muted-foreground">· {row.role}</span>
                  </span>
                  {member?.phone && (
                    <a href={`tel:${member.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                      <Phone className="size-3" /> {member.phone}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Shot list" description="Tick shots off as you get them." className="lg:col-span-2">
          {dayShots.length ? <ShotList shots={dayShots.map((shot) => ({ id: shot.id, number: shot.number, description: shot.description, place: shot.place, timeOfDay: shot.timeOfDay, done: shot.done }))} /> : <Empty>No shot list yet.</Empty>}
        </Panel>
      </div>
      {deck.sections.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">The deck</h2>
          <DeckView sections={deck.sections} projectId={day.projectId} mode="crew" />
        </section>
      )}
    </PortalPage>
  );
}
