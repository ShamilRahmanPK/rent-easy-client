import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideText, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, Field, PageHeader, Spinner } from "../../components/ui";
import type { FinanceSettings as Settings } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";

export default function FinanceSettings() {
  usePageTitle("Finance settings");
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["finance", "settings"], queryFn: () => api.get<Settings>("/finance/settings") });
  const [form, setForm] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (query.data) setForm(query.data); }, [query.data]);

  const save = useMutation({
    mutationFn: () => api.put<Settings>("/finance/settings", form),
    onSuccess: () => { toast.success("Saved. New bills follow these rules."); queryClient.invalidateQueries({ queryKey: ["finance"] }); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  if (!form) return <Spinner />;
  const number = (key: keyof Settings) => (event: { target: { value: string } }) => setForm({ ...form, [key]: Number(event.target.value) });

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Finance settings" subtitle="The rules for late fees, billing, refunds and paying owners." />
      <WithAside aside={<AsideCard eyebrow="Helper" title="Good to know"><AsideText>Changes apply to bills made or charged from now on. Bills already made keep their amounts, so a tenant never sees a bill change by itself.</AsideText><AsideText>The due day of each bill comes from the tenant’s lease, and is the 1st if there is no lease yet.</AsideText></AsideCard>}>
        <form className="panel stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
          {error && <Alert>{error}</Alert>}
          <h3>Late fees</h3>
          <div className="grid-2">
            <Field label="Late fee (percent of the rent)" hint="Charged once on a bill that is still unpaid after the grace days. 0 turns it off.">{(id) => <input id={id} className="input" type="number" min={0} max={50} step="0.5" value={form.lateFeePercent} onChange={number("lateFeePercent")} />}</Field>
            <Field label="Grace days" hint="Days after the due date before a late fee can be added.">{(id) => <input id={id} className="input" type="number" min={0} max={60} value={form.graceDays} onChange={number("graceDays")} />}</Field>
          </div>
          <h3>Monthly bills</h3>
          <div className="grid-2">
            <Field label="Make bills this many days ahead" hint="Bills for the next month are made this long before it starts.">{(id) => <input id={id} className="input" type="number" min={0} max={28} value={form.invoiceLeadDays} onChange={number("invoiceLeadDays")} />}</Field>
          </div>
          <label className="check"><input type="checkbox" checked={form.prorate} onChange={(event) => setForm({ ...form, prorate: event.target.checked })} /> Charge the first and last month by the days lived in the home</label>
          <label className="check"><input type="checkbox" checked={form.includeDues} onChange={(event) => setForm({ ...form, includeDues: event.target.checked })} /> Add the property’s association dues to the monthly bill</label>
          <h3>Refunds</h3>
          <Field label="Refunds of this amount or more need a super admin (PHP)" hint="0 means the accountant can approve any refund.">{(id) => <input id={id} className="input" type="number" min={0} step="100" value={form.refundSuperAdminLimit} onChange={number("refundSuperAdminLimit")} />}</Field>
          <h3>Paying owners</h3>
          <p className="muted small">RentEasy collects the rent and pays the owner once a month, for rent matched to the statement up to the end of the month before. Choose RentEasy’s fee here. Nothing is paid out until a fee is set.</p>
          <div className="grid-2">
            <Field label="How RentEasy’s fee is worked out">{(id) => <select id={id} className="input" value={form.mgmtFeeMode} onChange={(event) => setForm({ ...form, mgmtFeeMode: event.target.value as Settings["mgmtFeeMode"] })}><option value="percent">A percent of the rent collected</option><option value="fixed">A fixed amount for each rented home, each month</option></select>}</Field>
            <Field label={form.mgmtFeeMode === "percent" ? "Fee (percent)" : "Fee (PHP for each home)"} hint={form.mgmtFeeValue > 0 ? undefined : "Not set yet. Owners cannot be paid until you enter it."}>{(id) => <input id={id} className="input" type="number" min={0} max={form.mgmtFeeMode === "percent" ? 50 : 999999} step={form.mgmtFeeMode === "percent" ? "0.5" : "50"} value={form.mgmtFeeValue} onChange={number("mgmtFeeValue")} />}</Field>
            <Field label="Payout day of the month" hint="Drafts are made for you from this day, for the month before.">{(id) => <input id={id} className="input" type="number" min={1} max={28} value={form.payoutDay} onChange={number("payoutDay")} />}</Field>
            <Field label="Payouts of this amount or more need a super admin (PHP)" hint="0 means the accountant can pay any amount.">{(id) => <input id={id} className="input" type="number" min={0} step="1000" value={form.payoutSuperAdminLimit} onChange={number("payoutSuperAdminLimit")} />}</Field>
          </div>
          <h3>Repairs</h3>
          <Field label="Repairs up to this price go ahead without asking the owner (PHP)" hint="Above it, the owner must agree first. The owner pays unless the team marks it as tenant damage.">{(id) => <input id={id} className="input" type="number" min={0} step="100" value={form.repairAutoLimit} onChange={number("repairAutoLimit")} />}</Field>
          <h3>Moving out</h3>
          <Field label="Notice a tenant must give (days)" hint="The deposit is returned within 14 days after they move out.">{(id) => <input id={id} className="input" type="number" min={0} max={180} value={form.noticeDays} onChange={number("noticeDays")} />}</Field>
          <h3>How tenants pay</h3>
          <Field label="Shown to tenants on every bill" hint="Where to send the money: account name and number, GCash or Maya, and what to write in the message.">{(id) => <textarea id={id} className="textarea" rows={3} maxLength={600} value={form.payInstructions} onChange={(event) => setForm({ ...form, payInstructions: event.target.value })} />}</Field>
          <div className="row row--end"><button className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save the settings"}</button></div>
        </form>
      </WithAside>
    </div>
  );
}
