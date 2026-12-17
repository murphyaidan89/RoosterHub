/**
 * Activity entries are written by the database as "Name changed driveUrl on
 * “Record”". This turns the field's code name into plain words for people:
 * "Name changed the Drive link on “Record”".
 */
const FIELD_WORDS: Record<string, string> = {
  driveUrl: "Drive link",
  frameioUrl: "Frame.io link",
  clientId: "client",
  producerId: "producer",
  ownerId: "owner",
  locationId: "location",
  projectId: "project",
  crewId: "crew member",
  editorId: "editor",
  shootDayId: "shoot day",
  dueDate: "due date",
  startDate: "start date",
  endDate: "end date",
  callTime: "call time",
  backupDate: "backup date",
  nextMilestone: "next milestone",
  amountCents: "amount",
  feePct: "production fee",
  insurancePct: "insurance",
  rateCents: "rate",
  sortOrder: "order",
  url: "link",
};

export function fieldWords(field: string): string {
  if (FIELD_WORDS[field]) return FIELD_WORDS[field];
  const plain = field
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+Id$/i, "")
    .replace(/\bUrl\b/gi, "link")
    .trim()
    .toLowerCase();
  return plain || field;
}

export function readableSummary(summary: string, field: string | null | undefined): string {
  if (!field) return summary;
  const marker = ` changed ${field} on `;
  return summary.includes(marker) ? summary.replace(marker, ` changed the ${fieldWords(field)} on `) : summary;
}
