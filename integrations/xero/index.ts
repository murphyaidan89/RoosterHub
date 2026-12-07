/**
 * Xero behind an adapter. Invoices are raised and paid in Xero (the source of
 * truth); the hub keeps the Xero id so syncs never duplicate. The mock gives
 * each invoice an id and reports a healthy sync.
 */
export interface XeroAdapter {
  readonly live: boolean;
  raiseInvoice(number: string): Promise<{ accountingId: string }>;
  lastSync(): Promise<string>;
}

export const mockXero: XeroAdapter = {
  live: false,
  async raiseInvoice(number) {
    return { accountingId: `XRO-I-${number.replace(/\D/g, "")}` };
  },
  async lastSync() {
    return new Date(Date.now() - 1000 * 60 * 42).toISOString();
  },
};

export function getXeroAdapter(): XeroAdapter {
  return mockXero;
}
