import { ExternalLink, Navigation } from "lucide-react";

import { cn } from "@/lib/utils";

type Point = { lat: number; lng: number; name?: string };

export const mapsUrl = (place: Point) => `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;
export const directionsUrl = (place: Point) => `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;

/** True when a place has real coordinates (new locations used to be saved at 0,0). */
export function hasPoint(place: Partial<Point> | null | undefined): place is Point {
  return Boolean(place && typeof place.lat === "number" && typeof place.lng === "number" && (place.lat !== 0 || place.lng !== 0));
}

/**
 * A Google map of one place, with links to open it or get directions. Uses
 * Google's public embed, so it needs no key.
 */
export function MapPreview({ place, height = 200, zoom = 14, className, links = true }: { place: Point; height?: number; zoom?: number; className?: string; links?: boolean }) {
  if (!hasPoint(place)) return null;
  const src = `https://maps.google.com/maps?q=${place.lat},${place.lng}&z=${zoom}&hl=en-GB&output=embed`;
  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-testid="map-preview">
      <iframe
        title={place.name ? `Map of ${place.name}` : "Map"}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="w-full rounded-md border bg-muted"
        style={{ height }}
      />
      {links && (
        <div className="flex gap-3 text-xs">
          <a href={mapsUrl(place)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
            <ExternalLink className="size-3" /> Open in Google Maps
          </a>
          <a href={directionsUrl(place)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
            <Navigation className="size-3" /> Directions
          </a>
        </div>
      )}
    </div>
  );
}
