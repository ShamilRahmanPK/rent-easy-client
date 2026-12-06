// One list of every job that needs a person. These match what /api/tickets returns.
export type TicketKind = "rent" | "repair" | "payment" | "moveout" | "deposit";
export type TicketWaiting = "team" | "owner" | "renter" | "accountant";

export interface Ticket {
  key: string;
  kind: TicketKind;
  type: string;
  title: string;
  place: string;
  who: string;
  waiting: TicketWaiting | null;
  as: "team" | "finance" | "owner" | "renter";
  mine: boolean;
  stage: number;
  steps: string[];
  at: string;
  ref: { type: "case" | "maintenance" | "invoice" | "tenancy"; id: string };
  facts?: Array<{ k: string; v: string }>;
}

export const WAITING_TEXT: Record<TicketWaiting, string> = { team: "RentEasy team", owner: "the owner", renter: "the renter", accountant: "the accountant" };
