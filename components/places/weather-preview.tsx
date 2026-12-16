"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudRain, CloudSun, Loader2, Sun, Wind } from "lucide-react";

import { previewWeather } from "@/app/actions/places";
import type { DayForecast } from "@/integrations/weather";
import { formatDate } from "@/lib/dates";

const ICONS = { sun: Sun, "cloud-sun": CloudSun, cloud: Cloud, rain: CloudRain, wind: Wind } as const;

/**
 * Weather for a place on the chosen dates, shown as soon as both are picked:
 * a forecast up to about two weeks out, typical weather for the date after that.
 */
export function WeatherPreview({ place, dates, labels = {} }: { place: { name: string; lat: number; lng: number } | null; dates: string[]; labels?: Record<string, string> }) {
  const valid = [...new Set(dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
  const key = place && valid.length ? `${place.lat},${place.lng}|${valid.join(",")}` : "";
  const [state, setState] = useState<{ key: string; days: DayForecast[]; failed: boolean }>({ key: "", days: [], failed: false });

  useEffect(() => {
    if (!key || !place) return;
    let live = true;
    previewWeather({ place: { name: place.name, lat: place.lat, lng: place.lng }, dates: valid.slice(0, 12) })
      .then((days) => live && setState({ key, days, failed: false }))
      .catch(() => live && setState({ key, days: [], failed: true }));
    return () => {
      live = false;
    };
    // `key` captures the place and dates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!place) return <p className="text-xs text-muted-foreground">Pick a location to see the weather for these dates.</p>;
  if (!valid.length) return null;
  if (state.key !== key)
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> Checking the weather at {place.name}…
      </p>
    );
  if (state.failed) return <p className="text-xs text-muted-foreground">The weather isn&apos;t available just now.</p>;

  return (
    <div className="flex flex-col gap-2" data-testid="weather-preview">
      <span className="text-xs font-medium text-muted-foreground">Weather at {place.name}</span>
      <div className="grid gap-2 sm:grid-cols-2">
        {state.days.map((day) => {
          const Icon = ICONS[day.icon] ?? Cloud;
          return (
            <div key={day.date} className="flex flex-col gap-0.5 rounded-md border p-3 text-sm">
              <span className="text-xs font-medium text-muted-foreground">
                {labels[day.date] ? `${labels[day.date]} · ` : ""}
                {formatDate(day.date)}
                {day.kind === "typical" && " · typical for the date"}
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <Icon className="size-4 shrink-0" /> {day.summary}
              </span>
              <span>
                {day.tempC}°C · rain {day.rainPct}% · wind {day.windMph} mph
              </span>
              {day.sunrise && (
                <span className="text-xs text-muted-foreground">
                  Sunrise {day.sunrise} · sunset {day.sunset} · golden hour {day.goldenHour}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {state.days.some((day) => day.kind === "typical") && <p className="text-xs text-muted-foreground">Forecasts start about two weeks before the date; until then you see what that date is usually like.</p>}
    </div>
  );
}
