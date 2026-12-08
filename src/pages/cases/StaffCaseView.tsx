import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import CaseThread from "../../components/CaseThread";
import MessagePanel from "../../components/MessagePanel";
import { useToast } from "../../components/Toast";
import { Alert, Field, Modal, Tabs } from "../../components/ui";
import { PAYMENT_METHOD_LABEL, type CaseStage, type PaymentMethod, type StaffCase, type Thread } from "../../lib/caseTypes";
import { formatDate, formatDateTime, timeAgo } from "../../lib/format";
import type { Page, User } from "../../lib/types";
import "../../styles/staff-case.css";

const peso = (value: number) => `PHP ${value.toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);

// What the team should do now, in one line.
const NEXT_STEP: Record<CaseStage, string> = {
  Submitted: "Take this case, so the renter knows who is looking after it.",
  InReview: "Answer the renter and ask your questions in the Renter conversation. When they press “I want this home”, move on.",
  RenterConfirmed: "The renter wants the home. Take an advance to hold it if you like, then ask the owner.",
  OfferedToOwner: "Waiting for the owner. If they are slow, remind them in the Owner conversation.",
  OwnerAccepted: "Both sides agree. Complete the deal: the renter becomes the tenant and a lease draft is made.",
  OwnerDeclined: "The owner said no. Tell the renter in the Renter conversation, offer another home, or close the case and refund any advance.",
  Completed: "This deal is finished. The tenancy and lease were made.",
  Closed: "This case is closed.",
};

type Dialog = null | "assign" | "advance" | "hold" | "offer" | "finalize" | "close" | "refund";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="scase__row"><span>{label}</span><b>{children}</b></div>;
}

// A dialog that posts to a case action, shows the server's message when it refuses, and refreshes the page when it works.
function ActionModal({ title, caseId, action, onClose, refresh, children, build, submitLabel, onDone, wide, keepOpen }: {
  title: string;
  caseId: string;
  action: string;
  onClose: () => void;
  refresh: () => void;
  children: ReactNode;
  build: () => unknown | FormData;
  submitLabel: string;
  onDone?: (result: unknown) => void;
  wide?: boolean;
  // Stay open after success, because the dialog shows what happened next.
  keepOpen?: boolean;
}) {
  const toast = useToast();
  const [error, setError] = useState("");
  const run = useMutation({
    mutationFn: () => api.post<unknown>(`/cases/${caseId}/${action}`, build() as Record<string, unknown>),
    onSuccess: (result) => {
      toast.success("Done");
      refresh();
      onDone?.(result);
      if (!keepOpen) onClose();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    run.mutate();
  };
  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form className="stack" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        {children}
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={run.isPending}>{run.isPending ? "Working…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentFields({ values, setValues, receipt, setReceipt }: {
  values: { amount: string; method: PaymentMethod; reference: string; note: string; receivedAt: string };
  setValues: (next: { amount: string; method: PaymentMethod; reference: string; note: string; receivedAt: string }) => void;
  receipt: File | null;
  setReceipt: (file: File | null) => void;
}) {
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value });
  return (
    <>
      <div className="grid-2">
        <Field label="Amount (PHP)">{(id) => <input id={id} className="input" type="number" min="1" step="0.01" required value={values.amount} onChange={set("amount")} />}</Field>
        <Field label="How was it paid?">
          {(id) => (
            <select id={id} className="select" value={values.method} onChange={set("method")}>
              {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((key) => <option key={key} value={key}>{PAYMENT_METHOD_LABEL[key]}</option>)}
            </select>
          )}
        </Field>
        <Field label="Reference (optional)" hint="The GCash or bank reference number.">{(id) => <input id={id} className="input" value={values.reference} onChange={set("reference")} />}</Field>
        <Field label="Date received">{(id) => <input id={id} className="input" type="date" value={values.receivedAt} onChange={set("receivedAt")} />}</Field>
      </div>
      <Field label="Note (optional)">{(id) => <textarea id={id} className="textarea" rows={2} value={values.note} onChange={set("note")} />}</Field>
      <Field label="Receipt (optional)" hint="A screenshot or PDF. Private: only the team and the renter can open it.">
        {(id) => <input id={id} className="input" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} />}
      </Field>
      {receipt && <p className="muted small">{receipt.name}</p>}
    </>
  );
}

function paymentForm(values: { amount: string; method: PaymentMethod; reference: string; note: string; receivedAt: string }, receipt: File | null) {
  const form = new FormData();
  form.append("amount", values.amount);
  form.append("method", values.method);
  if (values.reference.trim()) form.append("reference", values.reference.trim());
  if (values.note.trim()) form.append("note", values.note.trim());
  if (values.receivedAt) form.append("receivedAt", values.receivedAt);
  if (receipt) form.append("receipt", receipt);
  return form;
}

function AdvanceModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [values, setValues] = useState({ amount: String(data.terms.advanceAmount), method: "gcash" as PaymentMethod, reference: "", note: "", receivedAt: today() });
  const [receipt, setReceipt] = useState<File | null>(null);
  return (
    <ActionModal title="Record an advance" caseId={data.id} action="advance" onClose={onClose} refresh={refresh} submitLabel="Record the advance" build={() => paymentForm(values, receipt)} wide>
      <p className="muted">Record money you already received from the renter, outside the website. {data.reservedUntil ? "The home is already held, so this only adds to the money held." : `The first advance holds the home for ${data.terms.holdDays} days, and other renters cannot ask for it meanwhile.`} The renter and the owner are told.</p>
      <PaymentFields values={values} setValues={setValues} receipt={receipt} setReceipt={setReceipt} />
    </ActionModal>
  );
}

function RefundModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [values, setValues] = useState({ amount: String(data.money.held), method: "gcash" as PaymentMethod, reference: "", note: "", receivedAt: today() });
  const [receipt, setReceipt] = useState<File | null>(null);
  // An admin only asks. The accountant (or a super admin) approves and pays, so nobody sends money out alone.
  const { isFinance } = useAuth();
  return (
    <ActionModal title={isFinance ? "Record a refund" : "Ask for a refund"} caseId={data.id} action="refund" onClose={onClose} refresh={refresh} submitLabel={isFinance ? "Record the refund" : "Ask the accountant"} build={() => paymentForm(values, receipt)} wide>
      {isFinance
        ? <p className="muted">Record money you sent back to the renter. Up to {peso(data.money.held)} is held. The renter is told.</p>
        : <p className="muted">Ask the accountant to refund up to {peso(data.money.held)} to the renter. Nothing is paid until the accountant approves it, and the renter is told then.</p>}
      <PaymentFields values={values} setValues={setValues} receipt={receipt} setReceipt={setReceipt} />
    </ActionModal>
  );
}

function OfferModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [form, setForm] = useState({ monthlyRent: String(data.unit.monthlyRent), moveInDate: data.request.moveInDate ?? "", leaseMonths: data.request.leaseMonths ? String(data.request.leaseMonths) : "", note: "" });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  return (
    <ActionModal
      title="Ask the owner"
      caseId={data.id}
      action="offer"
      onClose={onClose}
      refresh={refresh}
      submitLabel="Send to the owner"
      build={() => ({ ...(form.monthlyRent ? { monthlyRent: Number(form.monthlyRent) } : {}), moveInDate: form.moveInDate || undefined, ...(form.leaseMonths ? { leaseMonths: Number(form.leaseMonths) } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) })}
    >
      <p className="muted">The owner sees only a short name, “verified”, and what you write here. They never see the renter’s phone, email or full name, and they cannot reach the renter.</p>
      <div className="grid-2">
        <Field label="Monthly rent (PHP)">{(id) => <input id={id} className="input" type="number" min="1" step="0.01" value={form.monthlyRent} onChange={set("monthlyRent")} />}</Field>
        <Field label="Move-in date">{(id) => <input id={id} className="input" type="date" required value={form.moveInDate} onChange={set("moveInDate")} />}</Field>
        <Field label="Lease length (months)">{(id) => <input id={id} className="input" type="number" min="1" value={form.leaseMonths} onChange={set("leaseMonths")} />}</Field>
      </div>
      <Field label="A note for the owner (optional)">{(id) => <textarea id={id} className="textarea" rows={3} value={form.note} onChange={set("note")} />}</Field>
    </ActionModal>
  );
}

function FinalizeModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [startDate, setStartDate] = useState(data.offer?.moveInDate ?? data.request.moveInDate ?? today());
  const [result, setResult] = useState<{ tenancyId?: string; leaseId?: string } | null>(null);
  if (result) {
    return (
      <Modal title="The deal is done" onClose={onClose}>
        <div className="stack">
          <Alert kind="ok">The renter is now the tenant. Both sides were told, and a lease draft is ready.</Alert>
          <div className="row">
            {result.leaseId && <Link className="btn" to={`/leases/${result.leaseId}`}>Open the lease draft</Link>}
            <Link className="btn btn--ghost" to="/admin/tenancies">See tenancies</Link>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <ActionModal
      title="Complete the deal"
      caseId={data.id}
      action="finalize"
      onClose={onClose}
      refresh={refresh}
      submitLabel="Complete the deal"
      keepOpen
      build={() => ({ startDate })}
      onDone={(response) => setResult(response as { tenancyId?: string; leaseId?: string })}
    >
      <div className="stack stack--sm">
        <p className="muted">When you complete the deal:</p>
        <ul className="scase__list">
          <li>The renter becomes the tenant, and the home is marked as rented.</li>
          <li>The service fee ({peso(data.serviceFee.amount)}) is kept from the advance. Advance held now: {peso(data.money.held)}.</li>
          <li>A lease draft is made, ready for the owner and the tenant to sign.</li>
          <li>Other requests for this home are closed.</li>
        </ul>
        {data.money.held < data.serviceFee.amount && <Alert kind="warn">The advance is less than the service fee, so you will have to collect the rest separately. A note is added to the internal notes.</Alert>}
      </div>
      <Field label="Tenancy starts on">{(id) => <input id={id} className="input" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} />}</Field>
    </ActionModal>
  );
}

function CloseModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [reason, setReason] = useState("");
  const [keep, setKeep] = useState(false);
  return (
    <ActionModal title="Close this case" caseId={data.id} action="close" onClose={onClose} refresh={refresh} submitLabel="Close the case" build={() => ({ reason: reason.trim(), keepAdvance: keep || undefined })}>
      <p className="muted">The renter reads the reason, so keep it kind and clear. The home is released. If the owner was asked, they are told no answer is needed.</p>
      {data.money.held > 0 && (
        <Alert kind="warn">
          {peso(data.money.held)} of the renter’s advance is still held. Record the refund first. Or tick the box below if the advance is kept on purpose, and say why in the reason.
        </Alert>
      )}
      <Field label="Reason" hint="At least 5 characters.">{(id) => <textarea id={id} className="textarea" rows={3} required minLength={5} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
      {data.money.held > 0 && (
        <label className="check"><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} /> Keep the advance ({peso(data.money.held)}). I explained why above.</label>
      )}
    </ActionModal>
  );
}

function HoldModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [days, setDays] = useState("2");
  return (
    <ActionModal title="Hold the home longer" caseId={data.id} action="extend-hold" onClose={onClose} refresh={refresh} submitLabel="Extend the hold" build={() => ({ days: Number(days) })}>
      <p className="muted">The home is held until {formatDate(data.reservedUntil)}. Add days to that. The renter is told.</p>
      <Field label="Add how many days?">{(id) => <input id={id} className="input" type="number" min="1" max="14" required value={days} onChange={(event) => setDays(event.target.value)} />}</Field>
    </ActionModal>
  );
}

function AssignModal({ data, onClose, refresh }: { data: StaffCase; onClose: () => void; refresh: () => void }) {
  const [adminId, setAdminId] = useState(data.assignedAdmin?.id ?? "");
  const admins = useQuery({ queryKey: ["people", "team"], queryFn: async () => {
    const [a, b] = await Promise.all([api.get<Page<User>>("/users", { role: "admin", status: "Active", pageSize: 50 }), api.get<Page<User>>("/users", { role: "super_admin", status: "Active", pageSize: 50 })]);
    const seen = new Set<string>();
    return [...a.items, ...b.items].filter((user) => (seen.has(user.id) ? false : (seen.add(user.id), true)));
  } });
  return (
    <ActionModal title="Give this case to someone" caseId={data.id} action="assign" onClose={onClose} refresh={refresh} submitLabel="Give the case" build={() => ({ adminId })}>
      <p className="muted">The person you choose is told. They look after this request from now on.</p>
      <Field label="Team member">
        {(id) => (
          <select id={id} className="select" required value={adminId} onChange={(event) => setAdminId(event.target.value)}>
            <option value="">{admins.isLoading ? "Loading…" : "Choose…"}</option>
            {admins.data?.map((user) => <option key={user.id} value={user.id}>{user.fullName}</option>)}
          </select>
        )}
      </Field>
    </ActionModal>
  );
}

function TakeButton({ data, refresh }: { data: StaffCase; refresh: () => void }) {
  const toast = useToast();
  const take = useMutation({
    mutationFn: () => api.post(`/cases/${data.id}/take`, {}),
    onSuccess: () => {
      toast.success("This case is yours now");
      refresh();
    },
    onError: toast.error,
  });
  return <button type="button" className="btn" disabled={take.isPending} onClick={() => take.mutate()}>{take.isPending ? "Taking…" : "Take this case"}</button>;
}

export default function StaffCaseView({ data, refresh }: { data: StaffCase; refresh: () => void }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tab, setTab] = useState<Thread>("renter");
  const has = (action: string) => data.actions.includes(action);
  const close = () => setDialog(null);
  const ownerAsked = Boolean(data.offer);
  const tabs = [{ id: "renter", label: "Renter" }, ...(ownerAsked ? [{ id: "owner", label: "Owner" }] : []), { id: "internal", label: "Internal notes" }];
  const latestOf = (messages: Array<{ authorKind: string; authorName: string; createdAt: string }>) => {
    const last = [...messages].reverse().find((message) => message.authorKind !== "system");
    return last ? `last from ${last.authorName}` : undefined;
  };
  const messagesFor = (thread: Thread) => data.messages.filter((message) => message.thread === thread);
  const active = tabs.some((item) => item.id === tab) ? tab : "renter";
  const requestInfo = data.request;

  return (
    <div className="scase">
      <div className="scase__next">
        <div>
          <span className="scase__eyebrow">What to do now</span>
          <p>{NEXT_STEP[data.stage]}</p>
          {data.closedReason && data.status !== "Approved" && <p className="muted small">Closed: {data.closedReason}</p>}
        </div>
        <div className="row">
          {has("take") && <TakeButton data={data} refresh={refresh} />}
          {has("offer") && <button type="button" className="btn" onClick={() => setDialog("offer")}>Ask the owner</button>}
          {has("finalize") && <button type="button" className="btn" onClick={() => setDialog("finalize")}>Complete the deal</button>}
        </div>
      </div>

      <div className="scase__grid">
        <div className="stack">
          <section className="panel stack stack--sm">
            <h3>The renter</h3>
            <Row label="Name">{data.renter.name} {data.renter.verified ? <span className="tag tag--ok">Verified</span> : <span className="tag tag--warn">Not verified</span>}</Row>
            <Row label="Email">{data.renter.email}</Row>
            <Row label="Phone">{data.renter.phone ?? "Not given"}</Row>
            <Row label="Member since">{formatDate(data.renter.memberSince)}</Row>
            <hr className="scase__rule" />
            <p className="muted small">What they told us</p>
            <Row label="Move-in date">{requestInfo.moveInDate ? formatDate(requestInfo.moveInDate) : "Not said"}</Row>
            <Row label="People">{requestInfo.occupants ?? "Not said"}</Row>
            <Row label="Pets">{requestInfo.hasPets === null ? "Not said" : requestInfo.hasPets ? "Yes" : "No"}</Row>
            <Row label="Work">{requestInfo.occupation ?? "Not said"}</Row>
            <Row label="Lease length">{requestInfo.leaseMonths ? `${requestInfo.leaseMonths} months` : "Not said"}</Row>
            {requestInfo.message && <blockquote className="scase__quote">“{requestInfo.message}”</blockquote>}
          </section>

          <section className="panel stack stack--sm">
            <h3>The case</h3>
            <Row label="Owner">{data.owner.name}</Row>
            <Row label="Looked after by">{data.assignedAdmin?.name ?? "Nobody yet"}</Row>
            <Row label="Asked on">{formatDateTime(data.createdAt)}</Row>
            <Row label="Last activity">{timeAgo(data.lastActivityAt)}</Row>
            {data.renterConfirmedAt && <Row label="Renter confirmed">{formatDate(data.renterConfirmedAt)}</Row>}
            {data.reservedUntil && <Row label="Home held until">{formatDateTime(data.reservedUntil)}</Row>}
            {data.offer && (
              <>
                <hr className="scase__rule" />
                <p className="muted small">Offer sent to the owner on {formatDate(data.offer.sentAt)}</p>
                <Row label="Rent">{peso(data.offer.monthlyRent)}</Row>
                <Row label="Move-in">{data.offer.moveInDate ? formatDate(data.offer.moveInDate) : "-"}</Row>
                <Row label="Lease">{data.offer.leaseMonths ? `${data.offer.leaseMonths} months` : "-"}</Row>
                {data.offer.note && <blockquote className="scase__quote">{data.offer.note}</blockquote>}
                <Row label="Owner’s answer">{data.decision === "accepted" ? <span className="tag tag--ok">Accepted</span> : data.decision === "declined" ? <span className="tag tag--bad">Declined</span> : <span className="tag">Not yet</span>}</Row>
                {data.ownerNote && <blockquote className="scase__quote"><span className="muted small">Owner’s private note, for the team only</span><br />{data.ownerNote}</blockquote>}
              </>
            )}
            <div className="row scase__buttons">
              {has("assign") && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog("assign")}>Give to someone</button>}
              {has("close") && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog("close")}>Close the case</button>}
            </div>
          </section>

          <section className="panel stack stack--sm">
            <h3>Money</h3>
            <Row label="Advance received">{peso(data.money.advanceReceived)}</Row>
            <Row label="Refunded">{peso(data.money.refunded)}</Row>
            <Row label="Service fee kept">{peso(data.money.serviceFeeKept)}</Row>
            {data.money.refundPending > 0 && <Row label="Refund waiting for approval">{peso(data.money.refundPending)}</Row>}
            <Row label="Held now">{peso(data.money.held)}</Row>
            <p className="muted small">
              Planned service fee: {peso(data.serviceFee.amount)} ({data.serviceFee.mode === "percent" ? `${data.serviceFee.value}% of the first month` : "fixed"}). It is kept from the advance when the deal is completed. Suggested advance: {peso(data.terms.advanceAmount)} ({data.terms.advanceMonths} {data.terms.advanceMonths === 1 ? "month" : "months"}).
            </p>
            <div className="row scase__buttons">
              {has("record_advance") && <button type="button" className="btn btn--sm" onClick={() => setDialog("advance")}>Record an advance</button>}
              {has("extend_hold") && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog("hold")}>Hold longer</button>}
              {has("refund") && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog("refund")}>Record a refund</button>}
            </div>
            {data.payments.length > 0 && (
              <ul className="scase__ledger">
                {data.payments.map((payment) => (
                  <li key={payment.id}>
                    <div>
                      <b>{payment.kind === "advance" ? "Advance" : payment.kind === "refund" ? "Refund" : payment.kind === "applied_to_rent" ? "Applied to rent" : "Service fee"}</b>
                      {payment.approval === "Pending" && <span className="tag tag--pending" style={{ marginLeft: 6 }}>Waiting for the accountant</span>}
                      {payment.approval === "Rejected" && <span className="tag tag--bad" style={{ marginLeft: 6 }}>Not approved</span>}
                      {(payment.kind === "advance" || (payment.kind === "refund" && payment.approval === "Approved")) && (
                        <span className={`tag ${payment.check === "Confirmed" ? "tag--ok" : payment.check === "Disputed" ? "tag--bad" : ""}`} style={{ marginLeft: 6 }}>{payment.check === "Confirmed" ? "Matched" : payment.check === "Disputed" ? "Disputed" : "Not matched yet"}</span>
                      )}
                      <span className="muted small"> {PAYMENT_METHOD_LABEL[payment.method]}{payment.reference ? ` · ${payment.reference}` : ""} · {formatDate(payment.receivedAt)} · by {payment.recordedBy}</span>
                      {payment.note && <div className="muted small">{payment.note}</div>}
                      {payment.approval === "Rejected" && payment.approvalNote && <div className="muted small">Why: {payment.approvalNote}</div>}
                      {payment.check !== "Unchecked" && <div className="muted small">{payment.check === "Confirmed" ? "Matched" : "Disputed"} by {payment.checkedBy}{payment.statementRef ? ` · ${payment.statementRef}` : ""}</div>}
                      {payment.files.map((file) => file.downloadUrl && <a key={file.id} className="link small" href={file.downloadUrl}>Receipt: {file.originalName}</a>)}
                    </div>
                    <b className={payment.kind === "refund" ? "scase__neg" : undefined} style={payment.approval === "Rejected" ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>{payment.kind === "refund" ? "-" : ""}{peso(payment.amount)}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <MessagePanel title="Conversations" count={data.messages.filter((message) => message.authorKind !== "system").length} latest={latestOf(data.messages)} className="panel stack scase__chat">
          <Tabs tabs={tabs} value={active} onChange={(id) => setTab(id as Thread)} />
          {active === "renter" && (
            <>
              <p className="muted small">Everything here is seen by the renter, and only by them. Phone numbers and emails they type are hidden from you in the Owner conversation, not here.</p>
              <CaseThread caseId={data.id} thread="renter" messages={messagesFor("renter")} canWrite={has("message:renter")} placeholder="Write to the renter" emptyText="No messages yet. Say hello and ask what you need to know." />
            </>
          )}
          {active === "owner" && (
            <>
              <p className="muted small">Everything here is seen by the owner, and only by them. The renter never reads it.</p>
              <CaseThread caseId={data.id} thread="owner" messages={messagesFor("owner")} canWrite={has("message:owner")} placeholder="Write to the owner" emptyText="Nothing yet." />
            </>
          )}
          {active === "internal" && (
            <>
              <p className="scase__private">Private notes for the RentEasy team. The renter and the owner can never see these.</p>
              <CaseThread caseId={data.id} thread="internal" messages={messagesFor("internal")} canWrite={has("message:internal")} placeholder="Write a note for the team" emptyText="No notes yet." />
            </>
          )}
        </MessagePanel>
      </div>

      {dialog === "assign" && <AssignModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "advance" && <AdvanceModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "hold" && <HoldModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "offer" && <OfferModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "finalize" && <FinalizeModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "close" && <CloseModal data={data} onClose={close} refresh={refresh} />}
      {dialog === "refund" && <RefundModal data={data} onClose={close} refresh={refresh} />}
    </div>
  );
}
