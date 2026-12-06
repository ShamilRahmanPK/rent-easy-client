import { Link } from "react-router-dom";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useToast } from "../components/Toast";
import { useAuth } from "../auth/AuthContext";
import LeaseButton from "../components/LeaseButton";
import ReportProblemButton from "../components/ReportProblemButton";
import { Alert, Empty, Field, Modal, PageHeader, Spinner, StatusTag } from "../components/ui";
import { formatDate } from "../lib/format";
import { invoiceTag, monthLabel, peso, type MyBills } from "../lib/financeTypes";
import { usePageTitle } from "../lib/hooks";
import type { Page, Tenancy } from "../lib/types";
import "../styles/finance.css";
import "../styles/renter-case.css";

// Giving notice: the date they move out. It must be far enough ahead.
function NoticeModal({ tenancy, onClose, onDone }: { tenancy: Tenancy; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.post(`/tenancies/${tenancy.id}/notice`, { moveOutDate: date, reason: reason.trim() || undefined }),
    onSuccess: () => { toast.success("We received your notice."); onDone(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  return (
    <Modal title="Give notice to move out" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
        <p className="muted">Tell us the day you will move out of {tenancy.property.name}, unit {tenancy.unit.unitNumber}. Your last month is charged only for the days you live there. After you move out, we check the home and return your deposit within 14 days, less anything agreed.</p>
        {error && <Alert>{error}</Alert>}
        <Field label="Move-out date">{(id) => <input id={id} className="input" type="date" required min={new Date().toISOString().slice(0, 10)} value={date} onChange={(event) => setDate(event.target.value)} />}</Field>
        <Field label="Why are you leaving? (optional)" hint="Only the RentEasy team sees this.">{(id) => <input id={id} className="input" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Back</button><button className="btn btn--danger" disabled={save.isPending || !date}>{save.isPending ? "Sending…" : "Give notice"}</button></div>
      </form>
    </Modal>
  );
}

// The home a tenant lives in: what is owed, the lease, and a way to report a problem. All in one place.
export default function MyHome() {
  usePageTitle("My home");
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [noticing, setNoticing] = useState<Tenancy | null>(null);
  const tenancies = useQuery({ queryKey: ["tenancies", "mine"], queryFn: () => api.get<Page<Tenancy>>("/tenancies", { pageSize: 50 }) });
  const bills = useQuery({ queryKey: ["bills", "mine"], queryFn: () => api.get<MyBills>("/bills") });

  // The server also lists tenancies of the properties a person owns; keep only the ones where they are the tenant.
  const mine = tenancies.data?.items.filter((item) => !item.tenant || item.tenant.id === user?.id) ?? [];
  const current = mine.filter((item) => item.status === "Active");
  const past = mine.filter((item) => item.status !== "Active");
  const items = bills.data?.items ?? [];
  const refreshAll = () => { queryClient.invalidateQueries({ queryKey: ["tenancies"] }); queryClient.invalidateQueries({ queryKey: ["bills"] }); };
  const takeBack = useMutation({ mutationFn: (id: string) => api.delete(`/tenancies/${id}/notice`), onSuccess: () => { toast.success("Your notice was taken back. You are staying."); refreshAll(); }, onError: toast.error });
  const stay = useMutation({ mutationFn: (id: string) => api.post(`/tenancies/${id}/renewal-request`), onSuccess: () => { toast.success("Thank you. The team will confirm your renewal."); refreshAll(); }, onError: toast.error });
  const unpaid = items.filter((bill) => bill.status !== "Paid");

  return (
    <div className="container page">
      <PageHeader eyebrow="My home" title="My home" subtitle="Your rent, your lease, and anything that needs fixing." />
      <div className="stack stack--lg">
        {(tenancies.isLoading || bills.isLoading) && <Spinner />}
        {tenancies.data && mine.length === 0 && (
          <Empty title="You are not renting a home yet"><p>When a request ends with you moving in, your home appears here with its bills and lease.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/my-rentals">See my requests</Link></p></Empty>
        )}

        {current.map((item) => (
          <section key={item.id} className="panel stack">
            <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div><h2 style={{ fontSize: 26 }}>{item.property.name}</h2><span className="muted">Unit {item.unit.unitNumber} · since {formatDate(item.startDate)}</span></div>
              <StatusTag value={item.status} />
            </div>
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <LeaseButton tenancyId={item.id} />
              <ReportProblemButton tenancyId={item.id} label="Report a problem" />
              <Link className="btn btn--ghost" to="/maintenance">My problem reports</Link>
            </div>
            {item.noticeGivenAt ? (
              <Alert kind="warn">You are moving out on <b>{formatDate(item.endDate)}</b>. After that, we return your deposit within 14 days, less anything agreed. <button type="button" className="link" disabled={takeBack.isPending} onClick={() => takeBack.mutate(item.id)}>I am staying after all</button></Alert>
            ) : (
              <div className="row" style={{ gap: 14, flexWrap: "wrap" }}>
                {item.renewalAskedAt ? <span className="muted small">You asked to stay. The team will confirm.</span> : <button type="button" className="link small" disabled={stay.isPending} onClick={() => stay.mutate(item.id)}>I want to stay longer</button>}
                <button type="button" className="link link--danger small" onClick={() => setNoticing(item)}>Give notice to move out</button>
              </div>
            )}
          </section>
        ))}

        {items.length > 0 && (
          <section className="stack">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
              <h2 style={{ fontSize: 24 }}>Rent and bills</h2>
              <Link className="link small" to="/my-bills">All bills</Link>
            </div>
            <div className="numbers">
              <div className="numbers__card"><b>{peso(bills.data?.due ?? 0)}</b><span>Owed now</span></div>
              <div className="numbers__card"><b className={bills.data?.overdue ? "fin__neg" : undefined}>{bills.data?.overdue ?? 0}</b><span>Overdue</span></div>
              <div className="numbers__card"><b style={{ fontSize: 20 }}>{unpaid.length ? formatDate(unpaid.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0].dueDate) : "Nothing due"}</b><span>Next due date</span></div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {items.slice(0, 4).map((bill) => {
                    const tag = invoiceTag(bill);
                    return (
                      <tr key={bill.id}>
                        <td><Link className="title" style={{ textDecoration: "none" }} to={`/my-bills/${bill.id}`}>{bill.period ? monthLabel(bill.period) : bill.title}</Link></td>
                        <td className="nowrap">Due {formatDate(bill.dueDate)}</td>
                        <td className="nowrap"><b>{peso(bill.balance)}</b></td>
                        <td><span className={`tag${tag.tone ? ` tag--${tag.tone}` : ""}`}>{tag.label}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {past.length > 0 && (
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Earlier homes</h2>
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {past.map((item) => (
                    <tr key={item.id}><td>{item.property.name}, Unit {item.unit.unitNumber}</td><td>{formatDate(item.startDate)} to {formatDate(item.endDate)}</td><td><StatusTag value={item.status} />{item.depositReturn && <div className="muted small" style={{ marginTop: 6 }}>Deposit: held {peso(item.depositReturn.held)}{item.depositReturn.deductions > 0 ? `, kept ${peso(item.depositReturn.deductions)}` : ""}. {item.depositReturn.status === "Paid" ? `${peso(item.depositReturn.refund)} returned on ${formatDate(item.depositReturn.paidAt)}.` : `${peso(item.depositReturn.refund)} will be returned by ${formatDate(item.depositReturn.dueDate)}.`}{item.depositReturn.items.length > 0 && <> Kept for: {item.depositReturn.items.map((entry) => `${entry.label} (${peso(entry.amount)})`).join(", ")}.</>}</div>}</td><td className="right"><LeaseButton tenancyId={item.id} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      {noticing && <NoticeModal tenancy={noticing} onClose={() => setNoticing(null)} onDone={() => { setNoticing(null); refreshAll(); }} />}
    </div>
  );
}
