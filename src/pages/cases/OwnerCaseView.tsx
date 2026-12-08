import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import CaseThread from "../../components/CaseThread";
import MessagePanel from "../../components/MessagePanel";
import { useToast } from "../../components/Toast";
import { Alert, ConfirmModal, Field, Modal } from "../../components/ui";
import type { OwnerCase } from "../../lib/caseTypes";
import { formatDate, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import "../../styles/owner-case.css";

function leadText(data: OwnerCase): string {
  if (data.actions.includes("accept")) return "A verified renter is interested in your home. Please accept or decline. Your answer is shared only with RentEasy.";
  if (data.status === "Approved") return "This home is rented. RentEasy prepared the lease agreement for you and the tenant to sign.";
  if (data.status !== "Pending") return "This request was closed by RentEasy. No answer is needed.";
  if (data.decision === "accepted") return "Thank you. RentEasy is preparing the lease agreement for you and the tenant.";
  if (data.decision === "declined") return "You declined. Thank you for letting us know.";
  return "RentEasy is looking after this request.";
}

// The owner's page for one offer: who is interested, on what terms, and Accept or Decline.
export default function OwnerCaseView({ data, refresh }: { data: OwnerCase; refresh: () => void }) {
  const toast = useToast();
  const currency = useCurrency();
  const [dialog, setDialog] = useState<"accept" | "decline" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const answer = useMutation({
    mutationFn: (action: "accept" | "decline") => api.post(`/cases/${data.id}/owner-response`, { action, ...(note.trim() ? { note: note.trim() } : {}) }),
    onSuccess: (_result, action) => {
      toast.success(action === "accept" ? "Thank you. We will prepare the lease agreement." : "Thank you. We have noted your answer.");
      setDialog(null);
      setNote("");
      refresh();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const open = data.status === "Pending";
  const offer = data.offer;
  const canAnswer = data.actions.includes("accept") || data.actions.includes("decline");

  return (
    <>
      <Alert kind={canAnswer ? "warn" : "ok"}>{leadText(data)}</Alert>
      {data.status === "Approved" && <p style={{ marginTop: 12 }}><Link className="btn" to="/owner/tenants">Open tenants and leases</Link></p>}
      <div className="ownercase" style={{ marginTop: 18 }}>
        <div className="stack">
          {canAnswer && (
            <div className="ownercase__actions">
              {data.actions.includes("accept") && <button type="button" className="btn btn--lg" onClick={() => { setError(""); setDialog("accept"); }}>Accept this renter</button>}
              {data.actions.includes("decline") && <button type="button" className="btn btn--ghost btn--lg" onClick={() => { setError(""); setDialog("decline"); }}>Decline</button>}
            </div>
          )}
          <section className="ownercase__card">
            <div className="ownercase__who">
              <b>{data.renter.name}</b>
              {data.renter.verified && <span className="tag tag--ok">Verified</span>}
              <span className="muted small">Member since {formatDate(data.renter.memberSince)}</span>
            </div>
            {offer && (
              <>
                <h3 style={{ fontSize: 16 }}>What RentEasy is offering you</h3>
                <dl className="ownercase__facts">
                  <div><dt>Monthly rent</dt><dd>{formatMoney(offer.monthlyRent, currency)}</dd></div>
                  <div><dt>Move-in date</dt><dd>{offer.moveInDate ? formatDate(offer.moveInDate) : "To be agreed"}</dd></div>
                  <div><dt>Lease length</dt><dd>{offer.leaseMonths ? `${offer.leaseMonths} months` : "To be agreed"}</dd></div>
                </dl>
                {offer.note && <p className="muted">RentEasy says: {offer.note}</p>}
              </>
            )}
            <h3 style={{ fontSize: 16 }}>What the renter told us</h3>
            <dl className="ownercase__facts">
              <div><dt>People moving in</dt><dd>{data.request.occupants ?? "Not said"}</dd></div>
              <div><dt>Pets</dt><dd>{data.request.hasPets === null ? "Not said" : data.request.hasPets ? "Yes" : "No"}</dd></div>
              <div><dt>Work</dt><dd>{data.request.occupation || "Not said"}</dd></div>
            </dl>
            {data.advanceReceived && open && (
              <p className="ownercase__privacy">The renter has paid an advance, so this home is reserved for them{data.reservedUntil ? ` until ${formatDate(data.reservedUntil)}` : ""}.</p>
            )}
            <p className="ownercase__privacy">For everyone’s safety, the renter’s phone number and email are never shown, and you never need to contact them. RentEasy handles everything and keeps you informed.</p>
          </section>
        </div>
        <MessagePanel title="Your conversation with RentEasy" count={data.messages.filter((message) => message.authorKind !== "system").length} className="ownercase__card">
          <h3 style={{ fontSize: 18 }}>Your conversation with RentEasy</h3>
          <p className="muted small">Only you and the RentEasy team can read this. The renter cannot.</p>
          <CaseThread caseId={data.id} thread="owner" messages={data.messages} canWrite={data.actions.includes("message")} placeholder="Ask RentEasy a question or tell us your conditions" emptyText="No messages yet." />
        </MessagePanel>
      </div>

      {dialog === "accept" && (
        <ConfirmModal
          title="Accept this renter?"
          confirmLabel="Yes, accept"
          busy={answer.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => answer.mutate("accept")}
          message={
            <div className="stack stack--sm">
              <p>You agree to rent {data.property.name}, {data.unit.unitNumber} to this renter on the terms above.</p>
              <p className="muted">Next, RentEasy prepares the lease agreement. You and the tenant each read it and sign it online.</p>
              {error && <Alert>{error}</Alert>}
            </div>
          }
        />
      )}
      {dialog === "decline" && (
        <Modal title="Decline this renter?" onClose={() => setDialog(null)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); answer.mutate("decline"); }}>
            {error && <Alert>{error}</Alert>}
            <p className="muted">RentEasy will look after the renter. You do not need to do anything else.</p>
            <Field label="A private note for RentEasy (optional)" hint="Only the RentEasy team can read this. The renter does not see it.">
              {(id) => <textarea id={id} className="textarea" rows={3} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} />}
            </Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={() => setDialog(null)}>Back</button>
              <button type="submit" className="btn btn--danger" disabled={answer.isPending}>{answer.isPending ? "Sending…" : "Decline"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
