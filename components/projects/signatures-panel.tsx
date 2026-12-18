import { cancelSignature } from "@/app/actions/esign";
import { Empty, Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { TonePill } from "@/components/data/pill";
import { getEsignAdapter } from "@/integrations/esign";
import { formatDate } from "@/lib/dates";
import type { Project, SignatureRequest, SignatureStatus } from "@/lib/db/types";
import { SIGNATURE_KIND_LABELS, SIGNATURE_STATUS_LABELS } from "@/lib/esign/labels";
import type { Hub } from "@/lib/hub";
import type { Tone } from "@/lib/labels";
import { CopyLink, RequestSignature, type SignerOption } from "./signature-request";

const TONE: Record<SignatureStatus, Tone> = { draft: "muted", sent: "info", viewed: "warn", signed: "good", declined: "bad", cancelled: "muted" };

/** Project → Files & links: documents out for e-signature, and sending a new one. */
export async function SignaturesPanel({ hub, project }: { hub: Hub; project: Project }) {
  let requests: SignatureRequest[] = [];
  let ready = true;
  try {
    requests = (await hub.load("signatureRequests")).filter((row) => row.projectId === project.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    ready = false;
  }
  const [contacts, crew, bookings, files] = await Promise.all([
    hub.load("contacts").catch(() => []),
    hub.load("crew").catch(() => []),
    hub.load("crewBookings").catch(() => []),
    hub.load("projectFiles").catch(() => []),
  ]);
  const bookedCrew = new Set(bookings.filter((row) => row.projectId === project.id && row.status !== "released").map((row) => row.crewId));
  const signers: SignerOption[] = [
    ...contacts.filter((row) => row.clientId === project.clientId && row.email).map((row) => ({ id: `contact:${row.id}`, label: `${row.name} (client)`, name: row.name, email: row.email!, clientId: project.clientId, crewId: null })),
    ...crew.filter((row) => bookedCrew.has(row.id) && row.email).map((row) => ({ id: `crew:${row.id}`, label: `${row.name} (crew)`, name: row.name, email: row.email!, clientId: null, crewId: row.id })),
  ];
  const documents = files
    .filter((row) => row.projectId === project.id && row.driveUrl && row.kind !== "call_sheet_docx")
    .map((row) => ({ label: row.label, url: row.driveUrl! }));
  const esign = getEsignAdapter();

  return (
    <Panel
      title="Signatures"
      description="Send a statement of work, estimate, freelancer agreement or release to be signed online. The email with the signing link goes through Approvals first."
      testId="signatures-panel"
    >
      {!ready ? (
        <p className="text-sm text-muted-foreground">E-signatures need the 18/12/2026 Supabase update. In Supabase, open SQL Editor → New query, paste supabase-patch-archive-forecasts-esign.sql and press Run.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {requests.length ? (
            <ul className="flex flex-col divide-y rounded-md border" data-testid="signature-list">
              {requests.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {row.documentUrl ? (
                        <a href={row.documentUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          {row.title}
                        </a>
                      ) : (
                        row.title
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {SIGNATURE_KIND_LABELS[row.kind] ?? row.kind} · {row.signerName}
                      {row.status === "signed" && row.signedAt ? ` · signed ${formatDate(row.signedAt.slice(0, 10))} as “${row.signedName ?? row.signerName}”` : ""}
                      {row.status !== "signed" && row.sentAt ? ` · sent ${formatDate(row.sentAt.slice(0, 10))}` : ""}
                    </p>
                  </div>
                  <TonePill tone={TONE[row.status] ?? "neutral"}>{SIGNATURE_STATUS_LABELS[row.status] ?? row.status}</TonePill>
                  {(row.status === "sent" || row.status === "viewed") && <CopyLink url={esign.signingUrl(row.token)} />}
                  {row.status !== "signed" && row.status !== "cancelled" && row.status !== "declined" && (
                    <ActionButton action={cancelSignature.bind(null, row.id)} label="Cancel" variant="ghost" confirm="Cancel this signature request? The signing link stops working." />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing sent for signature yet.</Empty>
          )}
          <RequestSignature projectId={project.id} projectName={project.name} signers={signers} documents={documents} />
        </div>
      )}
    </Panel>
  );
}
