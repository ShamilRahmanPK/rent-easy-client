export type LeaseStatus = "Draft" | "Sent" | "Signed" | "Cancelled";

export interface Lease {
  id: string;
  tenancyId: string;
  status: LeaseStatus;
  landlordName: string;
  tenantName: string;
  premises: string;
  property: { id: string; name: string };
  unit: { id: string; unitNumber: string };
  monthlyRent: number;
  securityDeposit: number | null;
  advanceMonths: number;
  startDate: string | null;
  endDate: string | null;
  dueDay: number;
  noticePeriodMonths: number;
  utilities: "NotIncluded" | "Partly" | "AllIncluded";
  petsAllowed: boolean;
  smokingAllowed: boolean;
  houseRules: string | null;
  additionalTerms: string | null;
  sentAt: string | null;
  landlordSignedAt: string | null;
  landlordSignedName: string | null;
  tenantSignedAt: string | null;
  tenantSignedName: string | null;
  yourSide: "owner" | "tenant" | "staff";
  actions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TenancyLease {
  lease: Lease | null;
  canCreate: boolean;
}

export const LEASE_STATUS_LABEL: Record<LeaseStatus, string> = {
  Draft: "Draft",
  Sent: "Waiting for signatures",
  Signed: "Signed",
  Cancelled: "Cancelled",
};

// The three steps shown above the agreement.
export const LEASE_STEPS = [
  { id: "Draft", label: "Draft" },
  { id: "Sent", label: "Sent for signing" },
  { id: "Signed", label: "Signed" },
] as const;

export const leaseStepIndex = (status: LeaseStatus) => (status === "Draft" ? 0 : status === "Sent" ? 1 : status === "Signed" ? 2 : -1);

export const ordinal = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

// Which colour the shared StatusTag should use for each lease status.
export const LEASE_TAG_TONE: Record<LeaseStatus, string> = { Draft: "Draft", Sent: "Pending", Signed: "Approved", Cancelled: "Rejected" };
