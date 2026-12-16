import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/lib/env";

/**
 * File storage behind an adapter (CLAUDE.md rule 4). Only small files the hub
 * makes or needs to work with live here: call sheet templates and the PDFs
 * made from them. Video and large files stay in Frame.io/Drive (rule 3).
 *
 * Live: a private Supabase Storage bucket, reached with the service key after
 * the hub has checked the person may see the record. Mock: server memory, so
 * the demo works with zero keys (files go when the server restarts).
 */
export const HUB_BUCKET = "hub-files";
/** Templates and PDFs are a few hundred KB. Uploads also pass through Vercel, which caps a request at 4.5 MB. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export type StoredFile = { bytes: Uint8Array; contentType: string };

export interface FileStorage {
  readonly live: boolean;
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(path: string): Promise<StoredFile | null>;
  remove(path: string): Promise<void>;
}

const globalFiles = globalThis as unknown as { __roosterFiles?: Map<string, StoredFile> };

export const memoryStorage: FileStorage = {
  live: false,
  async put(path, bytes, contentType) {
    globalFiles.__roosterFiles ??= new Map();
    globalFiles.__roosterFiles.set(path, { bytes: new Uint8Array(bytes), contentType });
  },
  async get(path) {
    return globalFiles.__roosterFiles?.get(path) ?? null;
  },
  async remove(path) {
    globalFiles.__roosterFiles?.delete(path);
  },
};

function supabaseStorage(url: string, serviceKey: string): FileStorage {
  const bucket = () => createClient(url, serviceKey, { auth: { persistSession: false } }).storage.from(HUB_BUCKET);
  const explain = (message: string) =>
    /bucket not found/i.test(message)
      ? "File storage isn't set up yet. Run the call sheet patch in Supabase (guides/supabase-patch-call-sheets.sql)."
      : `File storage said: ${message}`;
  return {
    live: true,
    async put(path, bytes, contentType) {
      const { error } = await bucket().upload(path, bytes, { contentType, upsert: true });
      if (error) throw new Error(explain(error.message));
    },
    async get(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) return null;
      return { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type || "application/octet-stream" };
    },
    async remove(path) {
      await bucket().remove([path]);
    },
  };
}

export function getFileStorage(): FileStorage {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (env.supabaseUrl && env.supabaseAnonKey && key) return supabaseStorage(env.supabaseUrl, key);
  return memoryStorage;
}

/** A storage path segment from a file name: letters, digits, dots and dashes only. */
export function safeFileName(name: string): string {
  const base = name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-");
  return base.slice(-120) || "file";
}
