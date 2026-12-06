import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useToast } from "../../components/Toast";
import { Alert, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../../lib/caseTypes";
import { formatDate, formatDateTime } from "../../lib/format";
import { invoiceTag, ITEM_LABEL, monthLabel, peso, type Invoice, type ItemKind } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

const today = () => new Date().toISOString().slice(0, 10);

function PaymentModal({ invoice, onClose, done }: { invoice: Invoice; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ amount: String(invoice.balance), method: "gcash" as PaymentMethod, reference: "", receivedAt: today(), note: "", matched: false });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post<Invoice>(`/finance/invoices/${invoice.id}/payments`, { amount: Number(values.amount), method: values.method, reference: values.reference.trim() || undefined, receivedAt: values.receivedAt, note: values.note.trim() || undefined, matchedToStatement: values.matched || undefined }),
    onSuccess: () => { toast.success("Payment recorded. The tenant was told."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value });
  return (
    <Modal title="Record a payment" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Money you have already received for {invoice.code}. {peso(invoice.balance)} is still owed.</p>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="Amount">{(id) => <input id={id} className="input" inputMode="decimal" autoFocus value={values.amount} onChange={set("amount")} />}</Field>
          <Field label="Received on">{(id) => <input id={id} className="input" type="date" max={today()} value={values.receivedAt} onChange={set("receivedAt")} />}</Field>
        </div>
        <div className="grid-2">
          <Field label="How it was paid">{(id) => <select id={id} className="select" value={values.method} onChange={set("method")}>{(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((key) => <option key={key} value={key}>{PAYMENT_METHOD_LABEL[key]}</option>)}</select>}</Field>
          <Field label="Reference number" hint={values.method === "cash" ? "Optional for cash." : "From the bank, GCash or Maya. Needed to match it later."}>{(id) => <input id={id} className="input" maxLength={120} value={values.reference} onChange={set("reference")} />}</Field>
        </div>
        <Field label="Note" hint="Optional.">{(id) => <input id={id} className="input" maxLength={300} value={values.note} onChange={set("note")} />}</Field>
        <label className="check"><input type="checkbox" checked={values.matched} onChange={(event) => setValues({ ...values, matched: event.target.checked })} /> I am entering this from the statement, so it is already matched.</label>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "Record the payment"}</button></div>
      </form>
    </Modal>
  );
}

