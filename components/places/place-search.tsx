"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";

import { searchPlaces } from "@/app/actions/places";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MapPreview } from "./map-preview";

export type Place = { id?: string; name: string; address: string; lat: number; lng: number };

/**
 * The one place picker used by every location field in the hub: type a town,
 * club, venue or postcode and matches appear as you type (the hub's saved
 * locations first, then OpenStreetMap or Google). Picking one shows it on a
 * Google map.
 */
export function PlaceSearch({
  value,
  onChange,
  known = [],
  placeholder = "Search a town, club, venue or postcode",
  showMap = true,
  mapHeight = 200,
  autoFocus,
  id,
  ariaLabel = "Search places",
  onCancel,
  className,
}: {
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** Saved locations, offered before anything is typed. */
  known?: Place[];
  placeholder?: string;
  showMap?: boolean;
  mapHeight?: number;
  autoFocus?: boolean;
  id?: string;
  ariaLabel?: string;
  /** Escape or clicking away with nothing picked (inline editing). */
  onCancel?: () => void;
  className?: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState("");
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const ticket = useRef(0);
  const wrapper = useRef<HTMLDivElement>(null);

  const term = query.trim();
  const suggestions = term ? results : known.slice(0, 8);

  useEffect(() => {
    if (term.length < 2) return;
    const mine = ++ticket.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchPlaces(term);
        if (mine !== ticket.current) return;
        setResults(found);
        setFailed(false);
      } catch {
        if (mine === ticket.current) setFailed(true);
      } finally {
        if (mine === ticket.current) {
          setLoading(false);
          setSearched(term);
          setActive(0);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  const pick = (place: Place) => {
    onChange(place);
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  if (value) {
    return (
      <div className={cn("flex flex-col gap-2", className)} data-testid="place-picked">
        <div className="flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{value.name}</span>
            {value.address && value.address !== value.name && <span className="text-xs text-muted-foreground">{value.address}</span>}
          </div>
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => onChange(null)}>
            Change
          </button>
        </div>
        {showMap && <MapPreview place={value} height={mapHeight} />}
      </div>
    );
  }

  const showList = open && (suggestions.length > 0 || (term.length >= 2 && searched === term && !loading));

  return (
    <div
      ref={wrapper}
      className={cn("relative flex flex-col gap-1", className)}
      onBlur={(event) => {
        if (wrapper.current?.contains(event.relatedTarget as Node)) return;
        setOpen(false);
        onCancel?.();
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={showList}
          aria-controls={listId}
          autoComplete="off"
          autoFocus={autoFocus}
          className="pr-8 pl-8"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            if (event.target.value.trim().length < 2) setResults([]);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => Math.min(index + 1, suggestions.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (suggestions[active]) pick(suggestions[active]);
            } else if (event.key === "Escape") {
              setOpen(false);
              onCancel?.();
            }
          }}
        />
        {loading && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Searching" />}
        {!loading && query && (
          <button type="button" aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setQuery("")}>
            <X className="size-4" />
          </button>
        )}
      </div>
      {showList && (
        <ul id={listId} role="listbox" className="flex max-h-72 flex-col divide-y overflow-y-auto rounded-md border bg-popover text-sm shadow-sm" data-testid="place-results">
          {!term && <li className="px-3 py-1.5 text-xs text-muted-foreground">Places we&apos;ve filmed before</li>}
          {suggestions.map((place, index) => (
            <li key={`${place.id ?? place.name}-${place.lat}-${place.lng}`} role="option" aria-selected={index === active}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={(event) => {
                  event.stopPropagation();
                  pick(place);
                }}
                className={cn("flex w-full flex-col px-3 py-2 text-left", index === active ? "bg-accent" : "hover:bg-accent")}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  {place.name}
                  {place.id && <span className="rounded-full border px-1.5 text-[10px] font-normal text-muted-foreground">Saved</span>}
                </span>
                {place.address && place.address !== place.name && <span className="text-xs text-muted-foreground">{place.address}</span>}
              </button>
            </li>
          ))}
          {term.length >= 2 && searched === term && !loading && suggestions.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted-foreground">{failed ? "Place search isn't answering just now. Try again in a moment." : "No places found. Try the town name or the Eircode/postcode."}</li>
          )}
        </ul>
      )}
    </div>
  );
}
