import { z } from "zod";

/**
 * The Google Drive folder template: what every project folder is called, the
 * folders inside it, how files are named and which folder each kind of
 * attached file goes in. Leadership edits it in Settings → Workspace; until
 * then the default below is used. Placeholders: {code} {client} {project}
 * {year} in folder names, plus {type} {name} {date} in file names.
 */

export const FILE_KINDS = ["brief", "reference", "doc", "contract", "call_sheet", "deck"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  brief: "Brief",
  reference: "Reference",
  doc: "Document",
  contract: "Contract",
  call_sheet: "Call sheet",
  deck: "Deck",
};

const folderSchema = z.object({
  /** "02 Pre-production/Call sheets": a slash makes a folder inside a folder. */
  path: z.string().trim().min(1, "Give each folder a name").max(200),
  /** Kinds of attached file that go in this folder. */
  holds: z.array(z.enum(FILE_KINDS)).max(FILE_KINDS.length).default([]),
});

export const driveTemplateSchema = z.object({
  /** The one folder all project folders go in, in the Drive of whoever connects Google. */
  rootName: z.string().trim().min(1, "Name the main folder").max(120),
  folderName: z.string().trim().min(1, "Give the project folder name").max(200),
  fileName: z.string().trim().min(1, "Give the file name pattern").max(200),
  folders: z.array(folderSchema).max(40),
});

export type DriveTemplate = z.infer<typeof driveTemplateSchema>;
export type DriveFolderSpec = DriveTemplate["folders"][number];

export const DRIVE_TEMPLATE_KEY = "driveTemplate";

export const DEFAULT_DRIVE_TEMPLATE: DriveTemplate = {
  rootName: "Rooster Projects",
  folderName: "{code} · {client} · {project}",
  fileName: "{code} · {type} · {name}",
  folders: [
    { path: "01 Brief & Docs", holds: ["brief", "doc"] },
    { path: "01 Brief & Docs/References", holds: ["reference"] },
    { path: "02 Pre-production", holds: ["deck"] },
    { path: "02 Pre-production/Call sheets", holds: ["call_sheet"] },
    { path: "02 Pre-production/Contracts & releases", holds: ["contract"] },
    { path: "03 Footage", holds: [] },
    { path: "04 Edit", holds: [] },
    { path: "04 Edit/Music & graphics", holds: [] },
    { path: "05 Deliverables", holds: [] },
    { path: "06 Finance", holds: [] },
  ],
};

/** A saved template, or the default when nothing (or something unreadable) is saved. */
export function readDriveTemplate(value: unknown): DriveTemplate {
  const parsed = driveTemplateSchema.safeParse(value);
  return parsed.success ? { ...parsed.data, folders: normaliseFolders(parsed.data.folders) } : DEFAULT_DRIVE_TEMPLATE;
}

/** Tidy folder paths ("a / b/" → "a/b"), drop duplicates, and add any parent a nested folder needs. */
export function normaliseFolders(folders: DriveFolderSpec[]): DriveFolderSpec[] {
  const out: DriveFolderSpec[] = [];
  const seen = new Map<string, DriveFolderSpec>();
  for (const folder of folders) {
    const parts = folder.path
      .split("/")
      .map((part) => cleanName(part))
      .filter(Boolean);
    if (!parts.length) continue;
    for (let depth = 1; depth <= parts.length; depth++) {
      const path = parts.slice(0, depth).join("/");
      const existing = seen.get(path);
      if (depth === parts.length) {
        if (existing) existing.holds = [...new Set([...existing.holds, ...folder.holds])];
        else {
          const row = { path, holds: [...new Set(folder.holds)] };
          seen.set(path, row);
          out.push(row);
        }
      } else if (!existing) {
        const row = { path, holds: [] };
        seen.set(path, row);
        out.push(row);
      }
    }
  }
  return out;
}

/** Characters Drive, Windows and Mac sync all accept, single spaces, no leading/trailing dots. */
export function cleanName(value: string): string {
  return value
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 200)
    .trim();
}

export type NameValues = { code: string | null; client: string; project: string; year?: string; type?: string; name?: string; date?: string };

/** Fills {placeholders}; an empty value takes its separator with it ("{code} · X" with no code → "X"). */
export function fillPattern(pattern: string, values: NameValues): string {
  const map: Record<string, string> = {
    code: values.code ?? "",
    client: values.client,
    project: values.project,
    year: values.year ?? new Date().getFullYear().toString(),
    type: values.type ?? "",
    name: values.name ?? "",
    date: values.date ?? "",
  };
  // A placeholder with no value takes the separator in front of it along ("{code} · X" with no code → "X").
  const filled = pattern.replace(/(\s*[·_|-]\s*)?\{(\w+)\}/g, (whole, separator: string | undefined, key: string) => {
    const lower = key.toLowerCase();
    if (!(lower in map)) return whole;
    return map[lower] ? `${separator ?? ""}${map[lower]}` : "";
  });
  return cleanName(filled.replace(/^\s*[·_|-]\s*/, ""));
}

/** The project's own name without the "Client · " the hub puts in front. */
export function shortProjectName(projectName: string, clientName: string): string {
  const [first, ...rest] = projectName.split(" · ");
  if (rest.length && clientName.toLowerCase().startsWith(first.toLowerCase())) return rest.join(" · ");
  return projectName;
}

export function projectFolderName(template: DriveTemplate, project: { code: string | null; name: string; startDate?: string }, clientName: string): string {
  return (
    fillPattern(template.folderName, {
      code: project.code,
      client: clientName,
      project: shortProjectName(project.name, clientName),
      year: project.startDate?.slice(0, 4),
    }) || cleanName(project.name)
  );
}

/** "M26-4821 · Brief · Client brief.pdf": the pattern, then the original extension. */
export function projectFileName(
  template: DriveTemplate,
  project: { code: string | null; name: string; startDate?: string },
  clientName: string,
  kind: FileKind,
  originalName: string,
  label?: string,
): string {
  const dot = originalName.lastIndexOf(".");
  const ext = dot > 0 && originalName.length - dot <= 6 ? originalName.slice(dot).toLowerCase() : "";
  const base = cleanName(label?.trim() || (dot > 0 ? originalName.slice(0, dot) : originalName)) || "File";
  const today = new Date();
  const date = `${String(today.getDate()).padStart(2, "0")}-${String(today.getMonth() + 1).padStart(2, "0")}-${today.getFullYear()}`;
  const name = fillPattern(template.fileName, {
    code: project.code,
    client: clientName,
    project: shortProjectName(project.name, clientName),
    year: project.startDate?.slice(0, 4),
    type: FILE_KIND_LABELS[kind],
    name: base,
    date,
  });
  return `${name || base}${ext}`;
}

/** The folder a kind of file goes in: the first that holds it, else the first that holds documents, else the top folder. */
export function folderForKind(template: DriveTemplate, kind: FileKind): string | null {
  return template.folders.find((folder) => folder.holds.includes(kind))?.path ?? template.folders.find((folder) => folder.holds.includes("doc"))?.path ?? null;
}
