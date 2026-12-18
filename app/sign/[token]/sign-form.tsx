"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { declineDocument, signDocument } from "@/app/actions/esign";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function SignForm({ token, signerName, hasDocument }: { token: string; signerName: string; hasDocument: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const run = (action: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    start(async () => {
      const result = await action();
      setStatus(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
      if (result.ok) router.refresh();
    });

  if (status?.ok) return <p className="rounded-md bg-muted px-3 py-2 text-sm" data-testid="sign-result">{status.text}</p>;

  return (
    <div className="flex flex-col gap-4">
      {!declining ? (
        <>
          <Field label="Type your full name to sign" htmlFor="sign-name">
            <Input id="sign-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={signerName} autoComplete="name" />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" aria-label="I agree" />
            <span>I have read {hasDocument ? "the document" : "this document"} and agree to it. I understand typing my name is my electronic signature.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => run(() => signDocument({ token, typedName: name, agree: agree as true }))}>
              {pending ? "Signing…" : "Sign"}
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setDeclining(true)}>
              I don&apos;t want to sign
            </Button>
          </div>
        </>
      ) : (
        <>
          <Field label="Tell the team why (optional)" htmlFor="decline-reason">
            <Textarea id="decline-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={pending} onClick={() => run(() => declineDocument({ token, reason }))}>
              Decline
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setDeclining(false)}>
              Back
            </Button>
          </div>
        </>
      )}
      {status && !status.ok && <p className="text-sm text-destructive">{status.text}</p>}
    </div>
  );
}
