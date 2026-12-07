import { addDays, format } from "date-fns";

import { inDublin } from "@/lib/dates";
import type { Row, TableName } from "./registry";
import type { Audit, IsoDate, Money } from "./types";

export const eur = (euros: number): Money => ({ amountCents: Math.round(euros * 100), currency: "EUR" });
export const gbp = (pounds: number): Money => ({ amountCents: Math.round(pounds * 100), currency: "GBP" });

/** Relative dates, so the hub never goes stale: there's always a shoot this week. */
export function calendar(now: Date) {
  const base = inDublin(now);
  const day = (offset: number): IsoDate => format(addDays(base, offset), "yyyy-MM-dd");
  const dmy = (offset: number) => format(addDays(base, offset), "dd/MM/yyyy");
  /** A timestamp `offset` days from now at hh:mm Dublin time. */
  const at = (offset: number, hh = 9, mm = 0) => {
    const d = addDays(base, offset);
    d.setHours(hh, mm, 0, 0);
    return new Date(d.getTime()).toISOString();
  };
  return { base, day, dmy, at };
}

/** Builds full rows from partial ones: audit columns plus table defaults. */
export function rowsFor<N extends TableName>(
  stamp: string,
  createdBy: string | null,
  defaults: Partial<Row<N>>,
  items: (Partial<Row<N>> & { id: string })[],
): Row<N>[] {
  return items.map((item) => {
    const audit: Audit = {
      id: item.id,
      createdAt: stamp,
      updatedAt: stamp,
      createdBy,
      updatedBy: createdBy,
      actorType: "person",
    };
    return { ...audit, ...defaults, ...item } as Row<N>;
  });
}

/** Great-circle distance in miles. */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthMiles = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * earthMiles * Math.asin(Math.sqrt(h)) * 10) / 10;
}
