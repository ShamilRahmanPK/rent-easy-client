import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../../lib/caseTypes";
import { formatDate, timeAgo } from "../../lib/format";
import { peso, type RefundRequest } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

function DecisionModal({ request, decision, onClose, done }: { request: RefundRequest; decision: "approve" | "reject"; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod>(request.method);
  const [reference, setReference] = useState(request.reference ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/finance/approvals/${request.id}`, decision === "approve" ? { decision, method, reference: reference.trim() || undefined, note: note.trim() || undefined } : { decision, note: note.trim() }),
    onSuccess: () => { toast.success(decision === "approve" ? "Approved. The renter was told." : "The refund was not approved. The admin was told."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title={decision === "approve" ? "Approve this refund" : "Do not approve this refund"} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">{peso(request.amount)} back to {request.renter} for {request.home}, asked for by {request.requestedBy}.</p>
        {error && <Alert>{error}</Alert>}
        {decision === "approve" ? (
          <>
            <p className="muted">Approve it after you have sent the money. Enter how you paid and the transfer reference, so it can be matched to the statement.</p>
            <div className="grid-2">
              <Field label="How you paid">{(id) => <select id={id} className="select" value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>{(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((key) => <option key={key} value={key}>{PAYMENT_METHOD_LABEL[key]}</option>)}</select>}</Field>
              <Field label="Transfer reference">{(id) => <input id={id} className="input" autoFocus maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} />}</Field>
            </div>
            <Field label="Note" hint="Optional.">{(id) => <input id={id} className="input" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
          </>
        ) : (
          <Field label="Why not" hint="The admin who asked sees this.">{(id) => <input id={id} className="input" autoFocus maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
        )}
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className={`btn${decision === "reject" ? " btn--danger" : ""}`} disabled={save.isPending}>{save.isPending ? "Saving…" : decision === "approve" ? "Approve the refund" : "Do not approve"}</button></div>
      </form>
    </Modal>
  );
}

export default function Approvals() {
  usePageTitle("Approvals");
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"pending" | "decided">("pending");
  const [dialog, setDialog] = useState<{ request: RefundRequest; decision: "approve" | "reject" } | null>(null);
  const list = useQuery({ queryKey: ["finance", "approvals", tab], queryFn: () => api.get<RefundRequest[]>("/finance/approvals", { state: tab }) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["finance"] });

  const aside = (
    <AsideCard eyebrow="Helper" title="Why refunds need approval">
      <AsideSteps steps={[
        { title: "Two people", text: "An admin asks for a refund when a deal falls through. The accountant approves it, so no one pays money out alone." },
        { title: "Pay, then approve", text: "Send the money, then approve it here with the transfer reference. The renter is told then." },
        { title: "Say no if it is wrong", text: "A refused refund goes back into the renter’s advance, and the admin sees your reason." },
      ]} />
      <p className="aside__text">You cannot approve a refund you asked for yourself. Large refunds can be set to need a super admin, in Settings.</p>
    </AsideCard>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Approvals" subtitle="Refunds that admins have asked for." />
      <WithAside aside={aside}>
        <div className="stack">
          <div className="fin__chips" role="group" aria-label="Show">
            <button type="button" className="caselist__chip" aria-pressed={tab === "pending"} onClick={() => setTab("pending")}>Waiting for you</button>
            <button type="button" className="caselist__chip" aria-pressed={tab === "decided"} onClick={() => setTab("decided")}>Decided</button>
          </div>
          {list.isLoading && <Spinner />}
          {list.data && list.data.length === 0 && <Empty title={tab === "pending" ? "Nothing to approve" : "No decisions yet"}>{tab === "pending" ? "When an admin asks for a refund, it appears here." : "Approved and refused refunds are listed here."}</Empty>}
          {list.data?.map((request) => (
            <article key={request.id} className="fin__approval">
              <header>
                <b>{peso(request.amount)}</b>
                <span className={`tag ${request.approval === "Approved" ? "tag--ok" : request.approval === "Rejected" ? "tag--bad" : "tag--pending"}`}>{request.approval === "Pending" ? "Waiting for approval" : request.approval === "Approved" ? "Approved" : "Not approved"}</span>
              </header>
              <div>To <b>{request.renter}</b> · {request.home}</div>
              <div className="muted small">Asked by {request.requestedBy} {timeAgo(request.requestedAt)} · {PAYMENT_METHOD_LABEL[request.method]}{request.reference ? ` · ${request.reference}` : ""}</div>
              {request.note && <div className="scase__quote">{request.note}</div>}
              {request.approval !== "Pending" && <div className="muted small">{request.approval === "Approved" ? "Approved" : "Not approved"} by {request.decidedBy} on {formatDate(request.decidedAt)}{request.decisionNote ? ` · ${request.decisionNote}` : ""}</div>}
              {request.approval === "Pending" && request.needsSuperAdmin && !request.canDecide && <Alert kind="warn">This amount needs a super admin to approve it.</Alert>}
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {request.canDecide && <button type="button" className="btn" onClick={() => setDialog({ request, decision: "approve" })}>Approve</button>}
                {request.canDecide && <button type="button" className="btn btn--ghost" onClick={() => setDialog({ request, decision: "reject" })}>Do not approve</button>}
                <Link className="link small" to={`/cases/${request.caseId}`}>Open the case</Link>
              </div>
            </article>
          ))}
        </div>
      </WithAside>
      {dialog && <DecisionModal request={dialog.request} decision={dialog.decision} onClose={() => setDialog(null)} done={refresh} />}
    </div>
  );
}
