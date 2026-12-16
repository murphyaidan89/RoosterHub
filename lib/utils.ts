import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A link that's safe to put in href: http(s) and mailto as they are, a bare "drive.google.com/…" gets https://, anything else (javascript:, data:) goes nowhere. */
export function safeUrl(value: unknown): string {
  const text = String(value ?? "").trim();
  if (/^(https?:|mailto:)/i.test(text)) return text;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return "#";
  return text ? `https://${text.replace(/^\/+/, "")}` : "#";
}
