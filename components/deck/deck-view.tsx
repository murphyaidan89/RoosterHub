"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, MessageSquare, Pencil, Users } from "lucide-react";

import { addComment, updateRecord } from "@/app/actions/records";
import { AiLabel } from "@/components/ai/ai-label";
import { StatusPill } from "@/components/data/pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/form";
import { Prose } from "@/components/ui/prose";
import { formatDateTime } from "@/lib/dates";
import { OPTIONS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type DeckSectionData = {
  id: string;
  title: string;
  stage: string;
  stageLabel: string;
  source: "ai" | "live" | "team";
  status: string;
  content: string;
  clientVisible: boolean;
  crewVisible: boolean;
  internalOnly: boolean;
  comments: { id: string; authorName: string; body: string; createdAt: string; audience: string }[];
};

/**
 * The project deck (docs/deck-builder.md). Staff edit sections and choose who
 * sees each one; clients read their version, comment and approve section by
 * section; crew get the shoot-day parts read-only.
 */
export function DeckView({ sections, projectId, mode }: { sections: DeckSectionData[]; projectId: string; mode: "staff" | "client" | "crew" }) {
  const stages = [...new Map(sections.map((section) => [section.stage, section.stageLabel])).entries()];
  const [stage, setStage] = useState<string>("all");
  const shown = stage === "all" ? sections : sections.filter((section) => section.stage === stage);
  const approved = sections.filter((section) => section.status === "client_approved" || section.status === "locked").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setStage("all")} className={cn("rounded-full border px-3 py-1 text-xs", stage === "all" && "border-highlight bg-highlight-soft")}>
          All sections
        </button>
        {stages.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setStage(id)} className={cn("rounded-full border px-3 py-1 text-xs", stage === id && "border-highlight bg-highlight-soft")}>
            {label}
          </button>
        ))}
        {mode !== "crew" && (
          <span className="ml-auto text-xs text-muted-foreground">
            {approved} of {sections.length} sections approved
          </span>
        )}
      </div>
      {shown.map((section) => (
        <SectionCard key={section.id} section={section} projectId={projectId} mode={mode} />
      ))}
    </div>
  );
}

function SectionCard({ section, projectId, mode }: { section: DeckSectionData; projectId: string; mode: "staff" | "client" | "crew" }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(section.content);
  const [comment, setComment] = useState("");
  const [showComments, setShowComments] = useState(section.comments.length > 0 && mode === "client");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const patch = (values: Record<string, unknown>) =>
    start(async () => {
      const result = await updateRecord("deckSections", section.id, values);
      if (!result.ok) setError(result.error);
      else {
        setError(null);
        setEditing(false);
        router.refresh();
      }
    });

  const post = () =>
    start(async () => {
      const result = await addComment({ table: "deckSections", id: section.id, body: comment, projectId, audience: mode === "staff" ? "internal" : "client" });
      if (!result.ok) setError(result.error);
      else {
        setComment("");
        router.refresh();
      }
    });

  const isAiDraft = section.source === "ai" && section.status === "ai_draft";
  const locked = section.status === "locked";

  return (
    <Card className="flex flex-col gap-3 p-5" data-testid={`deck-section-${section.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{section.title}</h3>
            {isAiDraft && <AiLabel label="AI draft" />}
            {section.source === "live" && <span className="rounded-full bg-info-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-info">Live</span>}
            {section.internalOnly && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">Internal</span>}
          </div>
          <span className="text-xs text-muted-foreground">{section.stageLabel}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === "staff" ? (
            <>
              <Select aria-label="Section status" value={section.status} onChange={(e) => patch({ status: e.target.value })} className="h-8 w-auto text-xs" disabled={pending}>
                {OPTIONS.deckSectionStatus.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              {!section.internalOnly && (
                <>
                  <Button size="icon-sm" variant="ghost" title={section.clientVisible ? "Client can see this" : "Hidden from the client"} onClick={() => patch({ clientVisible: !section.clientVisible })}>
                    {section.clientVisible ? <Eye className="size-4" /> : <EyeOff className="size-4 text-muted-foreground" />}
                  </Button>
                  <Button size="icon-sm" variant="ghost" title={section.crewVisible ? "Crew can see this" : "Hidden from crew"} onClick={() => patch({ crewVisible: !section.crewVisible })}>
                    <Users className={cn("size-4", !section.crewVisible && "text-muted-foreground opacity-50")} />
                  </Button>
                </>
              )}
              {section.source !== "live" && !locked && (
                <Button size="sm" variant="outline" onClick={() => setEditing((value) => !value)}>
                  <Pencil className="size-3.5" /> {editing ? "Cancel" : "Edit"}
                </Button>
              )}
            </>
          ) : mode === "client" ? (
            section.status === "client_approved" || locked ? (
              <StatusPill set="deckSectionStatus" value={section.status} />
            ) : (
              <Button size="sm" variant="outline" onClick={() => patch({ status: "client_approved" })} disabled={pending}>
                <Check className="size-3.5" /> Approve section
              </Button>
            )
          ) : null}
        </div>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(18, Math.max(6, text.split("\n").length + 2))} />
          <p className="text-xs text-muted-foreground">Use a blank line between paragraphs, &quot;- &quot; for bullets and **bold**.</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => patch({ content: text, status: section.status === "ai_draft" ? "in_progress" : section.status })} disabled={pending}>
              Save
            </Button>
          </div>
        </div>
      ) : section.content.trim() ? (
        <Prose text={section.content} />
      ) : (
        <p className="text-sm text-muted-foreground">Not written yet.</p>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {mode !== "crew" && (
        <div className="border-t pt-3">
          <button type="button" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => setShowComments((v) => !v)}>
            <MessageSquare className="size-3.5" /> {section.comments.length ? `${section.comments.length} comment${section.comments.length === 1 ? "" : "s"}` : "Comment"}
          </button>
          {showComments && (
            <div className="mt-3 flex flex-col gap-2">
              {section.comments.map((item) => (
                <div key={item.id} className="rounded-md bg-secondary/60 px-3 py-2 text-sm">
                  <div className="mb-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{item.authorName}</span>
                    {formatDateTime(item.createdAt)}
                    {mode === "staff" && item.audience === "client" && <span className="rounded bg-info-soft px-1 text-[10px] text-info">Client thread</span>}
                  </div>
                  {item.body}
                </div>
              ))}
              <div className="flex gap-2">
                <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder={mode === "client" ? "Ask a question or suggest a change" : "Internal note. @Name to mention someone."} />
                <Button size="sm" onClick={post} disabled={pending || !comment.trim()} className="self-end">
                  Post
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
