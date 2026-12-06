import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, ConfirmModal, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { monthLabel, peso, type Payout } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

interface PayoutList { items: Payout[]; feeSet: boolean; payoutDay: number; suggestedPeriod: string }
const money = (value: number) => `${value < 0 ? "-" : ""}${peso(Math.abs(value))}`;

function PayModal({ payout, onClose, done }: { payout: Payout; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod>("bank");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/finance/payouts/${payout.id}/pay`, { method, reference: reference.trim() }),
    onSuccess: () => { toast.success("Recorded. The owner was told and can see the statement."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title={`Pay ${payout.owner?.fullName}`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Record this after you have sent {peso(payout.net)} for {monthLabel(payout.period)}. It cannot be changed once recorded.</p>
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

function CostModal({ payout, onClose, done }: { payout: Payout; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/finance/payouts/${payout.id}/lines`, { label: label.trim(), amount: -Math.abs(Number(amount)) }),
    onSuccess: () => { toast.success("The cost was taken off this payout."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Take off a cost" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Something RentEasy paid for this owner, such as a repair. It shows on the owner’s statement.</p>
        {error && <Alert>{error}</Alert>}
        <Field label="What was it for?">{(id) => <input id={id} className="input" autoFocus required maxLength={160} value={label} onChange={(event) => setLabel(event.target.value)} />}</Field>
        <Field label="Amount (PHP)">{(id) => <input id={id} className="input" type="number" min={1} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>Take it off</button></div>
      </form>
    </Modal>
  );
}

export default function Payouts() {
  usePageTitle("Owner payouts");
  const toast = useToast();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState<Payout | null>(null);
  const [costing, setCosting] = useState<Payout | null>(null);
  const [discarding, setDiscarding] = useState<Payout | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [makeMonth, setMakeMonth] = useState(false);
  const list = useQuery({ queryKey: ["finance", "payouts"], queryFn: () => api.get<PayoutList>("/finance/payouts") });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["finance"] });

  const generate = useMutation({
    mutationFn: () => api.post<{ created: number; refreshed: number; owners: number }>("/finance/payouts/generate", { period: list.data?.suggestedPeriod }),
    onSuccess: (result) => { toast.success(result.owners === 0 ? "No owner has matched rent waiting to be paid out." : `${result.created} new and ${result.refreshed} refreshed payout${result.created + result.refreshed === 1 ? "" : "s"} for ${monthLabel(list.data?.suggestedPeriod ?? "")}.`); setMakeMonth(false); refresh(); },
    onError: (caught) => { toast.error(errorMessage(caught)); setMakeMonth(false); },
  });
  const removeCost = useMutation({
    mutationFn: ({ payoutId, lineId }: { payoutId: string; lineId: string }) => api.delete(`/finance/payouts/${payoutId}/lines/${lineId}`),
    onSuccess: refresh,
    onError: (caught) => toast.error(errorMessage(caught)),
  });
  const discard = useMutation({
    mutationFn: (id: string) => api.delete(`/finance/payouts/${id}`),
    onSuccess: () => { toast.success("The draft was removed. Its rent will be picked up again next time."); setDiscarding(null); refresh(); },
    onError: (caught) => { toast.error(errorMessage(caught)); setDiscarding(null); },
  });

  if (list.isLoading) return <Spinner />;
  const data = list.data;
  if (!data) return <div className="container page"><Empty title="Payouts could not be loaded">Try again in a moment.</Empty></div>;
  const drafts = data.items.filter((item) => item.status === "Draft");
  const paid = data.items.filter((item) => item.status === "Paid");

  const card = (payout: Payout) => (
    <div key={payout.id} className="panel stack">
      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <h3 style={{ fontSize: 20 }}>{payout.owner?.fullName}</h3>
          <span className="muted small">{payout.code} · {monthLabel(payout.period)}{payout.status === "Paid" ? ` · paid ${formatDate(payout.paidAt)} by ${payout.paidBy ?? "-"} (${payout.method ? PAYMENT_METHOD_LABEL[payout.method] : ""}, ${payout.reference})` : ""}</span>
        </div>
        <div style={{ textAlign: "right" }}><b style={{ fontSize: 24 }}>{peso(payout.net)}</b><br /><span className="muted small">to pay the owner</span></div>
      </div>
      <button type="button" className="link small" style={{ textAlign: "left" }} onClick={() => setOpen(open === payout.id ? null : payout.id)}>{open === payout.id ? "Hide the lines" : `Show the ${payout.lines.length} lines`}</button>
      {open === payout.id && (
        <table className="fin__lines">
          <tbody>
            {payout.lines.map((line) => (
              <tr key={line.id}>
                <td>{line.label}</td>
                <td className={`right${line.amount < 0 ? " fin__neg" : ""}`}>{money(line.amount)}</td>
                <td className="right">{payout.status === "Draft" && line.kind === "adjustment" && <button type="button" className="link link--danger small" onClick={() => removeCost.mutate({ payoutId: payout.id, lineId: line.id })}>Remove</button>}</td>
              </tr>
            ))}
            <tr className="fin__total"><td>Rent {peso(payout.rent)}, fee {money(payout.fee)}, costs {money(payout.adjustments)}</td><td className="right">{peso(payout.net)}</td><td></td></tr>
          </tbody>
        </table>
      )}
      {payout.status === "Draft" && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn" disabled={payout.net <= 0} onClick={() => setPaying(payout)}>Pay the owner</button>
          <button type="button" className="btn btn--ghost" onClick={() => setCosting(payout)}>Take off a cost</button>
          <button type="button" className="btn btn--ghost" onClick={() => setDiscarding(payout)}>Remove the draft</button>
          {payout.net <= 0 && <span className="muted small">Nothing to pay yet.</span>}
        </div>
      )}
    </div>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Owner payouts" subtitle={`Rent RentEasy collected, less its fee. Owners are paid on the ${data.payoutDay}th for the month before.`} actions={<button type="button" className="btn" onClick={() => setMakeMonth(true)}>Prepare {monthLabel(data.suggestedPeriod)}</button>} />
      <WithAside aside={<AsideCard eyebrow="Helper" title="How a payout is made"><AsideSteps steps={[
        { title: "1. Only matched rent", text: "A tenant payment counts for the owner only after you matched it to the statement." },
        { title: "2. Add up and take the fee", text: "RentEasy’s fee comes off each rented home. Repairs RentEasy paid can be taken off as a visible cost." },
        { title: "3. Pay and record", text: "Send the money, then record the method and reference. The owner is told and gets a statement." },
      ]} /></AsideCard>}>
        <div className="stack stack--lg">
          {!data.feeSet && <Alert kind="warn">RentEasy’s fee is not set yet, so owners cannot be paid. <Link className="link" to="/finance/settings">Choose the fee in Settings</Link>.</Alert>}
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Ready to check and pay</h2>
            {drafts.length === 0 ? <Empty title="No payout is waiting">When rent is matched to the statement, press “Prepare” above to make this month’s payouts.</Empty> : drafts.map(card)}
          </section>
          {paid.length > 0 && <section className="stack"><h2 style={{ fontSize: 24 }}>Paid</h2>{paid.map(card)}</section>}
        </div>
      </WithAside>
      {paying && <PayModal payout={paying} onClose={() => setPaying(null)} done={refresh} />}
      {costing && <CostModal payout={costing} onClose={() => setCosting(null)} done={refresh} />}
      {discarding && <ConfirmModal title="Remove this draft?" message={<p>The payout for {discarding.owner?.fullName} is removed. Nothing is lost: the rent is picked up again the next time you prepare payouts.</p>} confirmLabel="Remove the draft" danger busy={discard.isPending} onConfirm={() => discard.mutate(discarding.id)} onClose={() => setDiscarding(null)} />}
      {makeMonth && <ConfirmModal title={`Prepare ${monthLabel(data.suggestedPeriod)}?`} message={<p>This adds up the matched rent for every owner up to the end of that month. Drafts already made are refreshed, and costs you added stay.</p>} confirmLabel="Prepare" busy={generate.isPending} onConfirm={() => generate.mutate()} onClose={() => setMakeMonth(false)} />}
    </div>
  );
}
