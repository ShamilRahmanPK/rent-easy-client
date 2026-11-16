// Ownership transfers: the shapes the server sends, plain-English labels, and the "what happens next" sentences.

export type TransferKind = "handover" | "claim";
export type TransferStatus = "AwaitingResponse" | "InReview" | "OnHold" | "Completed" | "Declined" | "Rejected" | "Cancelled";
export type TransferAction = "respond" | "upload" | "cancel" | "object" | "approve" | "reject" | "complete";

export interface TransferPerson {
  id: string;
  userId: string;
  fullName: string;
  email: string;
}

export interface TransferDocument {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string | null;
}

export interface Transfer {
  id: string;
  kind: TransferKind;
  status: TransferStatus;
  overdue: boolean;
  property: { id: string; code: string; name: string; kind: "house" | "flat" | "building"; city: string };
  initiatedBy: TransferPerson;
  fromOwner: TransferPerson;
  toUser: TransferPerson;
  message: string | null;
  acceptsTenancies: boolean;
  responseNote: string | null;
  respondedAt: string | null;
  responseDeadline: string | null;
  reviewedBy: TransferPerson | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  objectionNote: string | null;
  effectiveAt: string | null;
  completedAt: string | null;
  requiresSuperAdmin: boolean;
  documents: TransferDocument[];
  activeTenancies?: number;
  units?: number;
  actions: TransferAction[];
  createdAt: string;
  updatedAt: string;
}

export const KIND_LABEL: Record<TransferKind, string> = { handover: "Handover", claim: "Claim" };

export const KIND_HINT: Record<TransferKind, string> = {
  handover: "The owner is giving the property to someone else.",
  claim: "Someone is applying to take the property over.",
};

export const STATUS_LABEL: Record<TransferStatus, string> = {
  AwaitingResponse: "Waiting for an answer",
  InReview: "In review",
  OnHold: "Approved, waiting period",
  Completed: "Completed",
  Declined: "Declined",
  Rejected: "Not approved",
  Cancelled: "Cancelled",
};

export const STATUS_TONE: Record<TransferStatus, "pending" | "ok" | "bad" | "brand" | "muted"> = {
  AwaitingResponse: "pending",
  InReview: "brand",
  OnHold: "brand",
  Completed: "ok",
  Declined: "bad",
  Rejected: "bad",
  Cancelled: "muted",
};

export const isFinished = (status: TransferStatus) => status === "Completed" || status === "Declined" || status === "Rejected" || status === "Cancelled";

// The five stages shown on the detail page, and how far along a transfer is.
export const STAGES = ["Request", "Answer", "Review", "Waiting period", "Done"] as const;

export function stageIndex(status: TransferStatus): number {
  switch (status) {
    case "AwaitingResponse":
      return 1;
    case "InReview":
      return 2;
    case "OnHold":
      return 3;
    case "Completed":
      return 4;
    default:
      return -1;
  }
}

export type Viewer = "answerer" | "starter" | "other" | "admin";

// Who the viewer is in this transfer, so the next-step sentence speaks to them.
export function viewerRole(transfer: Transfer, userId: string | undefined, isStaff: boolean): Viewer {
  const answerer = transfer.kind === "handover" ? transfer.toUser.id : transfer.fromOwner.id;
  if (userId && userId === answerer) return "answerer";
  if (userId && userId === transfer.initiatedBy.id) return "starter";
  if (isStaff) return "admin";
  return "other";
}

export function nextStep(transfer: Transfer, viewer: Viewer): string {
  const proof = transfer.documents.length === 0;
  switch (transfer.status) {
    case "AwaitingResponse":
      if (viewer === "answerer") {
        return proof
          ? "Waiting for proof. The person who started this has not uploaded a deed of sale or title yet, so you cannot accept yet."
          : transfer.kind === "handover"
            ? "Please check the details and the documents, then accept or decline."
            : "Someone says they now own this property. Please accept if that is true, or decline if it is not.";
      }
      if (viewer === "starter") {
        return proof
          ? "Upload proof, such as the deed of sale or the title, so the other side can accept."
          : transfer.kind === "handover"
            ? "Waiting for the new owner to accept."
            : "Waiting for the current owner to answer. If they do not, an admin can decide after the deadline.";
      }
      return transfer.overdue ? "The owner did not answer in time. An admin can now decide." : "Waiting for the other side to answer.";
    case "InReview":
      return viewer === "admin" ? "Check the documents and both people, then approve or reject." : "An admin is checking the documents. You will be told when there is a decision.";
    case "OnHold":
      return "Approved. Nothing changes until the waiting period ends, so the current owner can still object.";
    case "Completed":
      return "Done. The property now belongs to the new owner.";
    case "Declined":
      return "The other side declined, so nothing changed.";
    case "Rejected":
      return "The review team did not approve this transfer, so nothing changed.";
    case "Cancelled":
      return "This transfer was cancelled, so nothing changed.";
  }
}
