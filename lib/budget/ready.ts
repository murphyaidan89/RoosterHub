import "server-only";

import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

let ready = false;

/**
 * Whether the database has the budget sheet's columns (units, time, rate,
 * fee and insurance). A database set up before 17/12/2026 needs
 * db/supabase/patches/2026-12-17-budget-sheet.sql run once; until then the
 * Budget tab shows the simple list and asks for the patch. Always true for
 * the in-memory store. Remembered once true.
 */
export async function budgetSheetReady(): Promise<boolean> {
  if (ready || !isSupabaseConfigured()) return true;
  try {
    const supabase = await createSupabaseServerClient();
    const [lines, financials] = await Promise.all([
      supabase.from("budget_lines").select("units, time, rate_cents, sort_order").limit(1),
      supabase.from("project_financials").select("fee_pct, insurance_pct").limit(1),
    ]);
    ready = !lines.error && !financials.error;
  } catch {
    ready = false;
  }
  return ready;
}

/** The columns the patch adds; left out of writes until it has run. */
export const SHEET_LINE_FIELDS = ["sortOrder", "units", "unitLabel", "time", "timeLabel", "rate", "notes"] as const;
export const SHEET_FINANCIAL_FIELDS = ["feePct", "insurancePct"] as const;

export function withoutFields<T extends Record<string, unknown>>(row: T, fields: readonly string[]): T {
  const out = { ...row };
  for (const field of fields) delete out[field];
  return out;
}
