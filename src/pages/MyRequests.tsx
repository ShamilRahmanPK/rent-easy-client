import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Empty, PageHeader, Spinner, StatusTag } from "../components/ui";
import { STAGE_LABEL, type CaseItem } from "../lib/caseTypes";
import { formatDate, formatMoney, timeAgo } from "../lib/format";
import { useCurrency } from "../lib/currency";
import { usePageTitle } from "../lib/hooks";
import type { Page } from "../lib/types";
import "../styles/renter-case.css";

// The homes a person has asked to rent. RentEasy looks after each request, so this is where they follow it.
export default function MyRequests() {
  usePageTitle("My requests");
  const currency = useCurrency();
  const requests = useQuery({ queryKey: ["cases", "mine"], queryFn: () => api.get<Page<CaseItem>>("/cases", { role: "renter", view: "all", pageSize: 50 }) });
  const items = requests.data?.items ?? [];

  return (
    <div className="container page">
      <PageHeader eyebrow="My home" title="My requests" subtitle="The homes you asked to rent. We look after each one and tell you every step." actions={<Link className="btn" to="/homes">Browse homes</Link>} />
      {requests.isLoading && <Spinner />}
      {requests.data && items.length === 0 && <Empty title="You have not asked for a home yet"><p>Open a home you like and press “Request to rent”. RentEasy takes it from there, and you never have to chase the owner.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/homes">Browse homes</Link></p></Empty>}
      {items.length > 0 && (
        <div className="table-wrap" style={{ padding: 0 }}>
          {items.map((item) => {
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
    </div>
  );
}
