import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../api/client";
import CaseThread from "../../components/CaseThread";
import MessagePanel from "../../components/MessagePanel";
import { useToast } from "../../components/Toast";
import { ConfirmModal } from "../../components/ui";
import type { RenterCase } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import "../../styles/renter-case.css";

const php = (value: number) => `PHP ${value.toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;

// One plain sentence about where things are, and what the renter should do next.
function statusText(data: RenterCase): { title: string; text: string; tone: "" | "ok" | "closed" } {
  if (data.status === "Approved") return { title: "Rented", text: "You are now the tenant of this home. Your lease agreement is waiting for you in My rentals.", tone: "ok" };
  if (data.status !== "Pending") return { title: "Closed", text: data.closedReason ? `${data.closedReason}` : "This request is closed.", tone: "closed" };
  switch (data.stage) {
    case "Submitted":
      return { title: "We received your request", text: "A member of the RentEasy team will take it soon. You do not need to do anything now, and you will be told here and by email.", tone: "" };
    case "InReview":
      return data.waitingOn === "renter"
        ? { title: "We have a question for you", text: "Please read our message below and answer it. When you are happy with everything, press “Yes, I want this home”.", tone: "" }
        : { title: "We are looking at your request", text: "If you have questions, write them below. When you are sure you want this home, press “Yes, I want this home”.", tone: "" };
    case "RenterConfirmed":
      return { title: "You confirmed", text: "We are now speaking to the owner. We may ask for an advance to hold the home for you, and we will tell you here how to pay.", tone: "" };
    case "OfferedToOwner":
      return { title: "We asked the owner", text: "We are waiting for the owner’s answer. We will update you here as soon as we hear.", tone: "" };
    case "OwnerAccepted":
      return { title: "The owner agreed", text: "Good news. We are preparing your lease agreement, and we will tell you when it is ready to read and sign.", tone: "ok" };
    case "OwnerDeclined":
      return { title: "The owner could not go ahead", text: "We are sorry. We will write to you here about what we can do next, including other homes.", tone: "closed" };
    default:
      return { title: "In progress", text: "The RentEasy team is looking after your request.", tone: "" };
  }
}

export default function RenterCaseView({ data, refresh }: { data: RenterCase; refresh: () => void }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState<"confirm" | "withdraw" | null>(null);

  const act = useMutation({
    mutationFn: (action: "confirm" | "withdraw") => api.post(`/cases/${data.id}/${action}`, {}),
    onSuccess: (_, action) => {
      toast.success(action === "confirm" ? "Thank you. We will now speak to the owner." : "Your request was withdrawn.");
      setConfirming(null);
      refresh();
    },
    onError: (error) => {
      toast.error(error);
      setConfirming(null);
    },
  });

  const status = statusText(data);
  const can = (action: string) => data.actions.includes(action);
  const { request } = data;
  const details: Array<[string, string]> = [
    ["Move-in date", request.moveInDate ? formatDate(request.moveInDate) : ""],
    ["Stay", request.leaseMonths ? `${request.leaseMonths} months` : ""],
    ["People", request.occupants ? String(request.occupants) : ""],
    ["Pets", request.hasPets === null ? "" : request.hasPets ? "Yes" : "No"],
    ["Work or study", request.occupation ?? ""],
  ];
  const shown = details.filter(([, value]) => value);

  return (
    <div className="stack stack--lg">
      <div className={`rcase__status${status.tone ? ` rcase__status--${status.tone}` : ""}`}>
        <b>{status.title}</b>
        <span>{status.text}</span>
      </div>

      {data.status === "Approved" && (
        <div className="rcase__done">
          <h3>Your lease agreement</h3>
          <span>Open My rentals to read and sign your lease agreement, and to report a problem if something needs fixing.</span>
          <Link className="btn" to="/my-rentals">Go to My rentals</Link>
        </div>
      )}

      <div className="rcase">
        <section className="rcase__card" aria-label="Conversation with RentEasy">
          <MessagePanel title="Your conversation with RentEasy" count={data.messages.filter((message) => message.authorKind !== "system").length}>
          <h3>Your conversation with RentEasy</h3>
          <CaseThread
            caseId={data.id}
            thread="renter"
            messages={data.messages}
            canWrite={can("message")}
            placeholder="Write to the RentEasy team. Please do not share phone numbers or emails; we keep everything here."
            emptyText="No messages yet. The team will write here."
          />
          </MessagePanel>
          {(can("confirm") || can("withdraw")) && (
            <div className="row" style={{ gap: 10, borderTop: "1px solid var(--line-soft)", paddingTop: 14 }}>
              {can("confirm") && <button type="button" className="btn" onClick={() => setConfirming("confirm")}>Yes, I want this home</button>}
              {can("withdraw") && <button type="button" className="btn btn--ghost" onClick={() => setConfirming("withdraw")}>Withdraw my request</button>}
            </div>
          )}
        </section>

        <aside className="stack">
          <section className="rcase__card">
            <h3>The home</h3>
            <div className="rcase__rows">
              <div><span>Home</span><b>{data.property.name}, {data.unit.unitNumber}</b></div>
              <div><span>City</span><b>{data.property.city}</b></div>
              <div><span>Rent</span><b>{php(data.unit.monthlyRent)} a month</b></div>
            </div>
            <Link className="link small" to={`/residences/${data.unit.id}`}>See the home</Link>
          </section>

          {shown.length > 0 && (
            <section className="rcase__card">
              <h3>What you told us</h3>
              <div className="rcase__rows">{shown.map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
              {request.message && <p className="muted small prewrap">“{request.message}”</p>}
            </section>
          )}

          <section className="rcase__card">
            <h3>Advance and hold</h3>
            <p className="muted small">
              To hold a home for you, we may ask for an advance of {data.terms.advanceMonths} month{data.terms.advanceMonths === 1 ? "" : "s"} of rent (usually {php(data.terms.advanceAmount)}). The home is then reserved for {data.terms.holdDays} days. It is refundable if the owner does not accept.
            </p>
            {data.money.advanceReceived > 0 && (
              <div className="rcase__rows">
                <div><span>You paid</span><b>{php(data.money.advanceReceived)}</b></div>
                {data.money.refunded > 0 && <div><span>Refunded to you</span><b>{php(data.money.refunded)}</b></div>}
              </div>
            )}
            {data.reservedUntil && data.status === "Pending" && <span className="tag tag--ok">This home is reserved for you until {formatDate(data.reservedUntil)}</span>}
            <p className="muted small">RentEasy records every payment. The team will tell you here how to pay when it is time. Please do not pay anyone else.</p>
          </section>
        </aside>
      </div>

      {confirming === "confirm" && (
        <ConfirmModal
          title="Yes, I want this home"
          message={<p>The team will now speak to the owner for you. They may also ask for an advance to hold the home. You can still change your mind later, and the advance is refundable if the owner does not accept.</p>}
          confirmLabel="Yes, I want it"
          busy={act.isPending}
          onConfirm={() => act.mutate("confirm")}
          onClose={() => setConfirming(null)}
        />
      )}
      {confirming === "withdraw" && (
        <ConfirmModal
          title="Withdraw your request?"
          message={<p>We will close this request. If you already paid an advance, the RentEasy team will handle it with you in this conversation.</p>}
          confirmLabel="Withdraw"
          danger
          busy={act.isPending}
          onConfirm={() => act.mutate("withdraw")}
          onClose={() => setConfirming(null)}
        />
      )}
    </div>
  );
}
