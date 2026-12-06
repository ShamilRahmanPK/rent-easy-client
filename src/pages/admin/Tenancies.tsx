import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useToast } from "../../components/Toast";
import { AsideCard, AsideLinks, AsideRows, AsideTodo, WithAside, useCount } from "../../components/SidePanel";
import { ConfirmModal, Empty, Field, Modal, PageHeader, Pagination, Spinner, StatusTag, Tabs } from "../../components/ui";
import { formatDate, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { useDebounced, usePageTitle } from "../../lib/hooks";
import type { Page, Property, Tenancy, User } from "../../lib/types";
import { peso, type DepositReturn } from "../../lib/financeTypes";
import AddTenantModal from "./AddTenantModal";
import LeaseButton from "../../components/LeaseButton";

function LinkTenantModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const currency = useCurrency();
  const [personSearch, setPersonSearch] = useState("");
  const [propertySearch, setPropertySearch] = useState("");
  const [person, setPerson] = useState<User | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const people = useDebounced(personSearch);
  const properties = useDebounced(propertySearch);

  const peopleList = useQuery({ queryKey: ["people", "pick", people], queryFn: () => api.get<Page<User>>("/users", { q: people, status: "Active", pageSize: 6 }), enabled: people.length >= 2 && !person });
  const propertyList = useQuery({ queryKey: ["properties", "pick", properties], queryFn: () => api.get<Page<Property>>("/properties", { q: properties, approval: "Approved", pageSize: 6 }), enabled: properties.length >= 2 && !propertyId });
  const detail = useQuery({ queryKey: ["property", propertyId], queryFn: () => api.get<Property>(`/properties/${propertyId}`), enabled: !!propertyId });
  const vacant = detail.data?.units?.filter((unit) => unit.status === "Vacant") ?? [];

  const link = useMutation({
    mutationFn: () => api.post("/tenancies", { unitId, tenantId: person!.id, startDate }),
    onSuccess: () => {
      toast.success("Tenant linked to the unit");
      onDone();
    },
    onError: toast.error,
  });

  return (
    <Modal title="Link a tenant to a unit" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); link.mutate(); }}>
        <div className="stack stack--sm">
          <span className="label">Person</span>
          {person ? (
            <div className="row row--between panel" style={{ padding: 12 }}><span>{person.fullName} · {person.userId} · {person.email}</span><button type="button" className="link small" onClick={() => setPerson(null)}>Change</button></div>
          ) : (
            <>
              <input className="input" aria-label="Search people" placeholder="Search by name, email or ID number…" value={personSearch} onChange={(event) => setPersonSearch(event.target.value)} />
              {peopleList.data?.items.map((item) => (
                <button key={item.id} type="button" className="menu__item" style={{ border: "1px solid var(--line)" }} onClick={() => setPerson(item)}><b>{item.fullName}</b><span className="muted small">{item.userId} · {item.email}</span></button>
              ))}
              {peopleList.data?.items.length === 0 && <p className="muted small">No one found.</p>}
            </>
          )}
        </div>
        <div className="stack stack--sm">
          <span className="label">Property</span>
          {propertyId && detail.data ? (
            <div className="row row--between panel" style={{ padding: 12 }}><span>{detail.data.name} · {detail.data.code}</span><button type="button" className="link small" onClick={() => { setPropertyId(""); setUnitId(""); }}>Change</button></div>
          ) : (
            <>
              <input className="input" aria-label="Search properties" placeholder="Search approved properties…" value={propertySearch} onChange={(event) => setPropertySearch(event.target.value)} />
              {propertyList.data?.items.map((item) => (
                <button key={item.id} type="button" className="menu__item" style={{ border: "1px solid var(--line)" }} onClick={() => setPropertyId(item.id)}><b>{item.name}</b><span className="muted small">{item.address.city} · {item.totalUnits} units</span></button>
              ))}
            </>
          )}
        </div>
        {propertyId && (
          <Field label="Vacant unit">
            {(id) => (
              <select id={id} className="select" required value={unitId} onChange={(event) => setUnitId(event.target.value)}>
                <option value="">{detail.isLoading ? "Loading…" : vacant.length ? "Select a unit…" : "No vacant units"}</option>
                {vacant.map((unit) => <option key={unit.id} value={unit.id}>{unit.unitNumber} · {formatMoney(unit.monthlyRent, currency)}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field label="Starts on">{(id) => <input id={id} className="input" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} />}</Field>
        <p className="muted small">The person needs a verified email and an ID on file. They become a tenant, and they and the owner are notified.</p>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={!person || !unitId || link.isPending}>{link.isPending ? "Linking…" : "Link tenant"}</button>
        </div>
      </form>
    </Modal>
  );
}

// Renewing: a new end date, or none.
function RenewModal({ tenancy, onClose, onDone }: { tenancy: Tenancy; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [openEnded, setOpenEnded] = useState(false);
  const [endDate, setEndDate] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/tenancies/${tenancy.id}/extend`, { endDate: openEnded ? null : endDate }),
    onSuccess: () => { toast.success("Renewed. The tenant and the owner were told."); onDone(); },
    onError: toast.error,
  });
  return (
    <Modal title="Renew the stay" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <p className="muted">{tenancy.tenant?.fullName} stays at unit {tenancy.unit.unitNumber}. Any notice or renewal request is cleared, and the lease end date follows.</p>
        <label className="check"><input type="checkbox" checked={openEnded} onChange={(event) => setOpenEnded(event.target.checked)} /> No end date (month to month)</label>
        {!openEnded && <Field label="Stays until">{(id) => <input id={id} className="input" type="date" required min={new Date().toISOString().slice(0, 10)} value={endDate} onChange={(event) => setEndDate(event.target.value)} />}</Field>}
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>Renew</button></div>
      </form>
    </Modal>
  );
}

// After move-out: what is kept from the deposit, and what goes back.
function SettleModal({ tenancy, onClose, onDone }: { tenancy: Tenancy; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const held = useQuery({ queryKey: ["tenancy", "deposit", tenancy.id], queryFn: () => api.get<{ held: number }>(`/tenancies/${tenancy.id}/deposit`) });
  const [rows, setRows] = useState<{ label: string; amount: string }[]>(tenancy.depositReturn?.items.map((item) => ({ label: item.label, amount: String(item.amount) })) ?? []);
  const [note, setNote] = useState(tenancy.depositReturn?.note ?? "");
  const [error, setError] = useState("");
  const kept = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const total = held.data?.held ?? 0;
  const save = useMutation({
    mutationFn: () => api.post(`/tenancies/${tenancy.id}/deposit-return`, { items: rows.filter((row) => row.label.trim() || row.amount).map((row) => ({ label: row.label.trim(), amount: Number(row.amount) })), note: note.trim() || undefined }),
    onSuccess: () => { toast.success("Settled. The tenant and the accountant were told."); onDone(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Settle the deposit" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        {held.isLoading ? <Spinner /> : total <= 0 ? <p className="muted">No deposit was paid and matched for this tenancy, so there is nothing to return.</p> : (
          <>
            <p>RentEasy holds <b>{peso(total)}</b>. Add anything that is kept (damage, unpaid bills). The rest goes back to {tenancy.tenant?.fullName} within 14 days of moving out.</p>
            {error && <p className="field__error">{error}</p>}
            {rows.map((row, index) => (
              <div key={index} className="grid-2" style={{ gridTemplateColumns: "1fr 140px auto", alignItems: "end" }}>
                <Field label={index === 0 ? "Kept for" : ""}>{(id) => <input id={id} className="input" maxLength={160} placeholder="Broken mirror" value={row.label} onChange={(event) => setRows(rows.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))} />}</Field>
                <Field label={index === 0 ? "Amount (PHP)" : ""}>{(id) => <input id={id} className="input" type="number" min={1} step="0.01" value={row.amount} onChange={(event) => setRows(rows.map((item, i) => (i === index ? { ...item, amount: event.target.value } : item)))} />}</Field>
                <button type="button" className="link link--danger small" onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button>
              </div>
            ))}
            <div><button type="button" className="link small" onClick={() => setRows([...rows, { label: "", amount: "" }])}>+ Add a deduction</button></div>
            <Field label="Note for the tenant (optional)">{(id) => <input id={id} className="input" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <p className="panel" style={{ padding: 12 }}>Held {peso(total)} · kept {peso(kept)} · <b>returned {peso(Math.max(0, total - kept))}</b></p>
          </>
        )}
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending || total <= 0 || kept > total}>{tenancy.depositReturn ? "Save the changes" : "Settle the deposit"}</button></div>
      </form>
    </Modal>
  );
}

const depositTag = (item: DepositReturn) => (item.status === "Paid" ? { label: "Deposit returned", tone: "tag--ok" } : item.overdue ? { label: "Deposit overdue", tone: "tag--bad" } : { label: "Deposit to be paid", tone: "tag--pending" });

export default function Tenancies() {
  usePageTitle("Tenancies");
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("Active");
  const [page, setPage] = useState(1);
  const [linking, setLinking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState<Tenancy | null>(null);
  const [renewing, setRenewing] = useState<Tenancy | null>(null);
  const [settling, setSettling] = useState<Tenancy | null>(null);

  const list = useQuery({
    queryKey: ["tenancies", "admin", status, page],
    queryFn: () => api.get<Page<Tenancy>>("/tenancies", { status: status === "all" ? undefined : status, page, pageSize: 15 }),
    placeholderData: (previous) => previous,
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tenancies"] });
    queryClient.invalidateQueries({ queryKey: ["admin"] });
    queryClient.invalidateQueries({ queryKey: ["property"] });
  };
  const end = useMutation({
    mutationFn: (tenancy: Tenancy) => api.post(`/tenancies/${tenancy.id}/end`, tenancy.noticeGivenAt && tenancy.endDate ? { endDate: tenancy.endDate } : {}),
    onSuccess: () => {
      toast.success("Tenancy ended. The unit is vacant again.");
      setEnding(null);
      refresh();
    },
    onError: (error) => {
      setEnding(null);
      toast.error(error);
    },
  });

  const active = useCount("tenancies", "/tenancies", { status: "Active" });
  const ended = useCount("tenancies", "/tenancies", { status: "Ended" });
  const pickStatus = (id: string) => { setStatus(id); setPage(1); };

  const aside = (
    <>
      <AsideCard eyebrow="At a glance" title="Tenancies">
        <AsideRows rows={[
          { label: "Active", value: active, tone: "ok", active: status === "Active", onClick: () => pickStatus("Active") },
          { label: "Ended", value: ended, active: status === "Ended", onClick: () => pickStatus("Ended") },
          { label: "All", value: active !== undefined && ended !== undefined ? active + ended : undefined, active: status === "all", onClick: () => pickStatus("all") },
        ]} />
      </AsideCard>
      <AsideCard title="What to check">
        <AsideTodo check items={[
          { text: "The start date matches the signed lease" },
          { text: "The tenant has an ID on file", hint: "It is needed before they can be linked to a home." },
          { text: "Ending a tenancy frees the home", hint: "It becomes vacant and visible to renters again. This cannot be undone." },
          { text: "Settle the deposit after the tenant moves out", hint: "List what is kept and why. The rest goes back within 14 days, sent by the accountant." },
        ]} />
        <AsideLinks links={[{ to: "/admin/rent-requests", label: "Rent requests" }, { to: "/admin/people", label: "People" }, { to: "/admin/audit", label: "Audit log" }]} />
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Admin" title="Tenancies" subtitle="Who rents which unit." actions={<span className="row"><button type="button" className="btn btn--ghost" onClick={() => setAdding(true)}>Add a new tenant</button><button type="button" className="btn" onClick={() => setLinking(true)}>Link a tenant</button></span>} />
      <WithAside aside={aside}>
      <div className="stack">
        <Tabs tabs={[{ id: "Active", label: "Active" }, { id: "Ended", label: "Ended" }, { id: "all", label: "All" }]} value={status} onChange={(id) => { setStatus(id); setPage(1); }} />
        {list.isLoading && <Spinner />}
        {list.data && list.data.items.length === 0 && <Empty title="No tenancies here" />}
        {list.data && list.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Tenant</th><th>Unit</th><th>Started</th><th>Ended</th><th>Status</th><th>Lease</th><th></th></tr></thead>
              <tbody>
                {list.data.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.tenant && <Link className="title" style={{ textDecoration: "none" }} to={`/admin/people/${item.tenant.id}`}>{item.tenant.fullName}</Link>}<br /><span className="muted small">{item.tenant?.email}</span></td>
                    <td>{item.property.name}<br /><span className="muted small">Unit {item.unit.unitNumber} · {item.unit.code}</span></td>
                    <td className="nowrap">{formatDate(item.startDate)}</td>
                    <td className="nowrap">{formatDate(item.endDate)}</td>
                    <td>
                      <StatusTag value={item.status} />
                      {item.status === "Active" && item.noticeGivenAt && <div><span className="tag tag--pending">Leaving {formatDate(item.endDate)}</span></div>}
                      {item.status === "Active" && item.renewalAskedAt && <div><span className="tag tag--brand">Wants to stay</span></div>}
                      {item.depositReturn && <div><span className={`tag ${depositTag(item.depositReturn).tone}`}>{depositTag(item.depositReturn).label}</span></div>}
                    </td>
                    <td className="nowrap"><LeaseButton tenancyId={item.id} compact /></td>
                    <td className="right">
                      {item.status === "Active" && <span className="row" style={{ gap: 12, justifyContent: "flex-end" }}><button type="button" className="link small" onClick={() => setRenewing(item)}>Renew</button><button type="button" className="link link--danger small" onClick={() => setEnding(item)}>End tenancy</button></span>}
                      {item.status === "Ended" && item.depositReturn?.status !== "Paid" && <button type="button" className="link small" onClick={() => setSettling(item)}>{item.depositReturn ? "Change the deposit" : "Settle the deposit"}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
      </div>
      </WithAside>
      {adding && <AddTenantModal onClose={() => setAdding(false)} />}
      {linking && <LinkTenantModal onClose={() => setLinking(false)} onDone={() => { setLinking(false); refresh(); }} />}
      {renewing && <RenewModal tenancy={renewing} onClose={() => setRenewing(null)} onDone={() => { setRenewing(null); refresh(); }} />}
      {settling && <SettleModal tenancy={settling} onClose={() => setSettling(null)} onDone={() => { setSettling(null); refresh(); }} />}
      {ending && <ConfirmModal title="End this tenancy?" danger confirmLabel="End tenancy" busy={end.isPending} message={<p>{ending.tenant?.fullName} will no longer be the tenant of unit {ending.unit.unitNumber}{ending.noticeGivenAt ? `, from their move-out date of ${formatDate(ending.endDate)}` : ""}. The unit becomes vacant and the tenant role is removed if it is their only tenancy.</p>} onConfirm={() => end.mutate(ending)} onClose={() => setEnding(null)} />}
    </div>
  );
}
