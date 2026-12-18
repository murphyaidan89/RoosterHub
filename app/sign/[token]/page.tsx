import type { Metadata } from "next";

import { markSignatureViewed } from "@/app/actions/esign";
import { Wordmark } from "@/components/brand/logo";
import { getStore } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { SIGNATURE_KIND_LABELS } from "@/lib/esign/labels";
import { SignForm } from "./sign-form";

export const metadata: Metadata = { title: "Sign a document", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Public signing page. The long random token in the link is the only key, so
 * this shows nothing beyond the one document: its name, the project and who
 * it's for. No rates, budgets or other records.
 */
export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const request = token.length >= 16 ? ((await store.systemList("signatureRequests").catch(() => [])).find((row) => row.token === token) ?? null) : null;
  const usable = request && request.status !== "draft";
  if (usable && request.status === "sent") await markSignatureViewed(token);
  const project = usable && request.projectId ? (await store.systemList("projects")).find((row) => row.id === request.projectId) : null;
  const client = project ? (await store.systemList("clients")).find((row) => row.id === project.clientId) : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <Wordmark />
      {!usable ? (
        <section className="rounded-xl border p-6" data-testid="sign-invalid">
          <h1 className="text-xl font-semibold tracking-tight">This link isn&apos;t valid</h1>
          <p className="mt-2 text-sm text-muted-foreground">It may have been typed wrongly or cancelled. Please contact the person who sent it.</p>
        </section>
      ) : (
        <section className="flex flex-col gap-5 rounded-xl border p-6" data-testid="sign-page">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{SIGNATURE_KIND_LABELS[request.kind] ?? "Document"}</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight">{request.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              For {request.signerName}
              {project ? ` · ${project.name}` : ""}
              {client ? ` · ${client.name}` : ""}
            </p>
          </div>
          {request.documentUrl ? (
            <a href={request.documentUrl} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted" data-testid="sign-document-link">
              Open the document to read it
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">The document was sent to you separately by the team.</p>
          )}
          {request.status === "signed" ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm" data-testid="sign-done">
              Signed by {request.signedName ?? request.signerName}
              {request.signedAt ? ` on ${formatDate(request.signedAt.slice(0, 10))}` : ""}. Thank you!
            </p>
          ) : request.status === "cancelled" || request.status === "declined" ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm">This document is no longer waiting for a signature. Please contact the team.</p>
          ) : (
            <SignForm token={token} signerName={request.signerName} hasDocument={Boolean(request.documentUrl)} />
          )}
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        Signing here is an electronic signature. We record the name you type, the time and your internet address with the document.
      </p>
    </main>
  );
}
