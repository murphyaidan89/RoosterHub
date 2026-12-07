"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, MessageSquare } from "lucide-react";

import { addReviewComment, decideReview } from "@/app/actions/post";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export type ClientRound = { id: string; title: string; projectName: string; round: number; frameioUrl: string; sentOn: string | null; comments: { id: string; timecode: string; body: string; author: string }[] };

/** A cut waiting for the client: watch in Frame.io, comment, then approve or ask for changes. */
export function ReviewPanel({ round }: { round: ClientRound }) {
  const router = useRouter();
  const [timecode, setTimecode] = useState("");
  const [body, setBody] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    start(async () => {
      const result = await fn();
      setMessage(result.ok ? result.message : result.error);
      router.refresh();
    });
  return (
    <Card className="flex flex-col gap-4 p-5" data-testid={`review-${round.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">
            {round.title} · round {round.round}
          </h2>
          <p className="text-sm text-muted-foreground">{round.projectName}</p>
        </div>
        <Button asChild size="sm" variant="outline">
          <a href={round.frameioUrl} target="_blank" rel="noreferrer">
            Watch in Frame.io <ExternalLink className="size-3" />
          </a>
        </Button>
      </div>
      {round.comments.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {round.comments.map((comment) => (
            <li key={comment.id} className="flex gap-2">
              <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{comment.timecode}</span>
              <span>
                {comment.body} <span className="text-xs text-muted-foreground">({comment.author})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input className="sm:w-28" placeholder="00:12" value={timecode} onChange={(e) => setTimecode(e.target.value)} aria-label="Timecode" />
        <Input placeholder="Add a comment on a moment in the cut" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Comment" />
        <Button
          variant="outline"
          disabled={pending || !body.trim()}
          onClick={() =>
            run(async () => {
              const result = await addReviewComment(round.id, timecode, body);
              if (result.ok) {
                setBody("");
                setTimecode("");
              }
              return result;
            })
          }
        >
          <MessageSquare className="size-4" /> Add
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-t pt-4">
        <Textarea rows={2} placeholder="Anything else? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => run(() => decideReview(round.id, "approved", note))} data-testid="approve-cut">
            <Check className="size-4" /> Approve this cut
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => run(() => decideReview(round.id, "changes_requested", note))}>
            Ask for changes
          </Button>
        </div>
        {message && <p className="text-sm text-muted-foreground">{message}</p>}
      </div>
    </Card>
  );
}