function LineModal({ invoice, onClose, done }: { invoice: Invoice; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<ItemKind>("adjustment");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post<Invoice>(`/finance/invoices/${invoice.id}/items`, { kind, label: label.trim(), amount: Number(amount) }),
    onSuccess: () => { toast.success("The line was added."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Add a line to this bill" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">A discount, a waived fee or an extra charge is a visible line, never a silent edit. The tenant is told when a charge is added.</p>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="What it is">{(id) => <select id={id} className="select" value={kind} onChange={(event) => setKind(event.target.value as ItemKind)}>{(["adjustment", "service", "utility", "late_fee", "deposit"] as ItemKind[]).map((key) => <option key={key} value={key}>{ITEM_LABEL[key]}</option>)}</select>}</Field>
          <Field label="Amount" hint="Use a minus sign for a discount.">{(id) => <input id={id} className="input" inputMode="decimal" autoFocus value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
        </div>
        <Field label="Why" hint="The tenant sees this line.">{(id) => <input id={id} className="input" maxLength={160} value={label} onChange={(event) => setLabel(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "Add the line"}</button></div>
      </form>
    </Modal>
  );
}

function VoidModal({ invoice, onClose, done }: { invoice: Invoice; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post<Invoice>(`/finance/invoices/${invoice.id}/void`, { reason: reason.trim() }),
    onSuccess: () => { toast.success("The bill was cancelled."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Cancel this bill" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">The bill stays in the records as cancelled, with your reason, and the tenant is told. A bill with payments cannot be cancelled.</p>
        {error && <Alert>{error}</Alert>}
        <Field label="Reason">{(id) => <input id={id} className="input" autoFocus maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Keep it</button><button className="btn btn--danger" disabled={save.isPending}>{save.isPending ? "Working…" : "Cancel the bill"}</button></div>
      </form>
    </Modal>
  );
}

// One bill. The accountant sees it at /finance/invoices/:id with the actions; a tenant sees it at /my-bills/:id, read only.
// The tenant tells us they sent money. It waits until the accountant sees it in the statement.
function ClaimModal({ invoice, onClose, done }: { invoice: Invoice; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ amount: String(invoice.balance), method: "gcash" as PaymentMethod, reference: "", paidOn: today(), note: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post<Invoice>(`/bills/${invoice.id}/paid`, { amount: Number(values.amount), method: values.method, reference: values.reference.trim() || undefined, paidOn: values.paidOn, note: values.note.trim() || undefined }),
    onSuccess: () => { toast.success("Thank you. We will check it and update your bill."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value });
  return (
    <Modal title="I paid this bill" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Tell us about the payment you sent for {invoice.code}. The bill shows it as “waiting” until our accountant finds it in the bank, GCash or Maya statement, usually within a day.</p>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="Amount you paid (PHP)">{(id) => <input id={id} className="input" type="number" min={1} step="0.01" required value={values.amount} onChange={set("amount")} />}</Field>
          <Field label="Paid on">{(id) => <input id={id} className="input" type="date" max={today()} required value={values.paidOn} onChange={set("paidOn")} />}</Field>
          <Field label="How did you pay?">{(id) => <select id={id} className="input" value={values.method} onChange={set("method")}>{(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((method) => <option key={method} value={method}>{PAYMENT_METHOD_LABEL[method]}</option>)}</select>}</Field>
          <Field label={values.method === "cash" ? "Reference (if any)" : "Reference number"} hint={values.method === "cash" ? undefined : "The number on your receipt or the app. It lets us find your payment."}>{(id) => <input id={id} className="input" maxLength={120} value={values.reference} onChange={set("reference")} />}</Field>
        </div>
        <Field label="Anything we should know (optional)">{(id) => <input id={id} className="input" maxLength={300} value={values.note} onChange={set("note")} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>{save.isPending ? "Sending…" : "Send"}</button></div>
      </form>
    </Modal>
  );
}

export default function InvoiceDetail({ tenantView = false, openId }: { tenantView?: boolean; openId?: string }) {
  const params = useParams();
  const id = openId ?? params.id ?? "";
  const toast = useToast();
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<null | "pay" | "line" | "void" | "claim">(null);
  const path = tenantView ? `/bills/${id}` : `/finance/invoices/${id}`;
  const query = useQuery({ queryKey: ["invoice", tenantView ? "mine" : "books", id], queryFn: () => api.get<Invoice>(path), retry: false });
  usePageTitle("Bill");

  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["invoice"] }); queryClient.invalidateQueries({ queryKey: ["finance"] }); queryClient.invalidateQueries({ queryKey: ["bills"] }); };
  const remind = useMutation({ mutationFn: () => api.post(`/finance/invoices/${id}/remind`), onSuccess: () => toast.success("A reminder was sent to the tenant."), onError: (caught) => toast.error(errorMessage(caught)) });
  const removeLine = useMutation({ mutationFn: (itemId: string) => api.delete(`/finance/invoices/${id}/items/${itemId}`), onSuccess: () => { toast.success("The line was removed."); refresh(); }, onError: (caught) => toast.error(errorMessage(caught)) });

  if (query.isLoading) return <Spinner />;
  if (query.isError || !query.data) return <div className="container page"><Empty title="This bill was not found"><p>It may belong to someone else, or it no longer exists.</p></Empty></div>;
  const invoice = query.data;
  const tag = invoiceTag(invoice);
  const open = invoice.status === "Open" || invoice.status === "PartiallyPaid";
  const back = tenantView ? { to: "/my-bills", label: "My bills" } : { to: "/finance/invoices", label: "All bills" };

  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to={back.to}>← {back.label}</Link></p>
      <PageHeader
        eyebrow={`${invoice.code}${invoice.period ? ` · ${monthLabel(invoice.period)}` : ""}`}
        title={invoice.title}
        subtitle={`${invoice.home.propertyName}, ${invoice.home.unitNumber}${tenantView ? "" : ` · ${invoice.tenant.name}`}`}
        actions={<span className={`tag${tag.tone ? ` tag--${tag.tone}` : ""}`}>{tag.label}</span>}
      />
      <div className="stack stack--lg">
        {tenantView && open && (
          <section className="panel stack">
            <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div>
                <h2 style={{ fontSize: 24 }}>How to pay</h2>
                <p className="muted">{invoice.overdue ? `This bill was due on ${formatDate(invoice.dueDate)}.` : `Please pay by ${formatDate(invoice.dueDate)}.`} Send {peso(invoice.balance)} to RentEasy:</p>
              </div>
              {!invoice.payments.some((payment) => payment.state === "waiting") && <button type="button" className="btn" onClick={() => setModal("claim")}>I paid</button>}
            </div>
            <p style={{ whiteSpace: "pre-line", fontWeight: 600 }}>{invoice.payInstructions || "The RentEasy team will send you the payment details. Ask them if you do not have them yet."}</p>
            <p className="muted small">After you pay, press “I paid” and add the reference number. RentEasy collects the rent for the owner, so always pay RentEasy and never the owner directly.</p>
          </section>
        )}
        {invoice.status === "Void" && <Alert kind="warn">This bill was cancelled{invoice.voidReason ? `: ${invoice.voidReason}` : "."}</Alert>}
        <div className="numbers">
          <div className="numbers__card"><b>{peso(invoice.total)}</b><span>Total</span></div>
          <div className="numbers__card"><b>{peso(invoice.paid)}</b><span>Paid</span></div>
          <div className="numbers__card"><b className={invoice.overdue ? "fin__neg" : undefined}>{peso(invoice.balance)}</b><span>Still owed</span></div>
          <div className="numbers__card"><b style={{ fontSize: 20 }}>{formatDate(invoice.dueDate)}</b><span>Due on</span></div>
        </div>

        {!tenantView && open && (
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={() => setModal("pay")}>Record a payment</button>
            <button type="button" className="btn btn--ghost" onClick={() => setModal("line")}>Add a line</button>
            <button type="button" className="btn btn--ghost" disabled={remind.isPending} onClick={() => remind.mutate()}>Send a reminder</button>
            {invoice.paid === 0 && <button type="button" className="btn btn--ghost" onClick={() => setModal("void")}>Cancel the bill</button>}
          </div>
        )}

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>What this bill is for</h2>
          <div className="table-wrap">
            <table className="fin__lines">
              <thead><tr><th>Charge</th><th>Kind</th><th className="right">Amount</th>{!tenantView && open && <th></th>}</tr></thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.label}</td><td className="muted">{ITEM_LABEL[item.kind]}</td>
                    <td className={`right${item.amount < 0 ? " fin__neg" : ""}`}>{item.amount < 0 ? "-" : ""}{peso(Math.abs(item.amount))}</td>
                    {!tenantView && open && <td className="right">{item.kind !== "rent" && <button type="button" className="link link--danger small" onClick={() => removeLine.mutate(item.id)}>Remove</button>}</td>}
                  </tr>
                ))}
                <tr className="fin__total"><td>Total</td><td></td><td className="right">{peso(invoice.total)}</td>{!tenantView && open && <td></td>}</tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Payments</h2>
          {invoice.payments.length === 0 ? <p className="muted">No payment has been recorded yet.</p> : (
            <div className="table-wrap">
              <table className="fin__lines">
                <thead><tr><th>Received</th><th>How</th><th>Reference</th><th className="right">Amount</th>{tenantView ? <th>Status</th> : <th>Matched to the statement</th>}</tr></thead>
                <tbody>
                  {invoice.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.receivedAt)}<br /><span className="muted small">by {payment.recordedBy}</span></td>
                      <td>{PAYMENT_METHOD_LABEL[payment.method]}</td>
                      <td>{payment.reference ?? "-"}{payment.note && <div className="muted small">{payment.note}</div>}</td>
                      <td className="right">{peso(payment.amount)}</td>
                      {tenantView && <td><span className={`tag ${payment.state === "counted" ? "tag--ok" : payment.state === "rejected" ? "tag--bad" : "tag--pending"}`}>{payment.state === "counted" ? "Received" : payment.state === "rejected" ? "We could not find it" : "Waiting for us to check"}</span></td>}
                      {!tenantView && (
                        <td>
                          <span className={`tag ${payment.check === "Confirmed" ? "tag--ok" : payment.check === "Disputed" ? "tag--bad" : payment.check === "Claimed" ? "tag--pending" : ""}`}>{payment.check === "Confirmed" ? "Matched" : payment.check === "Disputed" ? "Disputed" : payment.check === "Claimed" ? "Tenant says paid" : "Not matched yet"}</span>
                          {payment.check !== "Unchecked" && payment.check !== "Claimed" && <div className="muted small">{payment.checkedBy} · {payment.statementRef} · {formatDateTime(payment.checkedAt ?? null)}</div>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!tenantView && invoice.payments.some((payment) => payment.check !== "Confirmed") && <p className="small"><Link className="link" to="/finance/reconcile">Match payments to the statement →</Link></p>}
        </section>

        {invoice.note && <p className="muted small">Note: {invoice.note}</p>}
      </div>
      {modal === "pay" && <PaymentModal invoice={invoice} onClose={() => setModal(null)} done={refresh} />}
      {modal === "line" && <LineModal invoice={invoice} onClose={() => setModal(null)} done={refresh} />}
      {modal === "claim" && <ClaimModal invoice={invoice} onClose={() => setModal(null)} done={refresh} />}
      {modal === "void" && <VoidModal invoice={invoice} onClose={() => setModal(null)} done={refresh} />}
    </div>
  );
}
