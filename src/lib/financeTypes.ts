import type { PaymentMethod } from "./caseTypes";

export type PaymentCheck = "Unchecked" | "Confirmed" | "Disputed" | "Claimed";
export type InvoiceStatus = "Open" | "PartiallyPaid" | "Paid" | "Void";
export type ItemKind = "rent" | "association_dues" | "utility" | "service" | "late_fee" | "deposit" | "adjustment";

export interface InvoiceItem { id: string; kind: ItemKind; label: string; amount: number }
export interface InvoicePayment {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  note: string | null;
  receivedAt: string;
  recordedBy: string;
  // For a tenant: does this payment count yet?
  state?: "waiting" | "counted" | "rejected";
  // The accountant's matching; a tenant does not see these.
  check?: PaymentCheck;
  checkedBy?: string | null;
  checkedAt?: string | null;
  statementRef?: string | null;
}
export interface Invoice {
  id: string;
  code: string;
  title: string;
  period: string | null;
  status: InvoiceStatus;
  overdue: boolean;
  issueDate: string;
  dueDate: string;
  total: number;
  paid: number;
  balance: number;
  note: string | null;
  voidReason: string | null;
  tenant: { id: string; name: string; email?: string; phone?: string | null };
  home: { unitId: string; unitCode: string; unitNumber: string; propertyId: string; propertyCode: string; propertyName: string };
  items: InvoiceItem[];
  payments: InvoicePayment[];
  createdAt: string;
  payInstructions?: string;
}
export interface MyBills { items: Invoice[]; due: number; overdue: number; payInstructions: string }

export interface FinanceSummary { toApprove: number; toReconcile: number; disputed: number; overdue: number; claimed: number; payoutsToPay: number; depositsToReturn: number }
export interface FinanceOverview {
  month: string;
  billedThisMonth: number;
  collectedThisMonth: number;
  outstanding: number;
  outstandingCount: number;
  overdue: { count: number; amount: number };
  dueSoon: { count: number; amount: number };
  dealFeesThisMonth: number;
  advancesHeld: number;
  refundsAwaiting: { count: number; amount: number };
  byMonth: Array<{ month: string; billed: number; collected: number }>;
}

export interface MoneyRow {
  source: "rent" | "deal";
  id: string;
  kind: "rent_payment" | "advance" | "refund";
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  receivedAt: string;
  who: string;
  what: string;
  link: string;
  recordedBy: string;
  check: PaymentCheck;
  checkedBy: string | null;
  checkedAt: string | null;
  statementRef: string | null;
}
export interface RefundRequest {
  id: string;
  caseId: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  note: string | null;
  requestedBy: string;
  requestedAt: string;
  renter: string;
  home: string;
  approval: "Pending" | "Approved" | "Rejected";
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  needsSuperAdmin: boolean;
  canDecide: boolean;
}
export interface FinanceSettings {
  lateFeePercent: number;
  graceDays: number;
  invoiceLeadDays: number;
  prorate: boolean;
  includeDues: boolean;
  refundSuperAdminLimit: number;
  mgmtFeeMode: "percent" | "fixed";
  mgmtFeeValue: number;
  payoutDay: number;
  payoutSuperAdminLimit: number;
  payInstructions: string;
  repairAutoLimit: number;
  noticeDays: number;
}
export interface DepositReturn {
  id: string;
  tenancyId: string;
  status: "Proposed" | "Paid";
  held: number;
  deductions: number;
  refund: number;
  dueDate: string;
  overdue: boolean;
  note: string | null;
  method: PaymentMethod | null;
  reference: string | null;
  paidAt: string | null;
  paidBy: string | null;
  items: { id: string; label: string; amount: number }[];
  tenant: { id: string; name: string };
  home: string;
}
export interface PayoutLine { id: string; kind: "rent" | "fee" | "adjustment" | "repair"; label: string; amount: number }
export interface Payout {
  id: string;
  code: string;
  period: string;
  status: "Draft" | "Paid";
  rent: number;
  fee: number;
  adjustments: number;
  net: number;
  method: PaymentMethod | null;
  reference: string | null;
  paidAt: string | null;
  paidBy: string | null;
  owner?: { id: string; fullName: string; email: string };
  lines: PayoutLine[];
}
export interface OwnerMoney {
  onItsWay: { rent: number; fee: number; adjustments: number; net: number; feeSet: boolean };
  payoutDay: number;
  feeText: string | null;
  waitingForCheck: number;
  paidTotal: number;
  payouts: Payout[];
}
export interface BillableTenancy { id: string; tenantId: string; tenant: string; home: string; propertyCode: string; monthlyRent: number }

export const peso = (value: number) => `PHP ${value.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const monthLabel = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
export const currentMonth = () => new Date().toISOString().slice(0, 7);

export const ITEM_LABEL: Record<ItemKind, string> = { rent: "Rent", association_dues: "Association dues", utility: "Utility", service: "Service", late_fee: "Late fee", deposit: "Deposit", adjustment: "Adjustment" };

// One word and one colour for a bill, so a list can be read at a glance.
export function invoiceTag(invoice: Pick<Invoice, "status" | "overdue">): { label: string; tone: "ok" | "pending" | "bad" | "" } {
  if (invoice.status === "Void") return { label: "Cancelled", tone: "" };
  if (invoice.status === "Paid") return { label: "Paid", tone: "ok" };
  if (invoice.overdue) return { label: invoice.status === "PartiallyPaid" ? "Part paid, overdue" : "Overdue", tone: "bad" };
  return { label: invoice.status === "PartiallyPaid" ? "Part paid" : "Waiting for payment", tone: "pending" };
}
