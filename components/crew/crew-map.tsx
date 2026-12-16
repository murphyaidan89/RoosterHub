"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type * as Leaflet from "leaflet";

import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type CrewPin = { id: string; name: string; role: string; roles: string[]; baseTown: string; lat: number; lng: number; travelRadiusMiles: number };
export type LocationPin = { id: string; name: string; address: string; lat: number; lng: number; shoots: string[] };

const CREW_COLOUR = "#e0559a";
const LOCATION_COLOUR = "#3b82f6";
const CHOSEN_COLOUR = "#f5b301";

function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function pinIcon(L: typeof Leaflet, colour: string, label: string, big = false) {
  const size = big ? 34 : 26;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `<div title="${escape(label)}" style="width:${size}px;height:${size}px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))"><svg viewBox="0 0 24 24" width="${size}" height="${size}"><path fill="${colour}" stroke="#fff" stroke-width="1.5" d="M12 1.5c-4.4 0-8 3.4-8 7.8 0 5.6 8 13.2 8 13.2s8-7.6 8-13.2c0-4.4-3.6-7.8-8-7.8z"/><circle cx="12" cy="9.3" r="3" fill="#fff"/></svg></div>`,
  });
}

/** Crew in the same town would sit on one spot: fan them out a little so each pin can be clicked. */
function spread(crew: CrewPin[]): (CrewPin & { at: [number, number] })[] {
  const groups = new Map<string, CrewPin[]>();
  for (const member of crew) {
    const key = `${member.lat.toFixed(3)},${member.lng.toFixed(3)}`;
    groups.set(key, [...(groups.get(key) ?? []), member]);
  }
  return [...groups.values()].flatMap((group) =>
    group.map((member, index) => {
      if (group.length === 1) return { ...member, at: [member.lat, member.lng] as [number, number] };
      const angle = (index / group.length) * 2 * Math.PI;
      const r = 0.012 + group.length * 0.0015;
      return { ...member, at: [member.lat + r * Math.sin(angle), member.lng + (r * Math.cos(angle)) / Math.cos((member.lat * Math.PI) / 180)] as [number, number] };
    }),
  );
}

/**
 * Crew on a map you can drag and zoom: a pink pin for each crew member at
 * their base, blue pins for shoot locations. Pick a location to ring it and
 * list the crew nearest to it, in miles.
 */
