/**
 * Names of linked records made from a dropdown in this browser session
 * ("+ Add client"), so a cell can show the new name before the page's
 * lookups refresh from the server.
 */
const created = new Map<string, string>();

export function rememberLabel(id: string, label: string): void {
  created.set(id, label);
}

export function createdLabel(id: string): string | undefined {
  return created.get(id);
}
