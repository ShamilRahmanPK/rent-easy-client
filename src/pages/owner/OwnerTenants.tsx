import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import LeaseButton from "../../components/LeaseButton";
import { Empty, PageHeader, Pagination, Spinner, StatusTag, Tabs } from "../../components/ui";
import { formatDate, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { usePageTitle } from "../../lib/hooks";
import type { Lease } from "../../lib/leaseTypes";
import type { Page, Tenancy } from "../../lib/types";
import "../../styles/lease.css";

// The owner's view of who rents their homes, and the lease agreement for each.
export default function OwnerTenants() {
  usePageTitle("Your tenants");
  const { user } = useAuth();
  const currency = useCurrency();
  const [status, setStatus] = useState("Active");
  const [page, setPage] = useState(1);

  const list = useQuery({
    queryKey: ["tenancies", "owner", status, page],
    queryFn: () => api.get<Page<Tenancy>>("/tenancies", { status, page, pageSize: 15 }),
    placeholderData: (previous) => previous,
  });
  // One request for every lease, instead of one per row.
  const leases = useQuery({ queryKey: ["leases", "owner"], queryFn: () => api.get<Page<Lease>>("/leases", { pageSize: 50 }) });
  const leaseOf = new Map((leases.data?.items ?? []).map((lease) => [lease.tenancyId, lease]));

  // The server also lists the person's own rentals; this page is about the people who rent from them.
  const rows = (list.data?.items ?? []).filter((item) => item.tenant && item.tenant.id !== user?.id);

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="Your tenants and leases" subtitle="Who rents your homes, and the lease agreement for each." />
      <div className="stack">
        <Tabs tabs={[{ id: "Active", label: "Active" }, { id: "Ended", label: "Ended" }]} value={status} onChange={(id) => { setStatus(id); setPage(1); }} />
        {list.isLoading && <Spinner />}
        {list.data && rows.length === 0 && (
          <Empty title={status === "Active" ? "No tenants yet" : "No past tenants"}>
            <p>{status === "Active" ? "When a rent request is approved, your tenant appears here." : "Tenancies that have ended appear here."}</p>
          </Empty>
        )}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Tenant</th><th>Home</th><th>Started</th><th>Rent</th><th>Lease agreement</th><th></th></tr></thead>
              <tbody>
                {rows.map((item) => {
                  const lease = leaseOf.get(item.id) ?? null;
                  return (
                    <tr key={item.id}>
                      <td><b>{item.tenant?.fullName}</b><br />{item.status === "Ended" && <StatusTag value="Ended" />}</td>
                      <td>{item.property.name}<br /><span className="muted small">Unit {item.unit.unitNumber}</span></td>
                      <td className="nowrap">{formatDate(item.startDate)}{item.endDate && <><br /><span className="muted small">to {formatDate(item.endDate)}</span></>}</td>
                      <td className="nowrap">{lease ? formatMoney(lease.monthlyRent, currency) : <span className="muted">-</span>}</td>
                      <td>
                        {leases.data ? (
                          <LeaseButton tenancyId={item.id} lease={lease && lease.status !== "Cancelled" ? lease : null} canCreate={item.status === "Active"} />
                        ) : (
                          <span className="muted small">…</span>
                        )}
                      </td>
                      <td className="right">{item.status === "Active" && <Link className="link small" to="/maintenance">Problems reported</Link>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
      </div>
    </div>
  );
}
