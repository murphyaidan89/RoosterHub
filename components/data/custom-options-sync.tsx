"use client";

import { setCustomOptions, type CustomOption } from "@/lib/labels";

/**
 * Hands the team's own dropdown options to the browser's copy of the labels,
 * before anything below it renders. Renders nothing.
 */
export function CustomOptionsSync({ rows }: { rows: CustomOption[] }) {
  setCustomOptions(rows);
  return null;
}
