import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import LeaseButton from "../components/LeaseButton";
import ReportProblemButton from "../components/ReportProblemButton";
import { Empty, PageHeader, Spinner, StatusTag } from "../components/ui";
import { STAGE_LABEL, type CaseItem } from "../lib/caseTypes";
import { formatDate, formatMoney, timeAgo } from "../lib/format";
import { useCurrency } from "../lib/currency";
import { usePageTitle } from "../lib/hooks";
import type { Page, Tenancy } from "../lib/types";
import "../styles/renter-case.css";

export default function MyRentals() {
  usePageTitle("My rentals");
  const { user } = useAuth();
  const currency = useCurrency();

  const tenancies = useQuery({ queryKey: ["tenancies", "mine"], queryFn: () => api.get<Page<Tenancy>>("/tenancies", { pageSize: 50 }) });
  const requests = useQuery({ queryKey: ["cases", "mine"], queryFn: () => api.get<Page<CaseItem>>("/cases", { role: "renter", view: "all", pageSize: 50 }) });

  // The server also lists tenancies of the properties a person owns; keep only the ones where they are the tenant.
  const mine = tenancies.data?.items.filter((item) => !item.tenant || item.tenant.id === user?.id) ?? [];
  const myRequests = requests.data?.items ?? [];

  return (
    <div className="container page">
      <PageHeader eyebrow="Account" title="My rentals" subtitle="Homes you rent and the requests you have sent." />
      <div className="stack stack--lg">
        <section className="stack">
          <h2 style={{ fontSize: 24 }}>My tenancies</h2>
          {tenancies.isLoading && <Spinner />}
          {tenancies.data && mine.length === 0 && <Empty title="You are not renting a home yet"><p>Browse residences and send a request.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/homes">Browse homes</Link></p></Empty>}
          {mine.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Home</th><th>Started</th><th>Ended</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {mine.map((item) => (
                    <tr key={item.id}>
                      <td><span className="title">{item.property.name}</span><br /><span className="muted small">Unit {item.unit.unitNumber}</span></td>
                      <td>{formatDate(item.startDate)}</td>
                      <td>{formatDate(item.endDate)}</td>
                      <td><StatusTag value={item.status} /></td>
                      <td className="right">
                        <span className="row" style={{ justifyContent: "flex-end", gap: 12 }}>
                          <LeaseButton tenancyId={item.id} />
                          {item.status === "Active" && <ReportProblemButton tenancyId={item.id} label="Report a problem" />}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>My rental requests</h2>
          {requests.isLoading && <Spinner />}
          {requests.data && myRequests.length === 0 && <Empty title="No requests yet">Open a home and choose “Request to rent”.</Empty>}
          {myRequests.length > 0 && (
            <div className="table-wrap" style={{ padding: 0 }}>
              {myRequests.map((item) => {
                const open = item.status === "Pending";
                return (
                  <Link key={item.id} to={`/cases/${item.id}`} className={`reqlist__row${open && item.waitingOn === "renter" ? " reqlist__row--you" : ""}`}>
                    <span>
                      <span className="reqlist__title">{item.property.name}</span>
                      <br />
                      <span className="reqlist__meta">Unit {item.unit.unitNumber} · {formatMoney(item.unit.monthlyRent, currency)} a month</span>
                    </span>
                    <span className="stack stack--sm">
                      <span className="row" style={{ gap: 8 }}>
                        <StatusTag value={open ? "Pending" : item.status} label={open ? STAGE_LABEL[item.stage] : item.status === "Approved" ? "Rented" : "Closed"} />
                        {open && item.waitingOn === "renter" && <span className="tag tag--brand">Waiting for you</span>}
                      </span>
                      <span className="reqlist__meta">Last update {timeAgo(item.lastActivityAt)}{item.reservedUntil && open ? ` · reserved until ${formatDate(item.reservedUntil)}` : ""}</span>
                    </span>
                    <span className="link small">Open</span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
