import { z } from "zod";

/** Money is always integer cents plus an ISO currency code (EUR by default). */
export const CURRENCIES = ["EUR", "GBP", "USD"] as const;
export const currencySchema = z.enum(CURRENCIES);
export type Currency = z.infer<typeof currencySchema>;

export const moneySchema = z.object({
  amountCents: z.number().int(),
  currency: currencySchema.default("EUR"),
});
export type Money = z.infer<typeof moneySchema>;

/** Formats cents for display in Irish/UK style, e.g. €1,250.00 or £980.00. */
export function formatMoney(amountCents: number, currency: Currency = "EUR"): string {
  if (!Number.isInteger(amountCents)) throw new Error("Money must be in whole cents");
  return new Intl.NumberFormat("en-IE", { style: "currency", currency }).format(amountCents / 100);
}

/** Whole units for dashboard tiles, e.g. €18,500 or £560. Rounds to the nearest unit. */
export function formatMoneyWhole(amountCents: number, currency: Currency = "EUR"): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    Math.round(amountCents / 100),
  );
}
