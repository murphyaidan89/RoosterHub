import "server-only";

import type { Integration } from "@/lib/db/types";

/** An integration is connected when every key it needs is set; otherwise the hub uses its built-in adapter. */
export function liveStatus(integration: Integration): Integration["status"] {
  if (integration.status === "paused") return "paused";
  return integration.envKeys.length > 0 && integration.envKeys.every((key) => Boolean(process.env[key])) ? "connected" : "not_connected";
}
