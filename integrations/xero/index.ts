import "server-only";

import { accessFor, readConnection } from "@/lib/oauth/connections";
import { OAUTH_PROVIDERS, oauthClient } from "@/lib/oauth/providers";

/**
 * Xero behind an adapter. Invoices are raised and paid in Xero (the source of
 * truth); the hub keeps the Xero id so syncs never duplicate. Connected from
 * Settings → Integrations (OAuth). Invoices go into Xero as drafts, so nothing
 * reaches a client until someone approves it in Xero. The mock gives each
 * invoice a stand-in id.
 */
export type XeroInvoiceInput = {
  number: string;
  contactName: string;
  description: string;
  /** The project code (M26-4821), shown as the invoice reference in Xero. */
  reference?: string | null;
  amountCents: number;
  currency: string;
  issued: string;
  due: string;
  vatRatePct: number;
};

export interface XeroAdapter {
  readonly live: boolean;
  raiseInvoice(invoice: XeroInvoiceInput): Promise<{ accountingId: string | null }>;
  lastSync(): Promise<string | null>;
}

export const mockXero: XeroAdapter = {
  live: false,
  async raiseInvoice(invoice) {
    return { accountingId: `XRO-I-${invoice.number.replace(/\D/g, "")}` };
  },
  async lastSync() {
    return new Date(Date.now() - 1000 * 60 * 42).toISOString();
  },
};

/** After connecting: the first Xero organisation the person authorised. */
export async function describeXeroTenant(token: string): Promise<{ label: string; meta: Record<string, string> } | null> {
  const response = await fetch("https://api.xero.com/connections", { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return null;
  const tenants = (await response.json()) as { tenantId: string; tenantName?: string; tenantType?: string }[];
  const preferred = process.env.XERO_TENANT_ID?.trim();
  const tenant = tenants.find((row) => row.tenantId === preferred) ?? tenants.find((row) => row.tenantType === "ORGANISATION") ?? tenants[0];
  return tenant ? { label: tenant.tenantName ?? "Xero organisation", meta: { tenantId: tenant.tenantId } } : null;
}

function liveXero(connectedAt: string): XeroAdapter {
  return {
    live: true,
    async raiseInvoice(invoice) {
      // Refresh only here (an action), never while rendering a page: Xero rotates refresh tokens.
      const access = await accessFor("xero");
      if (!access?.meta.tenantId) throw new Error("Connect Xero again in Settings → Integrations.");
      const { token } = access;
      const tenantId = access.meta.tenantId;
      const body = {
        Invoices: [
          {
            Type: "ACCREC",
            Status: "DRAFT",
            Contact: { Name: invoice.contactName },
            InvoiceNumber: invoice.number,
            Reference: (invoice.reference || invoice.description).slice(0, 255),
            Date: invoice.issued,
            DueDate: invoice.due,
            CurrencyCode: invoice.currency,
            LineAmountTypes: "Exclusive",
            LineItems: [
              {
                Description: invoice.description,
                Quantity: 1,
                UnitAmount: invoice.amountCents / 100,
                AccountCode: process.env.XERO_SALES_ACCOUNT_CODE?.trim() || "200",
              },
            ],
          },
        ],
      };
      const response = await fetch("https://api.xero.com/api.xro/2.0/Invoices", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Xero-tenant-id": tenantId, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Xero didn't take the invoice (${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}). Nothing was raised.`);
      }
      const data = (await response.json()) as { Invoices?: { InvoiceID: string }[] };
      return { accountingId: data.Invoices?.[0]?.InvoiceID ?? invoice.number };
    },
    async lastSync() {
      return connectedAt;
    },
  };
}

/** Xero is used only by Leadership, from the browser that connected it. */
export async function getXeroAdapter(): Promise<XeroAdapter> {
  if (!oauthClient(OAUTH_PROVIDERS.xero)) return mockXero;
  const stored = await readConnection("xero");
  if (!stored?.meta.tenantId) {
    // Set up but not connected in this browser: the invoice lives in the hub only.
    return { live: false, async raiseInvoice() { return { accountingId: null }; }, async lastSync() { return null; } };
  }
  return liveXero(stored.connectedAt);
}
