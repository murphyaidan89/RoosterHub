import { Fragment } from "react";

import { cn } from "@/lib/utils";

/**
 * Renders the small amount of formatting the hub stores in text fields:
 * paragraphs, "- " bullets, **bold** and [links](url). Nothing else, so text
 * from agents or clients can't inject markup.
 */
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link && /^https?:\/\//.test(link[2])) {
      return (
        <a key={index} href={link[2]} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          {link[1]}
        </a>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function Prose({ text, className }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className={cn("flex flex-col gap-2 text-sm leading-relaxed", className)}>
      {blocks.map((block, index) => {
        const lines = block.split("\n");
        if (lines.every((line) => line.startsWith("- "))) {
          return (
            <ul key={index} className="ml-4 list-disc space-y-1">
              {lines.map((line, i) => (
                <li key={i}>{inline(line.slice(2))}</li>
              ))}
            </ul>
          );
        }
        const listStart = lines.findIndex((line) => line.startsWith("- "));
        if (listStart > 0) {
          return (
            <div key={index}>
              <p>{inline(lines.slice(0, listStart).join(" "))}</p>
              <ul className="ml-4 mt-1 list-disc space-y-1">
                {lines.slice(listStart).map((line, i) => (
                  <li key={i}>{inline(line.replace(/^- /, ""))}</li>
                ))}
              </ul>
            </div>
          );
        }
        return <p key={index}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}
