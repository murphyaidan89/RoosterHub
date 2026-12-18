import type { SignatureKind, SignatureStatus } from "@/lib/db/types";

export const SIGNATURE_KIND_LABELS: Record<SignatureKind, string> = {
  estimate: "Estimate",
  sow: "Statement of work",
  freelancer_agreement: "Freelancer agreement",
  talent_release: "Talent release",
  location_release: "Location release",
  other: "Other document",
};

export const SIGNATURE_STATUS_LABELS: Record<SignatureStatus, string> = {
  draft: "Waiting for approval",
  sent: "Sent",
  viewed: "Opened",
  signed: "Signed",
  declined: "Declined",
  cancelled: "Cancelled",
};

/** Estimates and statements of work commit money, so Leadership approves sending them. */
export const leadershipSigns = (kind: SignatureKind) => kind === "estimate" || kind === "sow";
