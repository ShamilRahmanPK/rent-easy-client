import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideRows, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, Empty, Field, Modal, PageHeader, Pagination, Spinner } from "../../components/ui";
import { formatDate } from "../../lib/format";
import { currentMonth, invoiceTag, ITEM_LABEL, monthLabel, peso, type BillableTenancy, type FinanceSummary, type Invoice, type ItemKind } from "../../lib/financeTypes";
import { useDebounced, usePageTitle } from "../../lib/hooks";
import type { Page } from "../../lib/types";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

type Filter = "open" | "overdue" | "paid" | "void" | "all";
const CHIPS: { id: Filter; label: string }[] = [
  { id: "open", label: "Not paid yet" },
  { id: "overdue", label: "Overdue" },
  { id: "paid", label: "Paid" },
  { id: "void", label: "Cancelled" },
  { id: "all", label: "All" },
];

// A one-off bill for something outside the monthly rent: a repair, a key, a utility, a discount.
function NewBillModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [tenancy, setTenancy] = useState<BillableTenancy | null>(null);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const [kind, setKind] = useState<ItemKind>("service");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const found = useQuery({ queryKey: ["finance", "tenancies", q], queryFn: () => api.get<BillableTenancy[]>("/finance/tenancies", { q }), enabled: !tenancy });
  const create = useMutation({
    mutationFn: () => api.post<Invoice>("/finance/invoices", { tenancyId: tenancy!.id, title: title.trim() || label.trim(), dueDate, note: note.trim() || undefined, items: [{ kind, label: label.trim(), amount: Number(amount) }] }),
    onSuccess: () => { toast.success("The bill was made and the tenant was told."); queryClient.invalidateQueries({ queryKey: ["finance"] }); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });

  return (
    <Modal title="Bill a tenant for something" onClose={onClose} wide>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); if (!tenancy) return setError("Choose the tenant first."); create.mutate(); }}>
        <p className="muted">For a repair, a key, a utility or any charge outside the monthly rent. Monthly rent bills are made for you.</p>
        {error && <Alert>{error}</Alert>}
        {!tenancy ? (
          <Field label="Find the tenant or the home">
            {(id) => (
              <>
                <input id={id} className="input" autoFocus placeholder="Type a name, a property or a unit number" value={search} onChange={(event) => setSearch(event.target.value)} />
                <div className="stack stack--sm" style={{ marginTop: 8 }}>
                  {found.data?.map((row) => <button key={row.id} type="button" className="caselist__chip" style={{ textAlign: "left", borderRadius: 8 }} onClick={() => setTenancy(row)}><b>{row.tenant}</b> · {row.home} <small>{peso(row.monthlyRent)} a month</small></button>)}
                  {found.data?.length === 0 && <p className="muted small">No tenant with a home matches that.</p>}
                </div>
              </>
            )}
          </Field>
        ) : (
          <p><b>{tenancy.tenant}</b> · {tenancy.home} <button type="button" className="link small" onClick={() => setTenancy(null)}>Change</button></p>
        )}
        <div className="grid-2">
          <Field label="What it is">{(id) => <select id={id} className="select" value={kind} onChange={(event) => setKind(event.target.value as ItemKind)}>{(["service", "utility", "deposit", "adjustment"] as ItemKind[]).map((key) => <option key={key} value={key}>{ITEM_LABEL[key]}</option>)}</select>}</Field>
          <Field label="Amount" hint={kind === "adjustment" ? "Use a minus sign for a discount, but a bill must add up to more than zero." : undefined}>{(id) => <input id={id} className="input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
        </div>
        <Field label="Describe the charge" hint="The tenant sees this line.">{(id) => <input id={id} className="input" maxLength={160} value={label} onChange={(event) => setLabel(event.target.value)} />}</Field>
        <div className="grid-2">
          <Field label="Title of the bill" hint="Optional. Defaults to the line.">{(id) => <input id={id} className="input" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} />}</Field>
          <Field label="Due on">{(id) => <input id={id} className="input" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />}</Field>
        </div>
        <Field label="Note for the record" hint="Optional.">{(id) => <input id={id} className="input" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={create.isPending}>{create.isPending ? "Saving…" : "Make the bill"}</button></div>
      </form>
    </Modal>
  );
}

function MonthModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(currentMonth());
  const [error, setError] = useState("");
  const run = useMutation({
    mutationFn: () => api.post<{ created: number; existing: number }>("/finance/invoices/generate", { period }),
    onSuccess: (result) => { toast.success(result.created > 0 ? `${result.created} bill${result.created === 1 ? "" : "s"} made for ${monthLabel(period)}.` : `Every tenant already has a bill for ${monthLabel(period)}.`); queryClient.invalidateQueries({ queryKey: ["finance"] }); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Make the monthly bills" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); run.mutate(); }}>
        <p className="muted">Bills are made on their own a few days before each month. Use this to make them now, or to catch up on a month. A tenant never gets two bills for the same month. The first and last month are charged by the days lived in the home.</p>
        {error && <Alert>{error}</Alert>}
        <Field label="Month">{(id) => <input id={id} className="input" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={run.isPending || !period}>{run.isPending ? "Working…" : "Make the bills"}</button></div>
      </form>
    </Modal>
  );
}

export default function Invoices() {
  usePageTitle("Bills");
  const [params, setParams] = useSearchParams();
  const filter = (CHIPS.some((chip) => chip.id === params.get("status")) ? params.get("status") : "open") as Filter;
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [period, setPeriod] = useState("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<null | "new" | "month">(null);

  const summary = useQuery({ queryKey: ["finance", "summary"], queryFn: () => api.get<FinanceSummary>("/finance/summary"), refetchInterval: 60_000 });
  const query = { status: filter, q: q || undefined, period: period || undefined, page, pageSize: 15 };
  const list = useQuery({ queryKey: ["finance", "invoices", query], queryFn: () => api.get<Page<Invoice>>("/finance/invoices", query), placeholderData: (previous) => previous });
  const pick = (id: Filter) => { setParams({ status: id }); setPage(1); };

  const aside = (
    <>
      <AsideCard eyebrow="Helper" title="Reading a bill">
        <AsideRows rows={[
          { label: "Waiting for payment", value: "due date not reached" },
          { label: "Part paid", value: "some money came in" },
          { label: "Overdue", value: "due date has passed", tone: "bad" },
          { label: "Paid", value: "nothing more is due", tone: "ok" },
        ]} />
        <p className="aside__text">A change to a bill is always a visible line, such as a discount or a late fee. Nothing is edited in silence, and a bill with payments cannot be cancelled.</p>
      </AsideCard>
      <AsideCard title="Next to look at">
        <AsideRows rows={[
          { label: <Link className="link" to="/finance/invoices?status=overdue">Overdue bills</Link>, value: summary.data?.overdue ?? 0, tone: summary.data?.overdue ? "bad" : undefined },
          { label: <Link className="link" to="/finance/reconcile">Payments to match</Link>, value: summary.data?.toReconcile ?? 0, tone: summary.data?.toReconcile ? "warn" : undefined },
        ]} />
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Bills" subtitle="Monthly rent bills and one-off charges for every tenant."
        actions={<><button type="button" className="btn btn--ghost" onClick={() => setModal("month")}>Make the monthly bills</button><button type="button" className="btn" onClick={() => setModal("new")}>Bill for something</button></>} />
      <WithAside aside={aside}>
        <div className="stack">
          <div className="fin__chips" role="group" aria-label="Show">
            {CHIPS.map((chip) => <button key={chip.id} type="button" className="caselist__chip" aria-pressed={filter === chip.id} onClick={() => pick(chip.id)}>{chip.label}</button>)}
          </div>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <input className="input" style={{ maxWidth: 320 }} placeholder="Search a tenant, a home or a bill number" aria-label="Search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            <input className="input" style={{ maxWidth: 170 }} type="month" aria-label="Month" value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1); }} />
            {period && <button type="button" className="link small" onClick={() => setPeriod("")}>All months</button>}
          </div>
          {list.isLoading && <Spinner />}
          {list.data && list.data.items.length === 0 && <Empty title="No bills here">{filter === "open" ? "Nothing is waiting for payment. Make this month’s bills to start." : "Nothing matches. Try another filter."}</Empty>}
          {list.data && list.data.items.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Bill</th><th>Tenant and home</th><th>Due</th><th>Total</th><th>Paid</th><th>Owed</th><th>State</th><th></th></tr></thead>
                <tbody>
                  {list.data.items.map((invoice) => {
                    const tag = invoiceTag(invoice);
                    return (
                      <tr key={invoice.id}>
                        <td><Link className="title" style={{ textDecoration: "none" }} to={`/finance/invoices/${invoice.id}`}>{invoice.code}</Link><br /><span className="muted small">{invoice.period ? monthLabel(invoice.period) : "One-off"}</span></td>
                        <td>{invoice.tenant.name}<br /><span className="muted small">{invoice.home.propertyName}, {invoice.home.unitNumber}</span></td>
                        <td className="nowrap">{formatDate(invoice.dueDate)}</td>
                        <td className="nowrap">{peso(invoice.total)}</td>
                        <td className="nowrap">{peso(invoice.paid)}</td>
                        <td className="nowrap"><b>{peso(invoice.balance)}</b></td>
                        <td><span className={`tag${tag.tone ? ` tag--${tag.tone}` : ""}`}>{tag.label}</span></td>
                        <td className="right"><Link className="link small" to={`/finance/invoices/${invoice.id}`}>Open</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
        </div>
      </WithAside>
      {modal === "new" && <NewBillModal onClose={() => setModal(null)} />}
      {modal === "month" && <MonthModal onClose={() => setModal(null)} />}
    </div>
  );
}
