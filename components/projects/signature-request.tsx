"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, PenLine } from "lucide-react";

import { requestSignature } from "@/app/actions/esign";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { SignatureKind } from "@/lib/db/types";
import { SIGNATURE_KIND_LABELS } from "@/lib/esign/labels";

export type SignerOption = { id: string; label: string; name: string; email: string; clientId: string | null; crewId: string | null };

/** Copies a live signing link, for when email isn't set up or the team prefers to send it themselves. */
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(url).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy signing link"}
    </Button>
  );
}

const KINDS = Object.entries(SIGNATURE_KIND_LABELS) as [SignatureKind, string][];

export function RequestSignature({ projectId, projectName, signers, documents }: { projectId: string; projectName: string; signers: SignerOption[]; documents: { label: string; url: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<SignatureKind>("sow");
  const [title, setTitle] = useState(`Statement of work · ${projectName}`);
  const [signer, setSigner] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) {
    return (
      <div className="flex flex-col gap-1.5">
        <Button size="sm" variant="outline" className="w-fit" onClick={() => setOpen(true)} data-testid="request-signature">
          <PenLine className="size-3.5" /> Send for signature
        </Button>
        {status && <p className={status.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>{status.text}</p>}
      </div>
    );
  }

  const chosen = signers.find((row) => row.id === signer);
  const submit = () =>
    start(async () => {
      const result = await requestSignature({ projectId, kind, title, signerName: name, signerEmail: email, documentUrl, note, clientId: chosen?.clientId ?? null, crewId: chosen?.crewId ?? null });
      if (result.ok) {
        setOpen(false);
        setSigner("");
        setName("");
        setEmail("");
        setDocumentUrl("");
        setNote("");
        router.refresh();
      }
      setStatus(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error });
    });

  return (
    <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2" data-testid="signature-form">
      <Field label="What is it" htmlFor="sig-kind">
        <Select
          id="sig-kind"
          value={kind}
          onChange={(e) => {
            const next = e.target.value as SignatureKind;
            setKind(next);
            setTitle(`${SIGNATURE_KIND_LABELS[next]} · ${projectName}`);
          }}
        >
          {KINDS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Name of the document" htmlFor="sig-title">
        <Input id="sig-title" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Who signs" htmlFor="sig-signer">
        <Select
          id="sig-signer"
          value={signer}
          onChange={(e) => {
            setSigner(e.target.value);
            const pick = signers.find((row) => row.id === e.target.value);
            if (pick) {
              setName(pick.name);
              setEmail(pick.email);
            }
          }}
        >
          <option value="">Someone else (type below)</option>
          {signers.map((row) => (
            <option key={row.id} value={row.id}>
              {row.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Their name" htmlFor="sig-name">
          <Input id="sig-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Their email" htmlFor="sig-email">
          <Input id="sig-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>
      <Field label="Link to the document" htmlFor="sig-doc" hint="A Drive or PDF link they can open. Set Drive sharing to “anyone with the link”." className="sm:col-span-2">
        <div className="flex flex-col gap-1.5 sm:flex-row">
          {documents.length > 0 && (
            <Select aria-label="Pick an attached file" value="" onChange={(e) => e.target.value && setDocumentUrl(e.target.value)} className="sm:w-56">
              <option value="">Pick an attached file…</option>
              {documents.map((row) => (
                <option key={row.url} value={row.url}>
                  {row.label}
                </option>
              ))}
            </Select>
          )}
          <Input id="sig-doc" value={documentUrl} onChange={(e) => setDocumentUrl(e.target.value)} placeholder="https://" />
        </div>
      </Field>
      <Field label="Note in the email (optional)" htmlFor="sig-note" className="sm:col-span-2">
        <Textarea id="sig-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <Button size="sm" disabled={pending} onClick={submit}>
          {pending ? "Saving…" : "Put it in Approvals"}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
        {status && !status.ok && <p className="text-xs text-destructive">{status.text}</p>}
      </div>
    </div>
  );
}
