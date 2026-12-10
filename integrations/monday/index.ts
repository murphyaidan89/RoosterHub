/**
 * Monday.com behind an adapter, for the one-off import and transition sync.
 * The mock returns a preview of a typical board so the import screen works.
 */
export type MondayBoard = { id: string; name: string; items: number; owners: number; lastUpdated: string };

export interface MondayAdapter {
  readonly live: boolean;
  boards(): Promise<MondayBoard[]>;
}

export const mockMonday: MondayAdapter = {
  live: false,
  async boards() {
    return [
      { id: "4412000", name: "Production 2026", items: 184, owners: 7, lastUpdated: new Date(Date.now() - 86400000).toISOString() },
      { id: "4412100", name: "Post-production tracker", items: 96, owners: 4, lastUpdated: new Date(Date.now() - 3 * 86400000).toISOString() },
      { id: "4412200", name: "Sales pipeline", items: 41, owners: 2, lastUpdated: new Date(Date.now() - 6 * 86400000).toISOString() },
    ];
  },
};

export function getMondayAdapter(): MondayAdapter {
  return mockMonday;
}
