// A rent request is handled by RentEasy as a "case". These types match what /api/cases returns.
export type CaseStage = "Submitted" | "InReview" | "RenterConfirmed" | "OfferedToOwner" | "OwnerAccepted" | "OwnerDeclined" | "Completed" | "Closed";
export type CaseStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";
export type CaseView = "renter" | "owner" | "staff" | "finance";
export type WaitingOn = "team" | "renter" | "owner" | null;
export type Thread = "renter" | "owner" | "internal";
export type PaymentMethod = "gcash" | "maya" | "bank" | "cash" | "other";

export const STAGE_LABEL: Record<CaseStage, string> = {
  Submitted: "Request received",
  InReview: "We are looking at it",
  RenterConfirmed: "You confirmed",
  OfferedToOwner: "Asked the owner",
  OwnerAccepted: "The owner agreed",
  OwnerDeclined: "The owner declined",
  Completed: "Rented",
  Closed: "Closed",
};

// The steps shown in the progress bar, in order. A closed case ends the bar early.
export const STAGE_STEPS: Array<{ key: CaseStage; label: string }> = [
  { key: "Submitted", label: "Request" },
  { key: "InReview", label: "Review" },
  { key: "RenterConfirmed", label: "Confirmed" },
  { key: "OfferedToOwner", label: "Owner asked" },
  { key: "OwnerAccepted", label: "Owner agreed" },
  { key: "Completed", label: "Rented" },
];

export const WAITING_LABEL: Record<Exclude<WaitingOn, null>, string> = { team: "Waiting for RentEasy", renter: "Waiting for the renter", owner: "Waiting for the owner" };

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { gcash: "GCash", maya: "Maya", bank: "Bank transfer", cash: "Cash", other: "Other" };

export interface CaseFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string | null;
}

export interface CaseMessage {
  id: string;
  thread: Thread;
  authorKind: "renter" | "owner" | "team" | "system";
  authorName: string;
  body: string;
  masked: boolean;
  createdAt: string;
  mine: boolean;
  files: CaseFile[];
}

export interface CasePayment {
  id: string;
  kind: "advance" | "service_fee" | "refund" | "applied_to_rent";
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  note: string | null;
  receivedAt: string;
  recordedBy: string;
  // A refund an admin asked for waits for the accountant to approve it. "check" says whether it was matched to the statement.
  approval: "Pending" | "Approved" | "Rejected";
  approvedBy: string | null;
  approvalNote: string | null;
  check: "Unchecked" | "Confirmed" | "Disputed";
  checkedBy: string | null;
  checkedAt: string | null;
  statementRef: string | null;
  files: CaseFile[];
}

export interface CaseUnit {
  id: string;
  code: string;
  unitNumber: string;
  unitType: string;
  monthlyRent: number;
  status: string;
}
export interface CaseProperty {
  id: string;
  code: string;
  name: string;
  city: string;
  kind: string;
}

export interface CaseRequestInfo {
  message?: string | null;
  moveInDate: string | null;
  occupants: number | null;
  hasPets: boolean | null;
  occupation: string | null;
  leaseMonths: number | null;
}

export interface CaseOffer {
  sentAt: string;
  monthlyRent: number;
  moveInDate: string | null;
  leaseMonths: number | null;
  note: string | null;
}

interface CaseBase {
  id: string;
  view: CaseView;
  status: CaseStatus;
  stage: CaseStage;
  waitingOn: WaitingOn;
  unit: CaseUnit;
  property: CaseProperty;
  createdAt: string;
  lastActivityAt: string;
  completedAt: string | null;
  closedReason: string | null;
  reservedUntil: string | null;
  // What the viewer may do now. Examples: "message", "withdraw", "confirm", "accept", "decline", "take", "assign",
  // "message:renter", "message:owner", "message:internal", "record_advance", "extend_hold", "offer", "finalize", "close", "refund".
  actions: string[];
  terms: { advanceMonths: number; advanceAmount: number; holdDays: number };
}

export interface RenterCase extends CaseBase {
  view: "renter";
  request: CaseRequestInfo;
  offerSent: boolean;
  ownerAnswered: boolean;
  messages: CaseMessage[];
  money: { advanceReceived: number; refunded: number };
}

export interface OwnerCase extends CaseBase {
  view: "owner";
  renter: { name: string; verified: boolean; memberSince: string };
  request: CaseRequestInfo;
  offer: CaseOffer | null;
  decision: "accepted" | "declined" | null;
  messages: CaseMessage[];
  advanceReceived: boolean;
}

export interface StaffCase extends CaseBase {
  // "finance" is the accountant: the same page, with the deal itself left to the admins.
  view: "staff" | "finance";
  request: CaseRequestInfo;
  renter: { id: string; userId: string; name: string; email: string; phone: string | null; verified: boolean; memberSince: string };
  owner: { id: string; name: string };
  assignedAdmin: { id: string; name: string } | null;
  offer: CaseOffer | null;
  decision: "accepted" | "declined" | null;
  ownerNote: string | null;
  renterConfirmedAt: string | null;
  messages: CaseMessage[];
  payments: CasePayment[];
  money: { advanceReceived: number; refunded: number; refundPending: number; serviceFeeKept: number; appliedToRent: number; held: number };
  serviceFee: { amount: number; mode: "fixed" | "percent"; value: number };
  // Present only right after "finalize".
  tenancyId?: string;
  leaseId?: string;
}

export type CaseDetailData = RenterCase | OwnerCase | StaffCase;

export interface CaseItem {
  id: string;
  view: CaseView;
  status: CaseStatus;
  stage: CaseStage;
  waitingOn: WaitingOn;
  unit: CaseUnit;
  property: CaseProperty;
  renterName: string;
  moveInDate: string | null;
  assignedAdmin: { id: string; name: string } | null;
  reservedUntil: string | null;
  lastActivityAt: string;
  createdAt: string;
  messageCount: number;
  held?: number;
}

export interface DealSettings {
  serviceFeeMode: "fixed" | "percent";
  serviceFeeValue: number;
  advanceMonths: number;
  holdDays: number;
  ownerAnswerDays: number;
}

export interface Earnings {
  totals: { serviceFees: number; advancesReceived: number; refunded: number; heldNow: number; dealsCompleted: number };
  byMonth: Array<{ month: string; fees: number; advances: number; refunds: number; deals: number }>;
  recentDeals: Array<{ id: string; completedAt: string; renter: string; home: string; fee: number }>;
}
