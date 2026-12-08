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

export interface TicketGuide {
  // "your" is the viewer's turn, "wait" is somebody else's, "done" is finished.
  tone: "your" | "wait" | "done";
  title: string;
  text: string;
}

const WHO: Record<TicketWaiting, string> = { team: "the RentEasy team", owner: "the owner", renter: "the renter", accountant: "the accountant" };

// What the person looking at a ticket should do next, in plain words. It follows the ticket's step, so it changes when the step does.
export function guideFor(ticket: Pick<Ticket, "kind" | "stage" | "waiting" | "mine" | "as">): TicketGuide {
  const { kind, stage, waiting, mine, as } = ticket;
  if (!waiting) return { tone: "done", title: "Nothing is waiting", text: "This ticket is complete. It will leave the list soon." };
  const wait = (extra?: string): TicketGuide => ({ tone: "wait", title: `Waiting for ${WHO[waiting]}`, text: extra ?? `Nothing to do right now. You will be told when ${WHO[waiting]} has answered.` });
  const turn = (title: string, text: string): TicketGuide => ({ tone: "your", title, text });
  if (kind === "rent") {
    if (!mine) return wait(as === "renter" ? (stage === 0 ? "We have your request. The team will take it and write to you." : stage === 2 ? "The owner is looking at your request. We will write as soon as they answer." : "The team is checking your request. You can write a message if something changed.") : undefined);
    if (as === "owner") return turn("Your answer is needed", "Read the details, then accept or decline this renter. Take your time, the renter is not told until you answer.");
    if (stage === 0) return turn("Take this case", "Take the case so the renter knows who is looking after it, then check their details.");
    if (stage === 1) return turn("Check and offer to the owner", "Check the renter and the home. When you are happy, offer the home to the owner. Write to the renter if you need more.");
    return turn("Finish the move-in", "The owner agreed. Confirm the advance and the move-in, then complete the rental.");
  }
  if (kind === "repair") {
    if (!mine) return wait(waiting === "owner" ? "The owner has been asked to agree to the price. The work starts when they say yes." : waiting === "renter" ? "The repair is marked fixed. The renter confirms it, or says what is still wrong." : "The team is arranging the repair. You can add photos or write a message.");
    if (waiting === "owner") return turn("Your answer is needed", "The price is high enough that the owner is asked first. Agree or decline it.");
    if (waiting === "renter") return turn("Is it fixed?", "Check the repair. Confirm it is fixed, or say what is still wrong so it can be done again.");
    return turn(stage === 0 ? "Acknowledge and price the job" : "Keep the repair moving", stage === 0 ? "Acknowledge the request, give an estimate and who does the work." : "Mark when work starts, record the cost, then mark it fixed.");
  }
  if (kind === "payment") return mine ? turn("Match this payment", "Find it on the bank statement. Confirm it if it matches, or mark it disputed. The renter is told either way.") : wait(as === "renter" ? "The accountant is checking your payment against the bank statement." : undefined);
  if (kind === "moveout") return mine ? turn(stage === 2 ? "Settle the deposit" : "Prepare the move-out", stage === 2 ? "The tenant has moved out. Check the home, list any deductions and propose the deposit to return." : "Set the move-out date, check the home after they leave, then settle the deposit.") : wait();
  return mine ? turn("Pay the deposit", "Check the amount, approve it and record that it was paid to the tenant.") : wait();
}