export function CrewMap({ crew, locations }: { crew: CrewPin[]; locations: LocationPin[] }) {
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leaflet = useRef<typeof Leaflet | null>(null);
  const layers = useRef<Leaflet.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState("");
  const [locationId, setLocationId] = useState("");
  const [radius, setRadius] = useState(40);
  const [showLocations, setShowLocations] = useState(true);

  const roles = useMemo(() => [...new Set(crew.flatMap((member) => [member.role, ...member.roles]).filter(Boolean))].sort(), [crew]);
  const shown = useMemo(() => crew.filter((member) => !role || member.role === role || member.roles.includes(role)), [crew, role]);
  const chosen = locations.find((row) => row.id === locationId) ?? null;
  const nearest = useMemo(
    () =>
      chosen
        ? shown
            .map((member) => ({ ...member, miles: Math.round(miles(member, chosen)) }))
            .filter((member) => member.miles <= radius)
            .sort((a, b) => a.miles - b.miles)
        : [],
    [chosen, shown, radius],
  );

  // Start the map once, in the browser.
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !holder.current || mapRef.current) return;
      leaflet.current = L;
      const map = L.map(holder.current, { center: [53.4, -7.7], zoom: 7, scrollWheelZoom: true, worldCopyJump: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      layers.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Draw the pins whenever the filters change.
  useEffect(() => {
    const L = leaflet.current;
    const map = mapRef.current;
    const group = layers.current;
    if (!ready || !L || !map || !group) return;
    group.clearLayers();
    const bounds: [number, number][] = [];

    if (showLocations || chosen) {
      for (const place of locations) {
        if (!showLocations && place.id !== chosen?.id) continue;
        const isChosen = place.id === chosen?.id;
        const marker = L.marker([place.lat, place.lng], { icon: pinIcon(L, isChosen ? CHOSEN_COLOUR : LOCATION_COLOUR, place.name, isChosen), zIndexOffset: isChosen ? 1000 : 0 });
        const shoots = place.shoots.length ? `<br/><span style="font-size:11px">${place.shoots.slice(0, 4).map(escape).join("<br/>")}</span>` : "";
        marker.bindPopup(`<strong>${escape(place.name)}</strong><br/><span style="font-size:11px;color:#666">${escape(place.address)}</span>${shoots}`);
        marker.on("click", () => setLocationId(place.id));
        marker.addTo(group);
        if (!chosen) bounds.push([place.lat, place.lng]);
      }
    }

    for (const member of spread(shown)) {
      const distance = chosen ? ` · ${Math.round(miles(member, chosen))} miles from ${escape(chosen.name)}` : "";
      L.marker(member.at, { icon: pinIcon(L, CREW_COLOUR, member.name) })
        .bindPopup(
          `<strong>${escape(member.name)}</strong><br/>${escape(member.role)}<br/><span style="font-size:11px;color:#666">Based in ${escape(member.baseTown)} · travels up to ${member.travelRadiusMiles} miles${distance}</span><br/><a href="/crew/${encodeURIComponent(member.id)}">Open profile</a>`,
        )
        .addTo(group);
      if (!chosen) bounds.push(member.at);
    }

    if (chosen) {
      L.circle([chosen.lat, chosen.lng], { radius: radius * 1609.34, color: CHOSEN_COLOUR, weight: 2, fillOpacity: 0.08 }).addTo(group);
      map.fitBounds(L.latLng(chosen.lat, chosen.lng).toBounds(radius * 1609.34 * 2.2), { animate: true });
    } else if (bounds.length) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
    }
  }, [ready, shown, locations, chosen, radius, showLocations]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]" data-testid="crew-map">
      <Card className="relative isolate overflow-hidden p-0">
        <div ref={holder} className="h-[min(70vh,640px)] w-full bg-muted" aria-label="Map of crew and locations" />
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex gap-3 rounded-md bg-background/90 px-3 py-1.5 text-xs shadow">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: CREW_COLOUR }} /> Crew ({shown.length})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: LOCATION_COLOUR }} /> Locations
          </span>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <Card className="flex flex-col gap-3 p-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Role</span>
            <Select aria-label="Role" value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">Everyone</option>
              {roles.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Who&apos;s near a location?</span>
            <Select aria-label="Location" value={locationId} onChange={(event) => setLocationId(event.target.value)}>
              <option value="">Pick a location…</option>
              {locations.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </Select>
          </label>
          {chosen && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Within</span>
              <Select aria-label="Within" value={radius} onChange={(event) => setRadius(Number(event.target.value))}>
                {[10, 20, 40, 60, 100, 150].map((value) => (
                  <option key={value} value={value}>
                    {value} miles
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={showLocations} onChange={(event) => setShowLocations(event.target.checked)} /> Show all locations
          </label>
          {chosen && (
            <button type="button" className="self-start text-xs text-muted-foreground underline" onClick={() => setLocationId("")}>
              Show everyone again
            </button>
          )}
        </Card>

        {chosen && (
          <Card className="flex flex-col gap-2 p-4 text-sm" data-testid="crew-near">
            <span className="text-xs font-medium text-muted-foreground">
              {nearest.length} within {radius} miles of {chosen.name}
            </span>
            {nearest.length === 0 && <span className="text-muted-foreground">No one that close. Try a wider radius, or Find crew to search the web.</span>}
            <ul className="flex flex-col divide-y">
              {nearest.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-2 py-1.5">
                  <Link href={`/crew/${member.id}`} className="flex min-w-0 flex-col hover:underline">
                    <span className="truncate font-medium">{member.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {member.role} · {member.baseTown}
                    </span>
                  </Link>
                  <span className={cn("shrink-0 text-xs tabular-nums", member.miles > member.travelRadiusMiles && "text-destructive")} title={member.miles > member.travelRadiusMiles ? `Usually travels up to ${member.travelRadiusMiles} miles` : undefined}>
                    {member.miles} mi
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <p className="text-xs text-muted-foreground">Drag to move around, scroll or pinch to zoom. Click a pin for details; click a blue pin to see who&apos;s near it.</p>
      </div>
    </div>
  );
}
