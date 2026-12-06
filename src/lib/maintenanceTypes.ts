import type { FileItem } from "./types";

export type MaintenanceCategory = "plumbing" | "electrical" | "aircon" | "appliance" | "structure" | "pest" | "internet" | "other";
export type MaintenancePriority = "low" | "normal" | "urgent";
export type MaintenanceStatus = "Open" | "Acknowledged" | "InProgress" | "Resolved" | "Closed" | "Cancelled";

export interface MaintenanceComment {
  id: string;
  message: string | null;
  statusChange: MaintenanceStatus | null;
  createdAt: string;
  author: { fullName: string; role: "Tenant" | "Owner" | "RentEasy team" };
  mine: boolean;
}

export type RepairApproval = "NotAsked" | "NotNeeded" | "Asked" | "Approved" | "Declined";
export interface RepairInfo {
  approval: RepairApproval | null;
  estimate: number | null;
  vendor: string | null;
  approvalNote: string | null;
  cost: number | null;
  payer: "owner" | "tenant" | null;
  costNote: string | null;
  billId: string | null;
}

export interface MaintenanceItem {
  id: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  title: string;
  description: string;
  status: MaintenanceStatus;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  unit: { id: string; code: string; unitNumber: string };
  property: { id: string; code: string; name: string };
  reportedBy: { fullName: string };
  photoCount: number;
  commentCount: number;
  // "status:Resolved", "status:Closed", "comment", "upload" ...
  actions: string[];
  sides: Array<"tenant" | "owner" | "staff">;
  repair: RepairInfo;
  files?: FileItem[];
  comments?: MaintenanceComment[];
}

export interface MaintenanceSummary {
  toHandle: number;
  toConfirm: number;
  mineOpen: number;
}

export const CATEGORY_OPTIONS: { value: MaintenanceCategory; label: string; hint: string }[] = [
  { value: "plumbing", label: "Water or plumbing", hint: "Leaks, no water, blocked drain, toilet" },
  { value: "electrical", label: "Electricity", hint: "Power cut in the home, sockets, lights, wiring" },
  { value: "aircon", label: "Air conditioner", hint: "Not cooling, noisy, dripping" },
  { value: "appliance", label: "Appliance", hint: "Stove, fridge, washing machine, water heater" },
  { value: "structure", label: "Doors, windows, walls or roof", hint: "Locks, cracks, damp, ceiling" },
  { value: "pest", label: "Pests", hint: "Ants, cockroaches, rats, termites" },
  { value: "internet", label: "Internet or cable", hint: "Only if it is part of the home" },
  { value: "other", label: "Something else", hint: "Anything that does not fit above" },
];
export const CATEGORY_LABEL = Object.fromEntries(CATEGORY_OPTIONS.map((option) => [option.value, option.label])) as Record<MaintenanceCategory, string>;

export const PRIORITY_OPTIONS: { value: MaintenancePriority; label: string; hint: string }[] = [
  { value: "low", label: "Low", hint: "It can wait" },
  { value: "normal", label: "Normal", hint: "Please fix it soon" },
  { value: "urgent", label: "Urgent", hint: "It is unsafe, or I cannot live here without it" },
];
export const PRIORITY_LABEL: Record<MaintenancePriority, string> = { low: "Low", normal: "Normal", urgent: "Urgent" };

export const STATUS_LABEL: Record<MaintenanceStatus, string> = {
  Open: "Received",
  Acknowledged: "Acknowledged",
  InProgress: "In progress",
  Resolved: "Fixed",
  Closed: "Closed",
  Cancelled: "Cancelled",
};
export const STATUS_TONE: Record<MaintenanceStatus, "pending" | "ok" | "bad" | "brand" | "muted"> = {
  Open: "pending",
  Acknowledged: "brand",
  InProgress: "brand",
  Resolved: "ok",
  Closed: "muted",
  Cancelled: "muted",
};

export const STAGES = ["Received", "Acknowledged", "In progress", "Fixed", "Closed"] as const;
export function stageIndex(status: MaintenanceStatus): number {
  return status === "Open" ? 0 : status === "Acknowledged" ? 1 : status === "InProgress" ? 2 : status === "Resolved" ? 3 : status === "Closed" ? 4 : -1;
}

// What the status buttons say, and whether they ask for a note.
export const STATUS_ACTIONS: Record<string, { label: string; title: string; noteLabel: string; noteRequired?: boolean; danger?: boolean; primary?: boolean }> = {
  Acknowledged: { label: "We have received it", title: "Tell the tenant we received it", noteLabel: "A short message for the tenant (optional)", primary: true },
  InProgress: { label: "Work has started", title: "Work has started", noteLabel: "When will it be fixed? (optional)", primary: true },
  Resolved: { label: "It is fixed", title: "Mark it as fixed", noteLabel: "What was done? (optional)", primary: true },
  Closed: { label: "Yes, it is fixed", title: "Confirm it is fixed", noteLabel: "Anything to add? (optional)", primary: true },
  Open: { label: "No, it is not fixed", title: "Tell them it is not fixed", noteLabel: "What is still wrong?", noteRequired: true },
  Cancelled: { label: "Cancel this request", title: "Cancel this request", noteLabel: "Why are you cancelling? (optional)", danger: true },
};

export type Side = "tenant" | "team" | "owner";

// Who is looking. A person can be a tenant elsewhere and the owner here, so the server says which side they are on for this request.
export function viewerSide(item: MaintenanceItem): Side {
  if (item.sides.includes("staff")) return "team";
  if (item.sides.includes("owner")) return "owner";
  return "tenant";
}

// One plain sentence about what happens next, for the person looking.
export function nextStep(item: MaintenanceItem, side: Side): string {
  const asked = item.repair.approval === "Asked";
  switch (item.status) {
    case "Open":
      return side === "team" ? "A tenant reported this. Confirm you received it, then price the job." : side === "owner" ? "A tenant reported a problem. RentEasy is looking into it and will arrange the repair. You are only asked if the cost is high." : "Sent. RentEasy was told and will arrange the repair. You will be notified of every step.";
    case "Acknowledged":
    case "InProgress":
      if (asked) return side === "owner" ? "RentEasy priced this repair and needs your agreement before it goes ahead." : side === "team" ? "Waiting for the owner to agree to the price." : "RentEasy is arranging the repair. It is waiting for the owner’s agreement.";
      if (item.repair.approval === "Declined") return side === "team" ? "The owner declined the price. Price it again, or find another way." : side === "owner" ? "You declined this price. RentEasy will look for another way." : "RentEasy is finding another way to repair this.";
      if (item.status === "Acknowledged") return side === "team" ? "Price the job, arrange the work, then mark it as started." : side === "owner" ? "RentEasy is arranging the repair." : "RentEasy has your report and is arranging the repair.";
      return side === "team" ? "Work is under way. Mark it as fixed when it is done, and record the cost." : side === "owner" ? "Work is under way. RentEasy is looking after it." : "Work has started. You will be asked to confirm when it is fixed.";
    case "Resolved":
      return side === "tenant" ? "It was marked as fixed. Please confirm it is fixed, or tell us what is still wrong. It closes by itself after 7 days." : "Marked as fixed. Waiting for the tenant to confirm. It closes by itself after 7 days.";
    case "Closed":
      return "This request is closed. If the problem comes back, report it again.";
    case "Cancelled":
      return "This request was cancelled.";
  }
}

export const FILE_ACCEPT = "image/jpeg,image/png,application/pdf";
export const MAX_FILE_MB = 10;
export const MAX_FILES = 8;
