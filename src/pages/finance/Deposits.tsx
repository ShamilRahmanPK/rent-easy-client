import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { peso, type DepositReturn } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";

function PayModal({ item, onClose, done }: { item: DepositReturn; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod>("bank");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/finance/deposits/${item.id}/pay`, { method, reference: reference.trim() }),
    onSuccess: () => { toast.success("Recorded. The tenant was told."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title={`Return the deposit to ${item.tenant.name}`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Record this after you have sent {peso(item.refund)} for {item.home}. It cannot be changed once recorded.</p>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="How you paid">{(id) => <select id={id} className="select" value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>{(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((key) => <option key={key} value={key}>{PAYMENT_METHOD_LABEL[key]}</option>)}</select>}</Field>
          <Field label="Transfer reference">{(id) => <input id={id} className="input" autoFocus required maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} />}</Field>
        </div>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "I sent the money"}</button></div>
      </form>
    </Modal>
  );
}

export default function Deposits() {
  usePageTitle("Deposits");
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState<DepositReturn | null>(null);
  const list = useQuery({ queryKey: ["finance", "deposits"], queryFn: () => api.get<{ items: DepositReturn[] }>("/finance/deposits") });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["finance"] });
  if (list.isLoading) return <Spinner />;
  const items = list.data?.items ?? [];
  const waiting = items.filter((item) => item.status === "Proposed");
  const paid = items.filter((item) => item.status === "Paid");

  const card = (item: DepositReturn) => (
    <div key={item.id} className="panel stack">
      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <h3 style={{ fontSize: 20 }}>{item.tenant.name}</h3>
          <span className="muted small">{item.home} · {item.status === "Paid" ? `returned ${formatDate(item.paidAt)} by ${item.paidBy ?? "-"} (${item.method ? PAYMENT_METHOD_LABEL[item.method] : ""}, ${item.reference})` : `due ${formatDate(item.dueDate)}`}</span>
          {item.overdue && <div><span className="tag tag--bad">Overdue. The tenant was promised this by {formatDate(item.dueDate)}.</span></div>}
        </div>
        <div style={{ textAlign: "right" }}><b style={{ fontSize: 24 }}>{peso(item.refund)}</b><br /><span className="muted small">to return</span></div>
      </div>
      <table className="fin__lines">
        <tbody>
          <tr><td>Deposit held</td><td className="right">{peso(item.held)}</td></tr>
          {item.items.map((line) => <tr key={line.id}><td>Kept: {line.label}</td><td className="right fin__neg">-{peso(line.amount)}</td></tr>)}
          <tr className="fin__total"><td>Returned to the tenant</td><td className="right">{peso(item.refund)}</td></tr>
        </tbody>
      </table>
      {item.note && <p className="muted small">Note: {item.note}</p>}
      {item.status === "Proposed" && <div><button type="button" className="btn" onClick={() => setPaying(item)}>Return the deposit</button></div>}
    </div>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Deposit returns" subtitle="Deposits go back to tenants within 14 days of moving out, less what the team recorded as kept." />
      <WithAside aside={<AsideCard eyebrow="Helper" title="How a deposit goes back"><AsideSteps steps={[
        { title: "1. The tenant moves out", text: "The team checks the home and ends the tenancy." },
        { title: "2. The team settles it", text: "They list anything kept, such as damage or unpaid bills. It shows here with the due date." },
        { title: "3. You send the money", text: "Record how you paid and the reference. The tenant is told and sees the breakdown." },
      ]} /></AsideCard>}>
        <div className="stack stack--lg">
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>To return</h2>
            {waiting.length === 0 ? <Empty title="No deposit is waiting">When the team settles a deposit after a move-out, it appears here.</Empty> : waiting.map(card)}
          </section>
          {paid.length > 0 && <section className="stack"><h2 style={{ fontSize: 24 }}>Returned</h2>{paid.map(card)}</section>}
        </div>
      </WithAside>
      {paying && <PayModal item={paying} onClose={() => setPaying(null)} done={refresh} />}
    </div>
  );
}
